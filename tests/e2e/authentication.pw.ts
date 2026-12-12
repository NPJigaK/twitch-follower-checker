import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";

const grant = "https://id.twitch.tv/oauth2/authorize";
const validate = "https://id.twitch.tv/oauth2/validate";
const clientId = "h0pe6dkb6r51jzkk27ujasldoqgio9";
const scope = "moderator:read:followers";
const subject = "synthetic-channel";
const token = "synthetic-candidate";
const previous = "synthetic-previous";
const replacement = "synthetic-replacement";
const hour = 3_600_000;

const signIn = (page: Page) => page.getByRole("button", { name: "Authenticate with Twitch" });
const success = (page: Page) => page.getByText("Follower lists updated.", { exact: true });
const returnToPrevious = (page: Page) => page.getByRole("button", { name: "Return to previous account" });
const useSaved = (page: Page) => page.getByRole("button", { name: "Use saved account" });
const cancelled = (page: Page) => page.getByText(/authentication was cancelled/);
const changed = (page: Page) => page.getByText(/saved Twitch login changed/);
const removed = (page: Page) => page.getByText(/saved Twitch login was removed/);
const saved = (page: Page) => page.evaluate(() => localStorage.getItem("twitchAccessToken"));
const setSaved = (page: Page, value: string | null) => page.evaluate((login) => {
  if (login === null) localStorage.removeItem("twitchAccessToken");
  else localStorage.setItem("twitchAccessToken", login);
}, value);
const denial = (state: string) => `/?error=access_denied&error_description=do-not-render&state=${state}&keep=1`;

async function storageTab(page: Page) {
  const tab = await page.context().newPage();
  await tab.route("**/__auth-storage-fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Storage fixture</title>" })
  );
  await tab.goto("/__auth-storage-fixture");
  return tab;
}

async function setup(
  page: Page,
  baseURL?: string,
  existing?: { expires?: number; seed?: (tab: Page) => Promise<void> },
) {
  if (!baseURL) throw new Error("A local test server is required");
  const origin = new URL(baseURL).origin;
  const api = {
    checked: [] as string[],
    validationSubjects: new Map<number, string>(),
    followers: 0,
    status: 200,
    usersStatus: 200,
    expires: existing?.expires ?? 7200,
    hold: null as Promise<void> | null,
  };
  await page.context().routeWebSocket("**/*", (socket) => socket.close());
  await page.context().route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (url.origin + url.pathname === grant) {
      const state = url.searchParams.get("state") ?? "";
      const approved = new URL("/", origin);
      approved.hash = new URLSearchParams({ access_token: token, state }).toString();
      const denied = new URL(denial(state), origin);
      return route.fulfill({
        contentType: "text/html",
        body: `<title>Mock Twitch</title><meta name="viewport" content="width=device-width, initial-scale=1">
          <p><a href="${approved.href.replaceAll("&", "&amp;")}">Authorize on Twitch</a></p>
          <p><a href="${denied.href.replaceAll("&", "&amp;")}">Cancel on Twitch</a></p>`,
      });
    }
    if (url.href === validate) {
      api.checked.push(request.headers().authorization);
      const status = api.status;
      const userId = api.validationSubjects.get(api.checked.length) ?? subject;
      await api.hold;
      return route.fulfill({
        status,
        json: status === 200
          ? { client_id: clientId, scopes: [scope], expires_in: api.expires, user_id: userId }
          : { status },
      });
    }
    if (url.href === "https://api.twitch.tv/helix/users") {
      return route.fulfill({
        status: api.usersStatus,
        json: { data: [{ id: subject, login: "test", display_name: "Test" }] },
      });
    }
    if (url.origin + url.pathname === "https://api.twitch.tv/helix/channels/followers") {
      api.followers++;
      return route.fulfill({ json: { data: [], total: 0, pagination: {} } });
    }
    if (url.origin === "https://www.googletagmanager.com") {
      return route.fulfill({
        contentType: "application/javascript",
        body: "window.initialAnalyticsURL = location.href",
      });
    }
    return route.abort("blockedbyclient");
  });
  if (existing) {
    // Seed a previous browser session before mounting the app. Changing
    // storage under a running page would require an explicit login choice.
    const tab = await storageTab(page);
    await setSaved(tab, previous);
    await existing.seed?.(tab);
    await tab.close();
  }
  await page.goto("/");
  if (!existing) await expect(signIn(page)).toBeVisible();
  return api;
}

