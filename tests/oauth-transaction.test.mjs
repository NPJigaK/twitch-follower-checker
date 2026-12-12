import assert from "node:assert/strict";
import test from "node:test";

const {
  captureOAuthCallback, loginFingerprint, readCallback, selectionKey, takeOAuthResult,
} = await import("../lib/oauthTransaction.ts");

const read = (path) => readCallback(new URL(path, "https://fixture.invalid"));

test("normal navigation, documentation anchors and non-root URLs are left alone", () => {
  for (const path of ["/", "/?ref=one#debug", "/en/#state=doc", "/?scope=a#heading"]) {
    assert.equal(read(path), null);
  }
});

test("only Twitch callback keys are removed and unrelated encodings survive", () => {
  assert.deepEqual(
    read("/?ref=one%20two&ref=three#access_token=example%2Bvalue&state=once&token_type=bearer&scope=a&debug"),
    { path: "/?ref=one%20two&ref=three#debug", result: { kind: "success", state: "once", token: "example+value" } }
  );
  for (const path of [
    "/?error=access_denied&error_description=hidden&state=once#heading",
    "/#error=access_denied&state=once&heading",
  ]) {
    assert.deepEqual(read(path), { path: "/#heading", result: { kind: "denied", state: "once" } });
  }
});

test("ambiguous, misplaced or incomplete results fail closed and are scrubbed", () => {
  for (const path of [
    "/?access_token=example&state=s",
    "/?code=example&state=s",
    "/?error=access_denied&state=s#access_token=example",
    "/?state=s#access_token=example",
    "/#access_token=example&state=",
    "/#access_token=%20&state=s",
    "/#access_token=example&error=access_denied&state=s",
    "/#access_token=example&error_description=hidden&state=s",
    "/#access_token=example&state=s&state=s",
    "/#access_token=example&access_token=example&state=s",
    "/#%61ccess_token=example&st%61te=s&state=another",
  ]) {
    const { path: cleaned, result } = read(path);
    assert.equal(cleaned, "/");
    assert.equal(result.kind, "invalid");
    assert.equal("token" in result, false);
  }
});

test("the prior login marker is bound to the attempt and contains no reusable credential", async () => {
  assert.equal(await loginFingerprint("first", null), null);
  const marker = await loginFingerprint("first", "synthetic-token");
  assert.match(marker, /^[a-f0-9]{64}$/);
  assert.equal(marker, await loginFingerprint("first", "synthetic-token"));
  assert.notEqual(marker, await loginFingerprint("next", "synthetic-token"));
  assert.notEqual(marker, await loginFingerprint("first", "synthetic-other"));
});

test("only a matching denial returns the previous-login marker and consumes the attempt", async (t) => {
  const transactionKey = "twitchOAuthTransaction";
  const transaction = {
    state: "synthetic-attempt",
    createdAt: Date.now(),
    previousLogin: await loginFingerprint("synthetic-attempt", "synthetic-saved"),
  };
  const stored = new Map([[transactionKey, JSON.stringify(transaction)]]);
  const location = { href: "" };
  const fixture = {
    location,
    history: { replaceState() {} },
    sessionStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
  };
  Object.defineProperty(globalThis, "window", { value: fixture, configurable: true });
  t.after(() => { delete globalThis.window; });

  const deny = (state) => {
    location.href = `https://fixture.invalid/?error=access_denied&state=${state}`;
    assert.equal(captureOAuthCallback(), true);
    return takeOAuthResult();
  };
  assert.deepEqual(deny("unrelated"), { kind: "invalid" });
  assert.equal(stored.has(transactionKey), true);
  assert.deepEqual(deny(transaction.state), { kind: "denied", transaction });
  assert.equal(stored.has(transactionKey), false);
  assert.equal(stored.get(selectionKey), "1");
  assert.deepEqual(deny(transaction.state), { kind: "invalid" });
});
