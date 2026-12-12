import { useCallback, useEffect, useRef, useState } from "react";
import {
  captureOAuthCallback,
  loginFingerprint,
  selectionKey,
  takeOAuthResult,
  type OAuthResult,
} from "./oauthTransaction";
import { accessTokenKey, clientId } from "./constants";
import {
  TwitchRequestError,
  validateAccessToken,
} from "./twitchApi";

export type TwitchAuthenticationReason =
  | "missing_token"
  | "invalid_token"
  | "missing_scope"
  | "oauth_denied"
  | "oauth_invalid"
  | "login_changed"
  | "choose_login";

export type TwitchAuthenticationErrorCode =
  | "storage_unavailable"
  | "network"
  | "timeout"
  | "server_error"
  | "rate_limited"
  | "invalid_response";

export type TwitchAuthenticationState =
  | Readonly<{ status: "checking" }>
  | Readonly<{
      status: "authenticated";
      credentials: {
        accessToken: string;
        userId: string;
        scopes: string[];
      };
    }>
  | Readonly<{
      status: "unauthenticated";
      reason: TwitchAuthenticationReason;
      canResume?: boolean;
      selectionVersion?: number;
    }>
  | Readonly<{
      status: "error";
      code: TwitchAuthenticationErrorCode;
      retryAt: number | null;
    }>;

export const AUTHENTICATION_MESSAGES: Record<
  Exclude<TwitchAuthenticationReason, "missing_token"> |
    TwitchAuthenticationErrorCode,
  string
> = {
  invalid_token:
    "Your Twitch session is no longer valid. Please authenticate with Twitch again.",
  missing_scope:
    "This app needs permission to read your followers. Please authenticate with Twitch again.",
  oauth_denied:
    "Twitch authentication was cancelled. Try again when you are ready.",
  oauth_invalid:
    "We couldn't confirm this sign-in. Please start again from this page.",
  login_changed:
    "Your saved Twitch login changed. Please confirm which login to use.",
  choose_login:
    "You have a saved Twitch login. Continue with it or sign in again.",
  storage_unavailable:
    "Browser storage is unavailable. Enable site storage and try again.",
  network:
    "Twitch authentication could not be checked. Check your connection and try again.",
  timeout: "The Twitch authentication check timed out. Please try again.",
  server_error: "Twitch is temporarily unavailable. Please try again later.",
  rate_limited:
    "Twitch temporarily rate-limited this check. Please retry after the cooldown.",
  invalid_response:
    "Twitch returned an unexpected authentication response. Please try again later.",
};

const mapAuthenticationError = (
  error: TwitchRequestError
): Extract<TwitchAuthenticationState, { status: "error" }> => {
  let code: TwitchAuthenticationErrorCode;
  switch (error.code) {
    case "network":
      code = "network";
      break;
    case "timeout":
      code = "timeout";
      break;
    case "server_error":
      code = "server_error";
      break;
    case "rate_limited":
      code = "rate_limited";
      break;
    default:
      code = "invalid_response";
  }

  const retryAt =
    error.code === "rate_limited"
      ? error.rateLimitReset !== undefined
        ? error.rateLimitReset * 1000
        : Date.now() + 60_000
      : null;

  return { status: "error", code, retryAt };
};

export type AuthenticationInvalidationReason =
  | "invalid_token"
  | "missing_scope";

const hour = 60 * 60_000;

const storageError = {
  status: "error",
  code: "storage_unavailable",
  retryAt: null,
} as const;

