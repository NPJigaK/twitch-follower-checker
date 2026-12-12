const transactionKey = "twitchOAuthTransaction";
export const selectionKey = "twitchLoginAwaitingSelection";
const transactionLifetime = 10 * 60_000;
const resultKeys = ["access_token", "error", "error_description", "code", "state"];
const callbackKeys = [...resultKeys, "scope", "token_type", "error_uri", "expires_in"];

type Transaction = {
  state: string;
  createdAt: number;
  previousLogin: string | null;
};

type Callback =
  | { kind: "invalid"; state?: string }
  | { kind: "denied"; state: string }
  | { kind: "success"; state: string; token: string };

export type OAuthResult =
  | { kind: "invalid" }
  | { kind: "denied"; transaction: Transaction }
  | { kind: "success"; token: string; transaction: Transaction };

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

// Bind the round trip to the saved login without copying a bearer token
// into sessionStorage. A different tab may change it while Twitch is open.
export async function loginFingerprint(state: string, token: string | null) {
  if (token === null) return null;
  const input = new TextEncoder().encode(`${state}:${token}`);
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", input)));
}

export async function startAuthorization(
  clientId: string,
  redirectUri: string,
  scope: string,
  savedToken: string | null
) {
  const state = hex(crypto.getRandomValues(new Uint8Array(32)));
  const transaction: Transaction = {
    state,
    createdAt: Date.now(),
    previousLogin: await loginFingerprint(state, savedToken),
  };
  window.sessionStorage.setItem(transactionKey, JSON.stringify(transaction));
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "token",
    scope,
    state,
  });
  window.location.assign(`https://id.twitch.tv/oauth2/authorize?${query}`);
}

function parseResult(query: URLSearchParams, fragment: URLSearchParams): Callback {
  const inQuery = resultKeys.some((key) => query.has(key));
  const params = inQuery ? query : fragment;
  const states = [...query.getAll("state"), ...fragment.getAll("state")];
  const state = states.length === 1 ? states[0] : undefined;
  if (
    !state ||
    params.has("code") ||
    (inQuery && resultKeys.some((key) => fragment.has(key))) ||
    resultKeys.some((key) => params.getAll(key).length > 1)
  ) {
    return { kind: "invalid", state };
  }
  if (params.has("error")) {
    return params.get("error") === "access_denied" && !params.has("access_token")
      ? { kind: "denied", state }
      : { kind: "invalid", state };
  }
  const token = fragment.get("access_token");
  return !inQuery && token?.trim() && !fragment.has("error_description")
    ? { kind: "success", state, token }
    : { kind: "invalid", state };
}

export function readCallback(url: URL) {
  if (url.pathname !== "/") return null;
  const query = url.searchParams;
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (!resultKeys.some((key) => query.has(key) || fragment.has(key))) return null;

  const result = parseResult(query, fragment);
  // Keep unrelated values (including an ordinary #anchor) byte-for-byte.
  const clean = (value: string) => value.slice(1).split("&").filter((part) => {
    const key = new URLSearchParams(part).keys().next().value;
    return !key || !callbackKeys.includes(key);
  }).join("&");
  const search = clean(url.search);
  const hash = clean(url.hash);
  const path = "/" + (search ? "?" + search : "") + (hash ? "#" + hash : "");
  return { result, path };
}

let callback: OAuthResult | null = null;

export function captureOAuthCallback(): boolean {
  const parsed = readCallback(new URL(window.location.href));
  if (!parsed) return false;
  try {
    const current = window.history.state;
    // On same-page hash changes Next handles popstate before hashchange
    // and copies the fragment into "as". Retain its key, options and route.
    const historyState = current?.__N
      ? { ...current, as: parsed.path }
      : current;
    window.history.replaceState(historyState, "", parsed.path);
  } catch {
    parsed.result = { kind: "invalid" };
    window.location.replace(parsed.path);
  }
  // If the page is reloaded before React mounts or while validation is in
  // flight, a previously saved login still requires explicit confirmation.
  try {
    callback = consumeTransaction(parsed.result);
    window.sessionStorage.setItem(selectionKey, "1");
  } catch {
    // Never accept a credential if the transaction could not be consumed.
    callback = { kind: "invalid" };
  }
  return true;
}

// Only a matching callback consumes the pending attempt. Treat sessionStorage
// as untrusted and never expose provider text in the UI or logs.
export function takeOAuthResult(): OAuthResult | null {
  const result = callback;
  callback = null;
  return result;
}

function consumeTransaction(result: Callback): OAuthResult {
  if (!result.state) return { kind: "invalid" };
  const storage = window.sessionStorage;
  const raw = storage.getItem(transactionKey);
  let transaction: Transaction | null = null;
  try {
    if (raw) transaction = JSON.parse(raw);
  } catch {
    storage.removeItem(transactionKey);
  }
  if (!transaction || transaction.state !== result.state) {
    return { kind: "invalid" };
  }
  storage.removeItem(transactionKey);
  const age = Date.now() - transaction.createdAt;
  if (!Number.isSafeInteger(transaction.createdAt) || age < 0 || age >= transactionLifetime) {
    return { kind: "invalid" };
  }
  return result.kind === "success"
    ? { kind: "success", token: result.token, transaction }
    : result.kind === "denied"
      ? { kind: "denied", transaction }
      : { kind: "invalid" };
}
