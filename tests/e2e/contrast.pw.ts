import { expect, test, type Locator, type Page } from "@playwright/test";
import axe from "axe-core";
import { accessTokenKey, clientId, storedAllFollowersKey } from "../../lib/constants";

const tabs = ["Follower List", "New followed List", "Unfollowed List"] as const;
const channelId = "contrast-channel";
const follower = (name: string) => ({
  user_id: name.toLowerCase() + "-id",
  user_login: name.toLowerCase(),
  user_name: name,
  followed_at: "2026-01-01T00:00:00.000Z",
});
const tabFor = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const panelFor = (page: Page, name: string) => page.getByRole("tabpanel", { name, exact: true });
const signInFor = (page: Page) => page.getByRole("button", { name: "Authenticate with Twitch" });

async function openRoot(page: Page, baseURL: string, signedIn = false) {
  if (signedIn) {
    await page.addInitScript(({ tokenKey, snapshotKey, broadcasterId, followers }) => {
      localStorage.setItem(tokenKey, "synthetic-contrast-token");
      localStorage.setItem(snapshotKey, JSON.stringify({
        version: 1,
        broadcasterId,
        followers,
        checkedAt: "2026-01-02T00:00:00.000Z",
      }));
    }, {
      tokenKey: accessTokenKey,
      snapshotKey: storedAllFollowersKey + ":v1:" + channelId,
      broadcasterId: channelId,
      followers: [follower("Retained"), follower("Previous")],
    });
  }

  const origin = new URL(baseURL).origin;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      await route.continue();
    } else if (signedIn && url.href === "https://id.twitch.tv/oauth2/validate") {
      await route.fulfill({ json: {
        client_id: clientId,
        user_id: channelId,
        scopes: ["moderator:read:followers"],
        expires_in: 3600,
      } });
    } else if (signedIn && url.href === "https://api.twitch.tv/helix/users") {
      await route.fulfill({ json: { data: [
        { id: channelId, login: "contrast_channel", display_name: "Contrast Channel" },
      ] } });
    } else if (signedIn && url.origin === "https://api.twitch.tv" &&
               url.pathname === "/helix/channels/followers" &&
               url.searchParams.get("broadcaster_id") === channelId) {
      await route.fulfill({ json: {
        data: [follower("Retained"), follower("New")],
        total: 2,
        pagination: {},
      } });
    } else {
      await route.abort("blockedbyclient");
    }
  });

  await page.goto("/");
  if (signedIn) {
    await expect(page.getByText("Follower lists updated.", { exact: true })).toBeVisible();
    await expect(panelFor(page, tabs[0])).toHaveCSS("opacity", "1");
  } else {
    await expect(signInFor(page)).toBeVisible();
  }
}

