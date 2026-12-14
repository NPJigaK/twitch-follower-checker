import { expect, test, type Locator, type Page } from "@playwright/test";

const CHANNEL = "mobile-test-channel";
const NAME = "東京 Émile 🧑🏽‍💻 مرحبا 한글 Cafe\u0301 ひらがな 長い表示名";
const FOLLOWER = {
  user_id: "329108327650321",
  user_login: "synthetic_long_viewer_007",
  user_name: NAME,
  followed_at: "2026-02-10T12:05:02.000Z",
};
const OLD = { ...FOLLOWER, user_id: "98263542", user_login: "earlier_viewer" };
const PROFILE = `https://www.twitch.tv/${FOLLOWER.user_login}`;

async function openLists(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const data = [
    FOLLOWER,
    ...Array.from({ length: 15 }, (_, index) => ({
      ...FOLLOWER,
      user_id: `viewer-${14 - index}`,
      followed_at: `2026-02-${index + 11}T12:05:02.000Z`,
      user_login: `viewer_${index}`,
      user_name: `Viewer ${index}`,
    })),
  ];
  await page.addInitScript(({ broadcasterId, old }) => {
    localStorage.setItem("twitchAccessToken", "synthetic-mobile-token");
    localStorage.setItem(`previousFollowersKey:v1:${broadcasterId}`, JSON.stringify({
      version: 1,
      broadcasterId,
      followers: [old],
      checkedAt: "2026-01-01T00:00:00.000Z",
    }));
  }, { broadcasterId: CHANNEL, old: OLD });
  await page.context().routeWebSocket("**/*", (socket) => socket.close());
  await page.context().route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      await route.continue();
    } else if (url.href === "https://id.twitch.tv/oauth2/validate") {
      await route.fulfill({ json: {
        client_id: "h0pe6dkb6r51jzkk27ujasldoqgio9",
        scopes: ["moderator:read:followers"],
        expires_in: 3600,
        user_id: CHANNEL,
      } });
    } else if (url.href === "https://api.twitch.tv/helix/users") {
      await route.fulfill({ json: {
        data: [{ id: CHANNEL, login: "mobile_test", display_name: "Mobile Test" }],
      } });
    } else if (
      url.origin === "https://api.twitch.tv" &&
      url.pathname === "/helix/channels/followers" &&
      url.searchParams.get("broadcaster_id") === CHANNEL
    ) {
      await route.fulfill({ json: { data, total: data.length, pagination: {} } });
    } else if (url.href === PROFILE) {
      await route.fulfill({ contentType: "text/html", body: "<title>Synthetic profile</title>" });
    } else {
      await route.abort("blockedbyclient");
    }
  });
  await page.goto("/");
  await expect(page.getByText("Follower lists updated.", { exact: true })).toBeVisible();
  const panel = page.getByRole("tabpanel");
  await expect(panel).toHaveCSS("opacity", "1");
  return panel;
}

function identity(panel: Locator) {
  const cell = panel.getByRole("gridcell", { name: NAME, exact: true });
  return {
    cell,
    displayName: cell.getByText(NAME, { exact: true }),
    link: cell.getByRole("link"),
    details: cell.getByRole("button", { name: `Details for ${NAME}` }),
    date: cell.locator("time"),
  };
}

async function bounds(item: Locator) {
  await expect(item).toBeVisible();
  return item.evaluate((element) => {
    const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
    return { left, top, right, bottom, width, height };
  });
}