export function useTwitchAuthentication() {
  const [state, setState] = useState<TwitchAuthenticationState & {
    savedLogin?: string | null;
  }>({
    status: "checking",
  });
  const [attempt, setAttempt] = useState(0);
  const [, setRetryTimerRevision] = useState(0);
  // Retain a candidate across Strict Mode's effect replay and transient
  // retries. Only a validated login may be written to persistent storage.
  const resultRef = useRef<OAuthResult | null | undefined>(undefined);
  const selectionRef = useRef<{ savedLogin: string | null; confirmed: boolean } | null>(null);
  // Remount the resume button so a Space keyup cannot activate a replacement choice.
  const selectionVersion = useRef(0);
  const invalidateRef = useRef<(
    token: string, reason: AuthenticationInvalidationReason
  ) => void>(() => {});

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let nextCheck = Infinity;
    let saved: string | null | undefined;
    let checking = false;
    let authenticatedUser: string | undefined;

    const stop = () => {
      controller.abort();
      window.clearTimeout(timer);
      nextCheck = Infinity;
    };

    const failStorage = () => {
      stop();
      setState({ ...storageError, savedLogin: saved });
    };

    const pause = (reason: TwitchAuthenticationReason, currentLogin = saved ?? null) => {
      stop();
      if (resultRef.current?.kind === "success") resultRef.current = null;
      saved = currentLogin;
      try {
        const canResume = Boolean(currentLogin);
        if (canResume || reason === "login_changed") sessionStorage.setItem(selectionKey, "1");
        setState({
          status: "unauthenticated",
          reason,
          canResume,
          savedLogin: currentLogin,
          selectionVersion: ++selectionVersion.current,
        });
      } catch {
        failStorage();
      }
    };

    // Keep watching the saved login while a choice or retry is on screen,
    // including after the validation controller has been stopped.
    const savedLoginIsCurrent = () => {
      if (saved === undefined) return false;
      try {
        const currentLogin = localStorage.getItem(accessTokenKey);
        if (currentLogin === saved) return true;
        pause("login_changed", currentLogin);
      } catch {
        failStorage();
      }
      return false;
    };

    const stillCurrent = () => !signal.aborted && savedLoginIsCurrent();

    const reject = (token: string, reason: AuthenticationInvalidationReason) => {
      if (!stillCurrent()) return;
      if (token === saved) {
        try {
          localStorage.removeItem(accessTokenKey);
          saved = null;
        } catch {
          // End this session even when the browser refuses persistent cleanup.
          stop();
          resultRef.current = null;
          setState({ status: "unauthenticated", reason });
          return;
        }
      }
      pause(reason);
    };

    invalidateRef.current = (token, reason) => {
      if (authenticatedUser && token === saved) reject(token, reason);
    };

    const validate = async () => {
      if (checking || !stillCurrent()) return;
      checking = true;
      window.clearTimeout(timer);
      const result = resultRef.current;
      const candidate = result?.kind === "success" ? result : null;
      const token = candidate?.token ?? saved;

      try {
        if (result && result.kind !== "invalid") {
          const { state, previousLogin } = result.transaction;
          const fingerprint = await loginFingerprint(state, saved ?? null);
          if (!stillCurrent()) return;
          if (previousLogin !== fingerprint) {
            pause("login_changed");
            return;
          }
          if (result.kind === "denied") {
            pause("oauth_denied");
            return;
          }
        }
        if (!token) {
          pause("missing_token");
          return;
        }
        const started = Date.now();
        const validated = await validateAccessToken(token, clientId, { signal });
        if (!stillCurrent()) return;
        if (authenticatedUser && authenticatedUser !== validated.user_id) {
          reject(token, "invalid_token");
          return;
        }

        if (!authenticatedUser) {
          try {
            if (candidate) localStorage.setItem(accessTokenKey, token);
            sessionStorage.removeItem(selectionKey);
          } catch {
            failStorage();
            return;
          }
          saved = token;
          resultRef.current = null;
          selectionRef.current = null;
          authenticatedUser = validated.user_id;
          setState({
            status: "authenticated",
            credentials: {
              accessToken: token,
              userId: validated.user_id,
              scopes: validated.scopes,
            },
          });
        }

        // A successful background check must not remount or refresh the grids.
        nextCheck = started + Math.min(hour, validated.expires_in * 1000);
        timer = window.setTimeout(validate, Math.max(0, nextCheck - Date.now()));
      } catch (cause) {
        if (!stillCurrent()) return;
        if (cause instanceof TwitchRequestError) {
          if (token && (cause.code === "auth_invalid" || cause.code === "permission_denied")) {
            reject(token, cause.code === "auth_invalid" ? "invalid_token" : "missing_scope");
            return;
          }
          setState({ ...mapAuthenticationError(cause), savedLogin: saved });
        } else {
          setState({ status: "error", code: "invalid_response", retryAt: null, savedLogin: saved });
        }
        stop();
      } finally {
        checking = false;
      }
    };

    const checkOnReturn = () => {
      if (!savedLoginIsCurrent() || signal.aborted) return;
      try {
        if (authenticatedUser && sessionStorage.getItem(selectionKey)) {
          pause("choose_login");
          return;
        }
      } catch {
        failStorage();
        return;
      }
      if (Date.now() >= nextCheck) void validate();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === accessTokenKey) savedLoginIsCurrent();
    };
    const onHashChange = () => {
      // Pasting a callback on the home page can be a same-document navigation.
      if (!captureOAuthCallback()) return;
      stop();
      resultRef.current = undefined;
      selectionRef.current = null;
      setAttempt((value) => value + 1);
    };

    setState({ status: "checking" });
    try {
      if (resultRef.current === undefined) resultRef.current = takeOAuthResult();
      const result = resultRef.current;
      saved = localStorage.getItem(accessTokenKey);
      const selection = selectionRef.current;
      if (selection && selection.savedLogin !== saved) {
        selectionRef.current = null;
        pause("login_changed");
      } else if (result?.kind === "invalid") {
        pause("oauth_invalid");
      } else if (!result && saved && !selection?.confirmed && sessionStorage.getItem(selectionKey)) {
        pause("choose_login");
      } else {
        void validate();
      }
    } catch {
      failStorage();
    }

    window.addEventListener("storage", onStorage);
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("focus", checkOnReturn);
    window.addEventListener("pageshow", checkOnReturn);
    document.addEventListener("visibilitychange", checkOnReturn);
    return () => {
      stop();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("focus", checkOnReturn);
      window.removeEventListener("pageshow", checkOnReturn);
      document.removeEventListener("visibilitychange", checkOnReturn);
    };
  }, [attempt]);

  useEffect(() => {
    if (state.status !== "error" || state.retryAt === null || state.retryAt <= Date.now()) {
      return;
    }
    const timer = window.setTimeout(
      () => setRetryTimerRevision((revision) => revision + 1),
      Math.min(state.retryAt - Date.now(), 2_147_483_647)
    );
    return () => window.clearTimeout(timer);
  }, [state]);

  const canRetry =
    state.status === "error" &&
    (state.retryAt === null || state.retryAt <= Date.now());

  const checkSelectedLogin = (confirmed: boolean) => {
    // Bind the action to the login behind the rendered button. Storage may
    // change before its event arrives or before the next effect starts.
    selectionRef.current = { savedLogin: state.savedLogin ?? null, confirmed };
    setAttempt((value) => value + 1);
  };

  const retry = () => {
    if (!canRetry) return;
    const selection = selectionRef.current;
    checkSelectedLogin(selection?.confirmed === true && selection.savedLogin === state.savedLogin);
  };

  const resume = () => {
    if (state.status !== "unauthenticated" || !state.canResume) return;
    resultRef.current = null;
    checkSelectedLogin(true);
  };

  const activeToken = state.status === "authenticated" ? state.credentials.accessToken : null;
  const invalidate = useCallback((reason: AuthenticationInvalidationReason) => {
    if (activeToken) invalidateRef.current(activeToken, reason);
  }, [activeToken]);

  return { state, retry, resume, invalidate, canRetry };
}