async function expectTextContrast(text: Locator, state: string) {
  const ratio = await text.evaluate((element) => {
    // These controls sit on flat surfaces. Composite translucent ancestor
    // backgrounds in paint order before sampling the foreground color.
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const pixel = canvas.getContext("2d")!;
    const backgrounds: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      backgrounds.push(getComputedStyle(node).backgroundColor);
    }
    const paint = (color: string) => {
      pixel.fillStyle = color;
      pixel.fillRect(0, 0, 1, 1);
    };
    const luminance = () => {
      const [r, g, b] = Array.from(pixel.getImageData(0, 0, 1, 1).data, (value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    paint("#fff");
    backgrounds.reverse().forEach(paint);
    const background = luminance();
    paint(getComputedStyle(element).color);
    const foreground = luminance();
    return (Math.max(background, foreground) + 0.05) /
      (Math.min(background, foreground) + 0.05);
  });
  expect(ratio, state).toBeGreaterThanOrEqual(4.5);
}

async function expectFocusOutline(control: Locator) {
  await expect(control).toBeFocused();
  expect(await control.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
  await expect(control).toHaveCSS("outline-width", "2px");
  await expect(control).toHaveCSS("outline-style", "solid");
}

async function expectSearchFocus(search: Locator, label: Locator) {
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS("outline-style", "none");
  await label.evaluate((element) =>
    Promise.allSettled(element.getAnimations().map((animation) => animation.finished))
  );
  const metrics = await search.evaluate((element) => {
    const wrapper = element.parentElement!;
    const ring = getComputedStyle(wrapper, "::after");
    const box = wrapper.getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(wrapper.querySelector("label")!);
    return {
      focusVisible: element.matches(":focus-visible"),
      border: [ring.borderTopWidth, ring.borderTopStyle],
      pointerEvents: ring.pointerEvents,
      labelTop: text.getBoundingClientRect().top,
      inputTop: element.getBoundingClientRect().top,
      frameTopInside: box.top + parseFloat(ring.top) + parseFloat(ring.borderTopWidth),
      frameBottom: box.bottom - parseFloat(ring.bottom),
      gridTop: element.closest("[role=tabpanel]")!.querySelector(".follower-grid")!
        .getBoundingClientRect().top,
    };
  });
  expect(metrics.focusVisible).toBe(true);
  expect(metrics.border).toEqual(["2px", "solid"]);
  expect(metrics.pointerEvents).toBe("none");
  expect(metrics.labelTop).toBeLessThan(metrics.inputTop);
  expect(metrics.frameTopInside).toBeLessThan(metrics.labelTop);
  expect(metrics.frameBottom).toBeLessThanOrEqual(metrics.gridTop);
}

async function expectNarrowTabTargets(page: Page) {
  const tablist = page.getByRole("tablist", { name: "Follower list tabs" });
  // Increase the label size in the last case to exercise wrapping with
  // wider font metrics even where the default font fits in two lines.
  for (const [width, largeText] of [[340, false], [320, false], [320, true]] as const) {
    await page.setViewportSize({ width, height: 700 });
    if (largeText) {
      await page.addStyleTag({
        content: '.follower-tabs-header [role="tab"] { font-size: 14px; line-height: 20px; }',
      });
    }
    await tabFor(page, tabs[1]).click();
    const row = await tablist.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return {
        bottom: box.bottom - parseFloat(getComputedStyle(element).borderBottomWidth),
        height: box.height,
      };
    });
    for (const name of [tabs[0], tabs[1], tabs[2]]) {
      const tab = tabFor(page, name);
      const box = (await tab.boundingBox())!;
      expect(box.height, name + " at " + width + "px").toBeGreaterThanOrEqual(40);
      expect(box.y + box.height, name + " at " + width + "px").toBeCloseTo(row.bottom, 0);
      await page.mouse.click(box.x + box.width / 2, row.bottom - 2);
      await expect(tab).toHaveAttribute("aria-selected", "true");
      expect((await tablist.boundingBox())!.height).toBeCloseTo(row.height, 0);
      const underline = tab.locator(".follower-tab-indicator");
      await expect(underline).toHaveCSS("pointer-events", "none");
      await expect.poll(async () => {
        const indicator = await underline.boundingBox();
        return indicator ? Math.abs(indicator.y + indicator.height - row.bottom) : Infinity;
      }).toBeLessThanOrEqual(1);
    }
  }
}

async function expectNoAxeContrastViolations(page: Page) {
  const results = await page.evaluate(async () => {
    const engine = (window as typeof window & { axe: typeof axe }).axe;
    const { violations } = await engine.run({ runOnly: ["color-contrast"] });
    return violations.flatMap(({ nodes }) => nodes.map(({ target, failureSummary }) => ({
      target, failureSummary,
    })));
  });
  expect(results).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test("public sign-in contrast in " + colorScheme, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme });
    await openRoot(page, baseURL!);
    await expect(page.locator("html")).toHaveClass(new RegExp("\\b" + colorScheme + "\\b"));
    const button = signInFor(page);
    const label = button.getByText("Authenticate with Twitch", { exact: true });
    await expectTextContrast(label, "Sign-in at rest");
    await page.addScriptTag({ content: axe.source });
    await expectNoAxeContrastViolations(page);

    await button.hover();
    await expectTextContrast(label, "Sign-in hovered");
    await page.mouse.move(0, 0);
    for (let i = 0; i < 20 && !(await button.evaluate(
      (element) => element === document.activeElement
    )); i += 1) {
      await page.keyboard.press("Tab");
    }
    await expectFocusOutline(button);
    await expectTextContrast(label, "Sign-in keyboard focus");
  });

  test("each follower tab and search label contrast in " + colorScheme, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme });
    await openRoot(page, baseURL!, true);
    await expect(page.locator("html")).toHaveClass(new RegExp("\\b" + colorScheme + "\\b"));
    await page.addScriptTag({ content: axe.source });

    for (const name of tabs) {
      await test.step(name, async () => {
        const tab = tabFor(page, name);
        const panel = panelFor(page, name);
        await tab.click();
        await page.mouse.move(0, 0);
        await expect(tab).toHaveCSS("font-weight", "700");
        await expect(panel).toHaveCSS("opacity", "1");
        await expect(panel.getByRole("row").nth(1)).toBeVisible();
        await expectNoAxeContrastViolations(page);

        for (const inactiveName of tabs.filter((candidate) => candidate !== name)) {
          const inactiveTab = tabFor(page, inactiveName);
          await expect(inactiveTab).toHaveAttribute("aria-selected", "false");
          await expect(inactiveTab).toHaveCSS("font-weight", "400");
          await expectTextContrast(inactiveTab, inactiveName + " at rest");
          await inactiveTab.hover();
          await expectTextContrast(inactiveTab, inactiveName + " hovered");
          await page.mouse.move(0, 0);
        }

        const search = panel.getByRole("textbox", { name: "Search " + name });
        const label = panel.locator("label[for='" + await search.getAttribute("id") + "']");
        await expectTextContrast(tab, name + " selected");
        await tab.hover();
        await expectTextContrast(tab, name + " selected and hovered");
        await page.mouse.move(0, 0);
        await expectTextContrast(label, "Search label at rest");
        await search.hover();
        await expectTextContrast(label, "Search label hovered");
        await page.mouse.move(0, 0);

        await tab.focus();
        await page.keyboard.press("Tab");
        await expectSearchFocus(search, label);
        await expect(search).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
        await expectTextContrast(label, "Search label keyboard focus");
        await page.keyboard.press("Shift+Tab");
        await expectFocusOutline(tab);
        await expectTextContrast(tab, name + " selected with keyboard focus");

        // Arrow navigation selects and focuses in the same interaction. Test
        // the inactive style under keyboard modality while selection stays put.
        const inactive = tabFor(page, tabs.find((candidate) => candidate !== name)!);
        await inactive.focus();
        await expect(inactive).toHaveAttribute("aria-selected", "false");
        await expectFocusOutline(inactive);
        await expectTextContrast(inactive, "Inactive tab with keyboard focus");
      });
    }

    await test.step("Narrow tab targets reach the tab row bottom", async () => {
      await expectNarrowTabTargets(page);
    });
  });
}

