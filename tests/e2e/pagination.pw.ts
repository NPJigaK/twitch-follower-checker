import { expect, test, type Locator, type Page } from "@playwright/test";

const TOKEN = "synthetic-pagination-token";
const USER_ID = "pagination-channel";
const CLIENT_ID = "h0pe6dkb6r51jzkk27ujasldoqgio9";
const WIDTHS = [320, 390, 412];
const THEMES = ["light", "dark"] as const;
const ARROWS = ["First Page", "Previous Page", "Next Page", "Last Page"];

async function openFollowerList(page: Page, count: number, baseURL: string) {
  const localOrigin = new URL(baseURL).origin;
  const data = Array.from({ length: count }, (_, index) => ({
    user_id: `follower-${index + 1}`,
    user_login: `follower_${index + 1}`,
    user_name: `Follower ${index + 1}`,
    followed_at: "2026-01-01T00:00:00.000Z",
  }));
  await page.addInitScript((token) => {
    localStorage.setItem("twitchAccessToken", token);
  }, TOKEN);
  await page.context().routeWebSocket("**/*", (socket) => socket.close());
  await page.context().route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === localOrigin) {
      await route.continue();
    } else if (url.href === "https://id.twitch.tv/oauth2/validate") {
      await route.fulfill({
        json: {
          client_id: CLIENT_ID,
          scopes: ["moderator:read:followers"],
          expires_in: 3600,
          user_id: USER_ID,
        },
      });
    } else if (url.href === "https://api.twitch.tv/helix/users") {
      await route.fulfill({
        json: {
          data: [
            { id: USER_ID, login: "pagination_channel", display_name: "Pagination Channel" },
          ],
        },
      });
    } else if (
      url.origin === "https://api.twitch.tv" &&
      url.pathname === "/helix/channels/followers" &&
      url.searchParams.get("broadcaster_id") === USER_ID &&
      !url.searchParams.has("after")
    ) {
      await route.fulfill({ json: { data, total: count, pagination: {} } });
    } else {
      await route.abort("blockedbyclient");
    }
  });
  await page.goto("/");
  await expect(page.getByText("Follower lists updated.", { exact: true })).toBeVisible();
  const panel = page.getByRole("tabpanel", { name: "Follower List", exact: true });
  await expect(panel).toHaveCSS("opacity", "1");
  return panel.locator(".ag-paging-panel");
}

async function expectPage(
  pager: Locator,
  first: number,
  last: number,
  total: number,
  current: number,
  pages: number
) {
  await expect(pager.locator(".ag-paging-row-summary-panel")).toHaveText(
    `${first} to ${last} of ${total}`
  );
  await expect(pager.locator(".ag-paging-description")).toHaveText(
    `Page ${current} of ${pages}`
  );
  for (const name of ARROWS) {
    const arrow = pager.getByRole("button", { name, exact: true });
    const isBack = name === "First Page" || name === "Previous Page";
    if (isBack ? current <= 1 : current === pages) {
      await expect(arrow).toBeDisabled();
    } else {
      await expect(arrow).toBeEnabled();
    }
  }
}

async function expectPagerFits(pager: Locator, stacked: boolean) {
  await expect(pager).toBeVisible();
  const problems = await pager.evaluate((root, isStacked) => {
    const problems: string[] = [];
    const panel = root.getBoundingClientRect();
    const left = Math.max(panel.left, 0);
    const right = Math.min(panel.right, document.documentElement.clientWidth);
    const within = (inner: DOMRect, outer: DOMRect, label: string) => {
      if (
        inner.width <= 0 ||
        inner.height <= 0 ||
        inner.left < Math.max(left, outer.left) - 1 ||
        inner.right > Math.min(right, outer.right) + 1 ||
        inner.top < outer.top - 1 ||
        inner.bottom > outer.bottom + 1
      ) {
        problems.push(
          `${label} exceeds its bounds (${inner.x}, ${inner.y}, ${inner.width} × ${inner.height})`
        );
      }
    };
    const groups = Array.from(root.children);
    const rects = groups.map((group) => group.getBoundingClientRect());
    rects.forEach((rect, index) => within(rect, panel, groups[index].className));
    for (let index = 1; index < rects.length; index += 1) {
      const previous = rects[index - 1];
      const current = rects[index];
      const overlaps = isStacked
        ? previous.bottom > current.top + 1
        : previous.right > current.left + 1;
      if (overlaps) {
        problems.push("Pagination groups overlap");
      }
      const centerOffset = previous.top + previous.height / 2 - current.top - current.height / 2;
      if (!isStacked && Math.abs(centerOffset) > 1) {
        problems.push("Desktop pagination groups use different rows");
      }
    }

    const parts = [
      [".ag-paging-page-size .ag-label", ".ag-paging-page-size"],
      ["[role=combobox]", ".ag-paging-page-size"],
      [".ag-picker-field-display", "[role=combobox]"],
      [".ag-picker-field-icon", "[role=combobox]"],
      [".ag-paging-row-summary-panel > span", ".ag-paging-row-summary-panel"],
      [".ag-paging-description", ".ag-paging-page-summary-panel"],
      [".ag-paging-description > span", ".ag-paging-description"],
      [".ag-paging-button", ".ag-paging-page-summary-panel"],
      [".ag-paging-button > .ag-icon", ".ag-paging-button"],
    ];
    for (const [selector, container] of parts) {
      const elements = Array.from(root.querySelectorAll(selector));
      if (!elements.length) problems.push(`${selector} is missing`);
      for (const element of elements) {
        const box = element.getBoundingClientRect();
        const containingBox = element.parentElement?.closest(container)?.getBoundingClientRect();
        if (containingBox) within(box, containingBox, selector);
        else problems.push(`${selector} has no ${container} ancestor`);
        if (
          isStacked &&
          element.matches("[role=combobox], .ag-paging-button") &&
          (box.width < 24 || box.height < 24)
        ) {
          problems.push(`${selector} has a touch target below 24px`);
        }
        if (element.textContent?.trim() && !element.children.length) {
          const text = document.createRange();
          text.selectNodeContents(element);
          for (const line of Array.from(text.getClientRects())) {
            within(line, box, `${selector} text`);
          }
        }
      }
    }
    return problems;
  }, stacked);
  expect(problems).toEqual([]);
}