async function authorize(page: Page, action: "click" | "tap" = "click") {
  await signIn(page)[action]();
  await page.waitForURL(grant + "?**");
  const params = new URL(page.url()).searchParams;
  expect(params.get("client_id")).toBe(clientId);
  expect(params.get("redirect_uri")).toBe("https://twitch-follower-checker.devkey.jp/");
  expect(params.get("scope")).toBe(scope);
  expect(params.get("response_type")).toBe("token");
  expect(params.has("client_secret")).toBe(false);
  const state = params.get("state")!;
  expect(state).toMatch(/^[a-f0-9]{64}$/);
  return state;
}

async function expectClean(page: Page, path: string) {
  await expect.poll(() => page.evaluate(() => {
    const client = window as typeof window & {
      next: { router: { asPath: string } };
      initialAnalyticsURL?: string;
    };
    return [
      location.href.slice(location.origin.length),
      history.state?.as,
      client.next?.router?.asPath,
      client.initialAnalyticsURL?.slice(location.origin.length),
    ];
  })).toEqual([path, path, path, path]);
  const events = await page.evaluate(() => JSON.stringify([history.state, window.dataLayer]));
  expect(events).not.toMatch(/access_token|error_description|state=|synthetic-candidate|do-not-render/);
}

test("sign-in persists only after validation, keeps clean history and consumes state once", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  const state = await authorize(page);
  const callback = `/?keep=yes#access_token=${token}&state=${state}&scope=${scope}&token_type=bearer`;
  let release!: () => void;
  api.hold = new Promise<void>((resolve) => { release = resolve; });
  await page.goto(callback);
  await expect.poll(() => api.checked).toEqual([`Bearer ${token}`]);
  await expectClean(page, "/?keep=yes");
  expect(await saved(page)).toBeNull();
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain(token);
  release();
  await expect(success(page)).toBeVisible();
  expect(await saved(page)).toBe(token);

  const docs = page.locator('a[data-docs-link="primary"]');
  await docs.click();
  await expect(page).toHaveURL(/\/en\/?$/);
  await expect(page.getByRole("heading", { name: /What is Twitch Follower Checker/ })).toBeVisible();
  await page.goBack();
  await expect(success(page)).toBeVisible();
  await expectClean(page, "/?keep=yes");
  await page.goForward();
  await expect(page).toHaveURL(/\/en\/?$/);
  await expect(page.getByRole("heading", { name: /What is Twitch Follower Checker/ })).toBeVisible();

  const count = api.checked.length;
  await page.goto(callback);
  await expect(page.getByText(/couldn't confirm this sign-in/)).toBeVisible();
  expect(api.checked).toHaveLength(count);
  expect(await saved(page)).toBe(token);
  await expectClean(page, "/?keep=yes");
});

test("denial keeps the saved account paused until the user explicitly returns", async ({
  page, baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const state = await authorize(page);
  await page.goto(denial(state));
  await expect(cancelled(page)).toBeVisible();
  await expect(page.getByText("do-not-render")).toHaveCount(0);
  await expectClean(page, "/?keep=1");
  expect(await saved(page)).toBe(previous);
  expect(api.checked).toEqual([]);
  await expect(returnToPrevious(page)).toBeVisible();
  await page.addScriptTag({ content: axe.source });
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${colorScheme}\\b`));
    const alert = page.getByRole("main").getByRole("alert");
    const violations = await alert.evaluate(async (message) => {
      const engine = (window as typeof window & { axe: typeof axe }).axe;
      const result = await engine.run(message.parentElement!, { runOnly: ["color-contrast"] });
      return result.violations.map((violation) => violation.description);
    });
    expect(violations).toEqual([]);
  }
  await returnToPrevious(page).click();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${previous}`]);
});