test("forced colors keep selection, focus and row boundaries visible", async ({ page, baseURL }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openRoot(page, baseURL!);
  test.skip(
    !await page.evaluate(() => matchMedia("(forced-colors: active)").matches),
    "This browser does not expose forced colors to Playwright"
  );

  const button = signInFor(page);
  await button.focus();
  await expectFocusOutline(button);
  await expect(button).toHaveCSS("border-bottom-width", "1px");
  await expect(button).toHaveCSS("border-bottom-style", "solid");
  expect(await button.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.borderBottomColor === style.backgroundColor;
  })).toBe(false);

  await page.unrouteAll();
  await openRoot(page, baseURL!, true);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, forcedColors: "active" });
    await expect(page.locator("html")).toHaveClass(new RegExp("\\b" + colorScheme + "\\b"));
    const first = tabFor(page, tabs[0]);
    await first.focus();
    await first.press("ArrowRight");
    const selected = tabFor(page, tabs[1]);
    const panel = panelFor(page, tabs[1]);
    await expect(panel).toHaveCSS("opacity", "1");
    await expectFocusOutline(selected);
    expect(await selected.evaluate((tab) => {
      const marker = getComputedStyle(tab, "::after");
      return [marker.borderBottomWidth, marker.borderBottomStyle];
    })).toEqual(["2px", "solid"]);
    expect(await first.evaluate((tab) => getComputedStyle(tab, "::after").content)).toBe("none");

    await page.keyboard.press("Tab");
    const search = panel.getByRole("textbox", { name: "Search " + tabs[1] });
    await expectSearchFocus(search, panel.locator(".follower-search-label"));
    const row = panel.getByRole("row").nth(1);
    await expect(row).toHaveCSS("border-bottom-style", "solid");
    await expect(row).toHaveCSS("border-bottom-width", "1px");
    expect(await row.evaluate((element) => {
      const boundary = getComputedStyle(element).borderBottomColor;
      const canvas = getComputedStyle(element.closest(".ag-root-wrapper")!).backgroundColor;
      return boundary === canvas;
    })).toBe(false);
    const cell = row.getByRole("gridcell", { name: "New", exact: true });
    await cell.focus();
    await expectFocusOutline(cell);
  }
});

test("reduced motion stops grid, tab and header motion while keeping their state", async ({ page, baseURL }) => {
  await openRoot(page, baseURL!, true);
  const firstPanel = panelFor(page, tabs[0]);
  const row = firstPanel.getByRole("row").nth(1);
  const logo = page.getByRole("link", { name: "Twitch Follower Checker home" }).locator("svg");
  await logo.hover();
  await expect(logo).not.toHaveCSS("transition-duration", "0s");
  await expect(row).not.toHaveCSS("transition-property", "none");
  const search = firstPanel.getByRole("textbox", { name: "Search " + tabs[0] });
  await search.fill("Retained");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(row).toHaveCSS("transition-property", "none");
  await logo.hover();
  await expect(logo).toHaveCSS("transition-property", "none");
  await expect(logo).toHaveCSS("mask-position", "0% 50%");

  const nextTab = tabFor(page, tabs[1]);
  await nextTab.click();
  const panelStates = await page.locator(".follower-tabs [role=tabpanel]").evaluateAll((panels) =>
    panels.map((panel) => [panel.getAttribute("aria-hidden"), getComputedStyle(panel).opacity])
  );
  expect(panelStates).toEqual([["true", "0"], ["false", "1"], ["true", "0"]]);
  await expect(panelFor(page, tabs[1]).getByRole("gridcell", { name: "New", exact: true })).toBeVisible();
  await tabFor(page, tabs[0]).click();
  await expect(search).toHaveValue("Retained");
  await expect(firstPanel.getByRole("gridcell", { name: "New", exact: true })).toHaveCount(0);
});
