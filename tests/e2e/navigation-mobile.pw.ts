import { expect, test, type Locator, type Page } from "@playwright/test";

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };
const repository = "https://github.com/NPJigaK/twitch-follower-checker";
const broadcasterId = "channel-e2e";
const twitchResponses = new Map<string, object>([
  [
    "https://id.twitch.tv/oauth2/validate",
    {
      client_id: "h0pe6dkb6r51jzkk27ujasldoqgio9",
      scopes: ["moderator:read:followers"],
      expires_in: 3600,
      user_id: broadcasterId,
    },
  ],
  [
    "https://api.twitch.tv/helix/users",
    { data: [{ id: broadcasterId, login: "channel_e2e", display_name: "Channel E2E" }] },
  ],
  [
    "https://api.twitch.tv/helix/channels/followers",
    { data: [], total: 0, pagination: {} },
  ],
]);

async function expectTabStop(
  page: Page,
  key: "Tab" | "Shift+Tab",
  target: Locator,
) {
  await page.keyboard.press(key);
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
}

async function keyboardIncludesLinks(page: Page) {
  // WebKit includes links on some platforms and skips them on others.
  // Measure the native preference independently of the app's tab order.
  await page.setContent('<a href="#target">Link</a><button>Button</button>');
  await page.keyboard.press("Tab");
  const first = await page.locator(":focus").evaluate((node) => node.tagName);
  expect(["A", "BUTTON"]).toContain(first);
  return first === "A";
}

test.use({ viewport: portrait });