test("replacing the saved login during authorization requires a fresh choice after denial and reload", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const tab = await storageTab(page);
  const state = await authorize(page);
  await setSaved(tab, replacement);
  await page.goto(denial(state));
  await expect(changed(page)).toBeVisible();
  await expect(returnToPrevious(page)).toHaveCount(0);
  await expect(useSaved(page)).toBeVisible();
  expect(api.checked).toEqual([]);

  await page.reload();
  await expect(useSaved(page)).toBeVisible();
  expect(api.checked).toEqual([]);
  await useSaved(page).click();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${replacement}`]);
});

test("clearing the saved login during authorization hides the return choice after denial", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const tab = await storageTab(page);
  const state = await authorize(page);
  await setSaved(tab, null);
  await page.goto(denial(state));
  await expect(removed(page)).toBeVisible();
  await expect(signIn(page)).toBeVisible();
  await expect(returnToPrevious(page)).toHaveCount(0);
  await expect(useSaved(page)).toHaveCount(0);
  expect(api.checked).toEqual([]);
  expect(await saved(page)).toBeNull();
});

test("a second tab replacing the login after denial removes the previous-account action", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const tab = await storageTab(page);
  const state = await authorize(page);
  await page.goto(denial(state));
  await expect(returnToPrevious(page)).toBeVisible();
  await setSaved(tab, replacement);
  await expect(changed(page)).toBeVisible();
  await expect(returnToPrevious(page)).toHaveCount(0);
  expect(api.checked).toEqual([]);
  await useSaved(page).click();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${replacement}`]);
});

test("releasing Space after the saved account changes requires a fresh activation", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const tab = await storageTab(page);
  const state = await authorize(page);
  await page.goto(denial(state));
  await returnToPrevious(page).focus();
  await expect(returnToPrevious(page)).toBeFocused();
  await page.keyboard.down("Space");
  expect(api.checked).toEqual([]);

  await setSaved(tab, replacement);
  await expect(changed(page)).toBeVisible();
  await expect(returnToPrevious(page)).toHaveCount(0);
  await expect(useSaved(page)).toBeVisible();
  await page.keyboard.up("Space");
  await expect(useSaved(page)).not.toBeFocused();
  await expect(useSaved(page)).toBeVisible();
  expect(api.checked).toEqual([]);

  await useSaved(page).press("Space");
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${replacement}`]);
});

test("returning to the page detects a cleared login after denial without a storage event", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const state = await authorize(page);
  await page.goto(denial(state));
  await expect(returnToPrevious(page)).toBeVisible();
  await page.evaluate(() => {
    localStorage.clear();
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect(removed(page)).toBeVisible();
  await expect(returnToPrevious(page)).toHaveCount(0);
  await expect(useSaved(page)).toHaveCount(0);
  expect(api.checked).toEqual([]);
});

test("a stale return action does not validate a newly saved account", async ({ page, baseURL }) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const state = await authorize(page);
  await page.goto(denial(state));
  await returnToPrevious(page).evaluate((button, login) => {
    // Same-document writes do not dispatch storage events. Fire the old action
    // before focus or visibility changes can tell the app about the new login.
    localStorage.setItem("twitchAccessToken", login);
    (button as HTMLElement).click();
  }, replacement);
  await expect(changed(page)).toBeVisible();
  expect(api.checked).toEqual([]);
  await useSaved(page).click();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${replacement}`]);
});

test("retry after selecting the previous account still requires a new choice if storage changes", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const state = await authorize(page);
  await page.goto(denial(state));
  api.status = 500;
  await returnToPrevious(page).click();
  const retry = page.getByRole("button", { name: "Retry authentication check" });
  await expect(retry).toBeVisible();
  api.status = 200;
  await retry.evaluate((button, login) => {
    localStorage.setItem("twitchAccessToken", login);
    (button as HTMLElement).click();
  }, replacement);
  await expect(changed(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${previous}`]);
  await useSaved(page).click();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${previous}`, `Bearer ${replacement}`]);
});

test("touch sign-in opens the follower lists after Twitch approval @touch", async ({ page, baseURL }) => {
  const api = await setup(page, baseURL);
  await authorize(page, "tap");
  await page.getByRole("link", { name: "Authorize on Twitch" }).tap();
  await expect(success(page)).toBeVisible();
  expect(await saved(page)).toBe(token);
  expect(api.checked).toEqual([`Bearer ${token}`]);
});