async function expectLayout(page: Page, panel: Locator, inset = 16) {
  const { cell, displayName, link, date, details } = identity(panel);
  const sorting = await bounds(panel.getByRole("combobox", { name: "Sort followers" }));
  expect(sorting.height).toBeGreaterThanOrEqual(32);
  const grid = panel.getByRole("treegrid");
  await expect(cell).toBeVisible();
  const left = (await bounds(grid)).left;
  expect(left).toBeGreaterThanOrEqual(inset - 1);
  for (const action of [
    page.getByRole("button", { name: "Refresh follower lists" }),
    page.getByText("Follower lists updated.", { exact: true }),
    panel.getByRole("textbox"),
  ]) {
    expect(Math.abs((await bounds(action)).left - left)).toBeLessThanOrEqual(1);
  }
  const box = await bounds(cell);
  const name = await bounds(displayName);
  const profile = await bounds(link);
  const toggle = await bounds(details);
  const followDate = await bounds(date);
  expect(sorting.left).toBeGreaterThanOrEqual(box.left);
  expect(sorting.right).toBeLessThanOrEqual(box.right);
  expect(name.left).toBeGreaterThanOrEqual(box.left);
  expect(name.width).toBeGreaterThan(60);
  expect(profile.width).toBeGreaterThan(60);
  expect(name.right).toBeLessThan(profile.left);
  expect(profile.right).toBeLessThanOrEqual(box.right);
  expect(profile.height).toBeGreaterThanOrEqual(32);
  expect(toggle.height).toBeGreaterThanOrEqual(32);
  expect(toggle.top).toBeGreaterThanOrEqual(profile.bottom - 1);
  expect(followDate.top).toBeGreaterThanOrEqual(name.bottom);
  expect(followDate.right).toBeLessThan(toggle.left);
  expect(await grid.evaluate((element) => {
    const viewport = element.querySelector(".ag-center-cols-viewport")!;
    return Math.max(
      viewport.scrollWidth - viewport.clientWidth,
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  })).toBeLessThanOrEqual(1);
}

async function expectExpanded(panel: Locator, id: string) {
  const { cell, details, displayName, link } = identity(panel);
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(displayName).toHaveJSProperty("textContent", NAME);
  const userId = cell.getByText(id, { exact: true });
  await expect(userId).toBeVisible();
  for (const text of [displayName, link, userId]) {
    await expect.poll(() => text.evaluate((element) => {
      const box = element.closest('[role="gridcell"]')!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(element);
      return Array.from(range.getClientRects()).every((line) =>
        line.left >= box.left - 1 && line.right <= box.right + 1 &&
        line.top >= box.top - 1 && line.bottom <= box.bottom + 1
      );
    })).toBe(true);
  }
}

async function expectDisclosureInView(panel: Locator, id: string) {
  const { cell, details } = identity(panel);
  // Check actual edges. WebKit can round a fully visible element's
  // IntersectionObserver ratio below one on high-DPI devices.
  for (const item of [details, cell.getByText(id, { exact: true })]) {
    await expect.poll(() => item.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const viewport = window.visualViewport!;
      return rect.top >= Math.max(64, viewport.offsetTop) &&
        rect.bottom <= viewport.offsetTop + viewport.height &&
        rect.left >= viewport.offsetLeft &&
        rect.right <= viewport.offsetLeft + viewport.width;
    })).toBe(true);
  }
}

test("narrow rows share safe gutters in portrait and landscape across themes", async ({
  page, baseURL, browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const panel = await openLists(page, baseURL!);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 412, 700]) {
      await page.setViewportSize({ width, height: width === 700 ? 320 : 844 });
      await expectLayout(page, panel);
    }
  }
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { left: 38, right: 32 },
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await expectLayout(page, panel, 38);
    expect((await bounds(panel.getByRole("treegrid"))).right).toBeLessThanOrEqual(358);
  }
});

test("keyboard reaches profiles and complete mixed-script identities on every list", async ({
  page, baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const panel = await openLists(page, baseURL!);
  const viewports = [[320, 450], [844, 390]];
  // Collapsing a detail row can recreate the page-size selector as AG Grid
  // recalculates row heights. Check reverse traversal before toggling rows.
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await panel.getByRole("combobox", { name: "Page Size" }).press("Shift+Tab");
    await expect(panel.getByRole("button", { name: "Details for Viewer 13" })).toBeFocused();
  }
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await panel.getByRole("textbox").focus();
    const { details, link, cell } = identity(panel);
    for (const target of [
      panel.getByRole("columnheader"),
      panel.getByRole("combobox", { name: "Sort followers" }),
      cell, link, details,
    ]) {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expectExpanded(panel, FOLLOWER.user_id);
    await expectDisclosureInView(panel, FOLLOWER.user_id);
    await expect(details).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("gridcell", { name: "Viewer 0", exact: true })).toBeFocused();
    for (const target of [details, link, cell]) {
      await page.keyboard.press("Shift+Tab");
      await expect(target).toBeFocused();
    }
  }
  await page.setViewportSize({ width: 320, height: 700 });
  for (const label of ["Follower List", "New followed List", "Unfollowed List"]) {
    await page.getByRole("tab", { name: label, exact: true }).click();
    await expect(panel).toHaveAccessibleName(label);
    await expect(panel).toHaveCSS("opacity", "1");
    const { cell, link, details, date } = identity(panel);
    const follower = label === "Unfollowed List" ? OLD : FOLLOWER;
    await expect(cell.getByText(follower.user_id, { exact: true })).toBeHidden();
    await expect(date).toHaveAttribute("datetime", FOLLOWER.followed_at);
    await expect(link).toHaveAccessibleName(follower.user_login);
    await expect(link).toHaveAttribute("href", `https://www.twitch.tv/${follower.user_login}`);
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await panel.getByRole("columnheader").focus();
    await page.keyboard.press("ArrowDown");
    await expect(cell).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(details).toBeFocused();
    await page.keyboard.press("Enter");
    await expectExpanded(panel, follower.user_id);
    await page.keyboard.press("Space");
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Shift+Tab");
    await expect(link).toBeFocused();
  }
});