for (const count of [0, 1, 15, 16]) {
  test(`${count} followers keep all paging controls within the bar on narrow screens`, async ({
    page,
    baseURL,
  }) => {
    const pager = await openFollowerList(page, count, baseURL!);
    for (const colorScheme of THEMES) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${colorScheme}\\b`)
      );
      for (const width of WIDTHS) {
        await test.step(`${width}px in ${colorScheme} mode`, async () => {
          await page.setViewportSize({ width, height: 844 });
          const first = count ? 1 : 0;
          await expectPage(pager, first, Math.min(count, 15), count, first, Math.ceil(count / 15));
          await expect(pager.getByRole("combobox", { name: "Page Size" })).toHaveText("15");
          await expectPagerFits(pager, true);
        });
      }
    }
  });
}

test("page size starts at 15, updates and can return to 15", async ({ page, baseURL }) => {
  const pager = await openFollowerList(page, 16, baseURL!);
  const picker = pager.getByRole("combobox", { name: "Page Size" });
  await expect(picker).toHaveText("15");
  await expectPagerFits(pager, false);

  await page.setViewportSize({ width: 320, height: 700 });
  await picker.click();
  const listbox = page.getByRole("listbox");
  const options = listbox.getByRole("option");
  await expect(options).toHaveText(["15", "20", "50", "100"]);
  const popup = await listbox.boundingBox();
  if (popup === null) throw new Error("The page sizes list has no rendered bounds");
  expect(popup.x).toBeGreaterThanOrEqual(0);
  expect(popup.x + popup.width).toBeLessThanOrEqual(320);
  await listbox.getByRole("option", { name: "20", exact: true }).click();
  await expect(picker).toHaveText("20");
  await expectPage(pager, 1, 16, 16, 1, 1);

  await page.getByRole("tab", { name: "New followed List" }).click();
  await page.getByRole("tab", { name: "Follower List", exact: true }).click();
  await expect(picker).toHaveText("20");
  await picker.click();
  await page.getByRole("option", { name: "15", exact: true }).click();
  await expect(picker).toHaveText("15");
  await expectPage(pager, 1, 15, 16, 1, 2);
});

test("long paging translations wrap within the bar", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const pager = await openFollowerList(page, 16, baseURL!);
  // The tool UI currently uses English. Substitute translated AG Grid labels
  // in the rendered page to stress the same label and control containers.
  const translations = {
    ".ag-paging-page-size .ag-label": "Anzahl der anzuzeigenden Follower pro Ergebnisseite:",
    ".ag-paging-row-summary-panel > span[id$='-to']": "bis einschließlich zum Eintrag",
    ".ag-paging-row-summary-panel > span[id$='-of']": "von insgesamt erfassten Followern",
    ".ag-paging-description > span[id$='-start-page']": "Ergebnisseitenübersicht",
    ".ag-paging-description > span[id$='-of-page']": "von insgesamt",
  };
  await pager.evaluate((root, labels) => {
    for (const [selector, label] of Object.entries(labels)) {
      root.querySelector(selector)!.textContent = label;
    }
  }, translations);
  for (const label of Object.values(translations)) await expect(pager).toContainText(label);
  await expectPagerFits(pager, true);
});

test("keyboard reaches the last page and returns to the first page", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const pager = await openFollowerList(page, 16, baseURL!);
  await pager.getByRole("combobox", { name: "Page Size" }).focus();
  for (const name of ARROWS) {
    await page.keyboard.press("Tab");
    await expect(pager.getByRole("button", { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expectPage(pager, 16, 16, 16, 2, 2);
  await expect(page.getByRole("gridcell", { name: "Follower 16", exact: true })).toBeVisible();
  await expectPagerFits(pager, true);

  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(pager.getByRole("button", { name: "Previous Page" })).toBeFocused();
  await page.keyboard.press("Space");
  await expectPage(pager, 1, 15, 16, 1, 2);
});

test("touch reaches the last page and returns to the first page @touch", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const pager = await openFollowerList(page, 16, baseURL!);
  await expectPagerFits(pager, true);
  await pager.getByRole("button", { name: "Next Page" }).tap();
  await expectPage(pager, 16, 16, 16, 2, 2);
  await expect(page.getByRole("gridcell", { name: "Follower 16", exact: true })).toBeVisible();
  await expectPagerFits(pager, true);
  await pager.getByRole("button", { name: "First Page" }).tap();
  await expectPage(pager, 1, 15, 16, 1, 2);
});