for (const signedIn of [false, true]) {
  test(`mobile header keyboard traversal ${signedIn ? "with" : "without"} a Twitch session`, async ({
    page,
    baseURL,
    browserName,
  }) => {
    if (!baseURL) throw new Error("The keyboard tests require a local baseURL");
    const tabsToLinks = browserName !== "webkit" || await keyboardIncludesLinks(page);
    const origin = new URL(baseURL).origin;
    const unexpectedRequests: string[] = [];
    await page.context().route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) {
        await route.continue();
        return;
      }

      const endpoint = `${url.origin}${url.pathname}`;
      const response = signedIn && twitchResponses.get(endpoint);
      if (response) {
        await route.fulfill({ json: response });
        return;
      }

      if (url.origin !== "https://www.googletagmanager.com") {
        unexpectedRequests.push(endpoint);
      }
      await route.abort("blockedbyclient");
    });

    if (signedIn) {
      await page.addInitScript((localOrigin) => {
        if (location.origin === localOrigin) {
          localStorage.setItem(
            "twitchAccessToken",
            "synthetic-e2e-token-not-a-real-credential",
          );
        }
      }, origin);
      await page.emulateMedia({ reducedMotion: "reduce" });
    }

    await page.goto("/");
    const navbar = page.getByRole("navigation");
    const home = navbar.getByRole("link", {
      name: "Twitch Follower Checker home",
      exact: true,
    });
    const github = navbar.getByRole("link", { name: "GitHub", exact: true });
    const toggle = navbar.getByRole("button", { name: "Menu", exact: true });
    const sidebar = page.locator(".nextra-sidebar-container");
    const panel = sidebar.and(page.getByRole("complementary"));
    const search = panel.getByRole("combobox");
    const action = page.getByRole("main").getByRole("button", {
      name: signedIn ? "Refresh follower lists" : "Authenticate with Twitch",
      exact: true,
    });

    await expect(action).toBeEnabled();
    await expect(home).toHaveAttribute("href", "/");
    await expect(home).toBeInViewport();
    await expect(github).toHaveAttribute("href", repository);
    await expect(github).toBeInViewport();
    await expect(github.locator("svg")).toBeVisible();
    await expect(sidebar).toHaveCount(1);
    await expect(panel).toHaveCount(0);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    if (tabsToLinks) {
      await expectTabStop(page, "Tab", home);
      await expectTabStop(page, "Tab", github);
    }
    await expectTabStop(page, "Tab", toggle);
    await expectTabStop(page, "Tab", action);
    await expectTabStop(page, "Shift+Tab", toggle);
    if (tabsToLinks) {
      await expectTabStop(page, "Shift+Tab", github);
      await expectTabStop(page, "Shift+Tab", home);
      await expectTabStop(page, "Tab", github);
      await expectTabStop(page, "Tab", toggle);
    }

    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("link", { name: "GitHub", exact: true }))
      .toHaveAttribute("href", repository);
    await expectTabStop(page, "Tab", search);
    await expectTabStop(page, "Shift+Tab", toggle);
    await expectTabStop(page, "Tab", search);
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toHaveCount(0);
    await expectTabStop(page, "Tab", action);
    await expectTabStop(page, "Shift+Tab", toggle);

    await page.keyboard.press("Enter");
    await expectTabStop(page, "Tab", search);
    const focused = page.locator(":focus");
    for (let i = 0; i < 24 && (await panel.isVisible()); i += 1) {
      await page.keyboard.press("Tab");
      await expect(focused).toBeInViewport();
    }
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(action).toBeFocused();
    await expectTabStop(page, "Shift+Tab", toggle);

    await page.keyboard.press("Enter");
    await expectTabStop(page, "Tab", search);
    await page.setViewportSize(landscape);
    await expect(toggle).toBeHidden();
    await expect(panel).toHaveCount(0);
    await expect(home).toBeFocused();

    const documentation = navbar.getByRole("link").and(
      navbar.locator('a[data-docs-link="primary"]'),
    );
    await expect(documentation).toHaveAccessibleName(/\S/);
    const languages = navbar.getByRole("button", {
      name: "lang(doc)",
      exact: true,
    });
    const desktopSearch = navbar.getByRole("combobox");
    if (tabsToLinks) await expectTabStop(page, "Tab", documentation);
    await expectTabStop(page, "Tab", languages);
    await expectTabStop(page, "Tab", desktopSearch);
    if (tabsToLinks) await expectTabStop(page, "Tab", github);
    await expectTabStop(page, "Tab", action);
    if (tabsToLinks) await expectTabStop(page, "Shift+Tab", github);
    await expectTabStop(page, "Shift+Tab", desktopSearch);
    await expectTabStop(page, "Shift+Tab", languages);
    if (tabsToLinks) {
      await expectTabStop(page, "Shift+Tab", documentation);
      await expectTabStop(page, "Shift+Tab", home);
    } else {
      await home.focus();
    }

    await page.setViewportSize(portrait);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toHaveCount(0);
    if (tabsToLinks) await expectTabStop(page, "Tab", github);
    await expectTabStop(page, "Tab", toggle);
    await expectTabStop(page, "Tab", action);
    await expectTabStop(page, "Shift+Tab", toggle);
    if (tabsToLinks) {
      await expectTabStop(page, "Shift+Tab", github);
      await expectTabStop(page, "Shift+Tab", home);
    }

    for (const shortcut of ["Control+k", "Meta+k", "/"]) {
      await page.keyboard.press(shortcut);
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(search).toBeFocused();
      await expect(search).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(toggle).toBeFocused();
      await expect(panel).toHaveCount(0);
    }

    // Headless UI makes the header inert while these popups are open.
    // Rotation must release the popup and return focus to a visible link.
    await toggle.click();
    if (signedIn) {
      await panel.getByRole("button", { name: "System" }).click();
    } else {
      await search.fill("follower");
      await expect(page.getByRole("option").first()).toBeVisible();
    }
    const options = page.getByRole("listbox");
    await expect(options).toBeVisible();
    await page.setViewportSize(landscape);
    await expect(options).toBeHidden();
    await expect(home).toBeFocused();
    await expect(home).toBeInViewport();
    expect(unexpectedRequests).toEqual([]);
  });
}