test("touch denial pauses the saved login until tapping return @touch", async ({ page, baseURL }) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  await authorize(page, "tap");
  await page.getByRole("link", { name: "Cancel on Twitch" }).tap();
  await expect(cancelled(page)).toBeVisible();
  await expect(returnToPrevious(page)).toBeVisible();
  expect(await saved(page)).toBe(previous);
  expect(api.checked).toEqual([]);
  await returnToPrevious(page).tap();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${previous}`]);
});

test("rejects unsolicited, missing, mismatched and expired transactions", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  const rejected = page.getByText(/couldn't confirm this sign-in/);
  await page.goto(`/?keep=0#access_token=${token}&state=unsolicited`);
  await expect(rejected).toBeVisible();
  await expectClean(page, "/?keep=0");
  const first = await authorize(page);
  await page.goto(`/#access_token=${token}`);
  await expect(rejected).toBeVisible();
  const second = await authorize(page);
  expect(second).not.toBe(first);
  await page.goto(`/#access_token=${token}&state=${first}`);
  await expect(rejected).toBeVisible();
  const third = await authorize(page);
  await page.clock.setFixedTime(new Date(Date.now() + 11 * 60_000));
  await page.goto(`/#access_token=${token}&state=${third}`);
  await expect(rejected).toBeVisible();
  await expectClean(page, "/");
  expect(api.checked).toEqual([]);
  expect(await saved(page)).toBeNull();
});

test("an unverified candidate can be retried without replacing the previous login", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const state = await authorize(page);
  api.status = 500;
  await page.goto(`/#access_token=${token}&state=${state}`);
  const retry = page.getByRole("button", { name: "Retry authentication check" });
  await expect(retry).toBeVisible();
  expect(await saved(page)).toBe(previous);
  api.status = 401;
  await retry.click();
  await expect(page.getByText(/session is no longer valid/)).toBeVisible();
  expect(await saved(page)).toBe(previous);
  api.status = 200;
  await page.getByRole("button", { name: "Use saved account" }).click();
  await expect(success(page)).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${token}`, `Bearer ${token}`, `Bearer ${previous}`]);
});

test("an hourly check preserves grids and a revoked login ends the session on return", async ({
  page, baseURL,
}) => {
  await page.clock.install();
  const api = await setup(page, baseURL, {});
  await expect(success(page)).toBeVisible();
  expect(api.checked).toHaveLength(1);
  await page.clock.fastForward(hour - 10_000);
  expect(api.checked).toHaveLength(1);
  await page.clock.fastForward(12_000);
  await expect.poll(() => api.checked.length).toBe(2);
  await expect(success(page)).toBeVisible();
  expect(api.followers).toBe(1);
  api.status = 401;
  await page.clock.setSystemTime(new Date(Date.now() + 3 * hour));
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await expect(page.getByText(/session is no longer valid/)).toBeVisible();
  expect(api.checked).toHaveLength(3);
  expect(api.followers).toBe(1);
  await expect(success(page)).toHaveCount(0);
  expect(await saved(page)).toBeNull();
});

test("an hourly check returning a different identity ends the session and preserves the baseline", async ({
  page, baseURL,
}) => {
  await page.clock.install();
  const snapshotKey = `previousFollowersKey:v1:${encodeURIComponent(subject)}`;
  const baseline = {
    snapshot: JSON.stringify({
      version: 1,
      broadcasterId: subject,
      followers: [{
        user_id: "synthetic-follower",
        user_login: "synthetic_follower",
        user_name: "Synthetic Follower",
        followed_at: "2026-01-01T00:00:00.000Z",
      }],
      checkedAt: "2026-02-01T00:00:00.000Z",
    }),
    checkedDate: "2026-01-31T00:00:00.000Z",
  };
  const api = await setup(page, baseURL, {
    seed: (tab) => tab.evaluate(({ key, seed }) => {
      localStorage.setItem(key, seed.snapshot);
      localStorage.setItem("lastCheckedDate", seed.checkedDate);
    }, { key: snapshotKey, seed: baseline }),
  });
  api.validationSubjects.set(2, "synthetic-other-channel");
  await expect(success(page)).toBeVisible();
  const refresh = page.getByRole("button", { name: "Refresh follower lists" });
  await expect(refresh).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${previous}`]);
  expect(api.followers).toBe(1);

  await page.clock.fastForward(hour + 1_000);
  await expect(page.getByText(/session is no longer valid/)).toBeVisible();
  await expect(signIn(page)).toBeVisible();
  await expect(refresh).toHaveCount(0);
  await expect(success(page)).toHaveCount(0);
  expect(api.checked).toEqual([`Bearer ${previous}`, `Bearer ${previous}`]);
  expect(api.followers).toBe(1);
  expect(await saved(page)).toBeNull();
  expect(await page.evaluate((key) => ({
    snapshot: localStorage.getItem(key),
    checkedDate: localStorage.getItem("lastCheckedDate"),
  }), snapshotKey)).toEqual(baseline);
});