test("focused search survives reduced viewport height, reflow and desktop paging", async ({
  page, baseURL,
}) => {
  // 640 x 900 at 200% yields a 320 x 450 CSS pixel layout.
  await page.setViewportSize({ width: 320, height: 450 });
  const panel = await openLists(page, baseURL!);
  const search = panel.getByRole("textbox");
  const { cell } = identity(panel);
  await search.focus();
  const frame = await search.evaluate((input) => {
    const wrapper = input.parentElement!;
    const ring = getComputedStyle(wrapper, "::after");
    const box = wrapper.getBoundingClientRect();
    const panel = input.closest('[role="tabpanel"]')!.getBoundingClientRect();
    return {
      left: box.left + parseFloat(ring.left) - panel.left,
      right: panel.right - (box.right - parseFloat(ring.right)),
    };
  });
  expect(frame.left).toBeGreaterThanOrEqual(0);
  expect(frame.right).toBeGreaterThanOrEqual(0);
  // Simulate a keyboard that leaves the layout viewport unchanged.
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { configurable: true, value: 220 });
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect.poll(async () => (await bounds(search)).bottom).toBeLessThanOrEqual(220);
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport!, "height");
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await page.setViewportSize({ width: 320, height: 200 });
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport({ ratio: 1 });
  expect((await bounds(search)).top).toBeGreaterThanOrEqual(64);
  for (const phrase of [FOLLOWER.user_id, FOLLOWER.user_login, "東京", "02/10/2026"]) {
    await search.fill(phrase);
    await expect(cell).toBeVisible();
    if (phrase !== "02/10/2026") await expect(panel.getByRole("gridcell")).toHaveCount(1);
  }
  await page.setViewportSize({ width: 700, height: 320 });
  await expect(search).toHaveValue("02/10/2026");
  await expect(search).toBeInViewport({ ratio: 1 });
  await search.fill("");
  const sort = panel.getByRole("combobox", { name: "Sort followers" });
  const first = panel.locator('[row-index="0"] [role="gridcell"]');
  await sort.press("ArrowDown");
  await expect(sort).toHaveValue("followed_at:asc");
  await expect(first).toHaveAccessibleName(NAME);
  for (const [value, name] of [
    ["followed_at:desc", "Viewer 14"], ["followed_at:asc", NAME],
    ["user_name:asc", "Viewer 0"], ["user_name:desc", NAME],
    ["user_login:desc", "Viewer 9"], ["user_login:asc", NAME],
    ["user_id:desc", "Viewer 5"], ["user_id:asc", NAME],
  ]) {
    await sort.selectOption(value);
    await expect(first).toHaveAccessibleName(name);
  }
  await sort.selectOption("user_name:asc");
  await search.fill("東京");
  await expect(panel.getByRole("gridcell")).toHaveCount(1);
  await expect(cell).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  const desktopName = panel.getByRole("columnheader", { name: "Display Name" });
  await expect(desktopName).toHaveAttribute("aria-sort", "ascending");
  await desktopName.click();
  await expect(desktopName).toHaveAttribute("aria-sort", "descending");
  await page.setViewportSize({ width: 320, height: 450 });
  await expect(sort).toHaveValue("user_name:desc");
  await expect(search).toHaveValue("東京");
  await search.fill("");
  await sort.selectOption("user_id:desc");
  await expect(first).toHaveAccessibleName("Viewer 5");
  await sort.selectOption("");
  await expect(first).toHaveAccessibleName(NAME);
  // Outgoing rows remain mounted briefly during AG Grid's sort animation.
  await expect(panel.getByRole("gridcell")).toHaveCount(15);
  await panel.getByRole("button", { name: "Next Page" }).click();
  await expect(panel.getByRole("gridcell")).toHaveCount(1);
  await expect(panel.getByText("Viewer 14", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(panel.getByRole("columnheader")).toHaveText([
    "Followed At", "Display Name", "User Name", "User ID",
  ]);
  await expect(panel.getByText("Viewer 14", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel.getByRole("columnheader")).toHaveCount(1);
  await expect(panel.getByRole("columnheader").getByText("Follower", { exact: true })).toBeVisible();
  await expect(sort).toHaveValue("");
  await expect(panel.getByText("Viewer 14", { exact: true })).toBeVisible();
});

test("touch opens details and the synthetic profile after rotation @touch", async ({
  page, baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const panel = await openLists(page, baseURL!);
  const sort = panel.getByRole("combobox", { name: "Sort followers" });
  await sort.tap();
  await sort.selectOption("followed_at:desc");
  await expect(panel.locator('[row-index="0"] [role="gridcell"]')).toHaveAccessibleName("Viewer 14");
  await sort.selectOption("");
  const { details, link } = identity(panel);
  await expect(details).toHaveCount(1);
  await details.tap();
  await expectExpanded(panel, FOLLOWER.user_id);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectExpanded(panel, FOLLOWER.user_id);
  await details.tap();
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.tap();
  await expectExpanded(panel, FOLLOWER.user_id);
  await expectDisclosureInView(panel, FOLLOWER.user_id);
  await details.tap();
  const opened = page.waitForEvent("popup");
  await link.tap();
  const profile = await opened;
  await expect(profile).toHaveURL(PROFILE);
  await expect(profile).toHaveTitle("Synthetic profile");
  await profile.close();
});