test("early expiry starts validation and a late success cannot undo follower invalidation", async ({
  page, baseURL,
}) => {
  await page.clock.install();
  const api = await setup(page, baseURL, { expires: 30 });
  await expect(success(page)).toBeVisible();
  let release!: () => void;
  api.hold = new Promise<void>((resolve) => { release = resolve; });
  await page.clock.fastForward(31_000);
  await expect.poll(() => api.checked.length).toBe(2);
  // A refresh error and a signed-out notice can have identical copy. The
  // first visible invalidation must not precede removing the rejected login.
  await page.evaluate(() => {
    const main = document.querySelector("main")!;
    const observer = new MutationObserver(() => {
      if (!main.textContent?.includes("session is no longer valid")) return;
      main.dataset.loginRemoved = String(localStorage.getItem("twitchAccessToken") === null);
      observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true, characterData: true });
  });
  api.usersStatus = 401;
  await page.getByRole("button", { name: "Refresh follower lists" }).click();
  await expect(page.getByText(/session is no longer valid/)).toBeVisible();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole("main")).toHaveAttribute("data-login-removed", "true");
  expect(await saved(page)).toBeNull();
  release();
  await page.clock.fastForward(hour);
  await expect(signIn(page)).toBeVisible();
  expect(await saved(page)).toBeNull();
  expect(api.checked).toHaveLength(2);
  expect(api.followers).toBe(1);
});

test("a delayed candidate cannot overwrite a newer saved login", async ({ page, baseURL }) => {
  const api = await setup(page, baseURL);
  const state = await authorize(page);
  let release!: () => void;
  api.hold = new Promise<void>((resolve) => { release = resolve; });
  await page.goto(`/#access_token=${token}&state=${state}`);
  await expect.poll(() => api.checked.length).toBe(1);
  await setSaved(page, previous);
  release();
  await expect(page.getByText(/saved Twitch login changed/)).toBeVisible();
  expect(await saved(page)).toBe(previous);
  expect(api.followers).toBe(0);
});

test("scrubs the callback before a browser storage failure", async ({ page, baseURL }) => {
  const api = await setup(page, baseURL);
  const state = await authorize(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() { throw new DOMException("Blocked", "SecurityError"); },
    });
  });
  await page.goto(`/?keep=1#access_token=${token}&state=${state}`);
  await expect(page.getByText(/Browser storage is unavailable/)).toBeVisible();
  await expectClean(page, "/?keep=1");
  expect(api.checked).toHaveLength(0);
});

test("a failed save keeps the previous account paused even after reload", async ({ page, baseURL }) => {
  const api = await setup(page, baseURL);
  await setSaved(page, previous);
  const state = await authorize(page);
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "twitchAccessToken") throw new DOMException("Full", "QuotaExceededError");
      set.call(this, key, value);
    };
  });
  await page.goto(`/#access_token=${token}&state=${state}`);
  await expect(page.getByText(/Browser storage is unavailable/)).toBeVisible();
  expect(await saved(page)).toBe(previous);
  await page.reload();
  await expect(page.getByRole("button", { name: "Use saved account" })).toBeVisible();
  expect(api.checked).toEqual([`Bearer ${token}`]);
  expect(api.followers).toBe(0);
});

test("a terminal provider error consumes state and a same-page replay is scrubbed", async ({
  page, baseURL,
}) => {
  const api = await setup(page, baseURL);
  const state = await authorize(page);
  await page.goto(`/#error=server_error&state=${state}`);
  const rejected = page.getByText(/couldn't confirm this sign-in/);
  await expect(rejected).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("twitchOAuthTransaction"))).toBeNull();
  await page.evaluate((fragment) => { location.hash = fragment; }, `access_token=${token}&state=${state}`);
  await expectClean(page, "/");
  await expect(rejected).toBeVisible();
  await page.goto(`/?keep=test#access_token=${token}&state=${state}`);
  await expectClean(page, "/?keep=test");
  await expect(rejected).toBeVisible();
  expect(api.checked).toEqual([]);
  expect(await saved(page)).toBeNull();
});
