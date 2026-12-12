# Twitch sign-in on the static site

Decision for [#215](https://github.com/NPJigaK/twitch-follower-checker/issues/215) · 2026-12-12 · Phase 1 implemented, protocol migration pending.

## Decision

Keep the static export, existing root URL and persistent login for this release. Preserve the previous login when a new sign-in is cancelled. Require the user to select it before showing any lists. Validate a new login before replacing the saved token. The choice to resume is per tab and survives reloads in that tab.

The target is **Authorization Code with S256 PKCE using a Public Twitch client**. Twitch now [documents this option for browser JavaScript](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/#pkce-enhanced-authorization-code-grant-flow). The current registration's Client Type is unknown. A static export can host the redirect and start a public-client exchange. A confidential exchange would need a trusted server.

## Current behavior and residual risk

- A click starts one same-tab transaction. Its random 256-bit state, creation time and a state-bound SHA-256 fingerprint of any previous login go into session storage. Starting again replaces it. The ten-minute window is a product choice. An unambiguous matching response consumes the attempt even on denial or provider error.
- The Pages Router starts with a cleaned URL. The callback travels in memory to the authentication hook. A success must come through the fragment. A denial can arrive in the query or fragment. Returned descriptions are never used as UI copy. Normal parameters and anchors survive.
- The old login stays paused during verification and after cancellation, failed verification or failed persistence. Explicit return runs validation again. If the saved login changes during sign-in or while a choice is on screen, discard the old choice and require a fresh selection. If the login was cleared, hide the return action. Authentication never deletes a follower snapshot or its date. Follower access still requires the validated subject to match the authenticated Twitch user.
- Check at startup and at the earlier of one hour or reported expiry. Check overdue sessions on return from suspension. A successful periodic check leaves the grid mounted. An invalid login ends the active session. A temporary failure offers retry. A changed saved token stops stale work. Web Storage provides no atomic compare-and-swap across tabs. Coordinating simultaneous snapshot writes remains with [#216](https://github.com/NPJigaK/twitch-follower-checker/issues/216).
- The interim implicit flow still delivers a bearer token in a fragment. [RFC 10017 §7.2](https://www.rfc-editor.org/rfc/rfc10017.html#section-7.2) requires browser clients to use the authorization code grant. This phase does **not** meet that requirement. Early cleanup limits exposure after script startup. It cannot hide an initial query from the host, prevent scripts in the origin from reading storage, or clear a URL when JavaScript never starts. [RFC 10017 §8.5](https://www.rfc-editor.org/rfc/rfc10017.html#section-8.5) describes the storage risk. Keep only the existing validated access token across sessions. Do not persist an unvalidated candidate or add a refresh token.

## Migration gates

The [Phase 1 contract review](p1-contract-review.md) records the current rejection and recovery rules.

1. Confirm the Client Type and exact redirect URI `https://twitch-follower-checker.devkey.jp/` in the Twitch console. Test the browser exchange, including CORS, against an approved test registration. If the existing client is Confidential, review a separate Public registration and the reauthorization impact. A change of client ID invalidates the application's existing client-ID match.
2. Keep state and use a fresh verifier per attempt, a base64url SHA-256 challenge, `S256` and `response_type=code`. Consume the query response once. POST the code, matching verifier, public client ID, original redirect URI and grant type to the token endpoint. Never ship a client secret. Do not silently downgrade to implicit on failure. See [RFC 9700 §2.1.1](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.1.1) and [RFC 10017 §6.3.2](https://www.rfc-editor.org/rfc/rfc10017.html#section-6.3.2).
3. Review persistence, expiration, any proposed refresh-token lifecycle and rollback before enabling the exchange. Test denial, wrong or reused codes, expiry, cancellation, account mismatch, navigation and recovery. Keep old sessions subject to validation. Check static artifacts, browser requests, logs and analytics with synthetic credentials.
4. If Public registration or a browser exchange is unavailable, review a backend-for-frontend separately. Keep the exported page routes and add same-origin login, callback and session endpoints. Keep credentials server-side and use a secure, HttpOnly session cookie with CSRF protection. Review hosting, session expiry, revocation and operations before deployment.

The analytics decision in [#213](https://github.com/NPJigaK/twitch-follower-checker/issues/213), logout and deletion choices in [#61](https://github.com/NPJigaK/twitch-follower-checker/issues/61), and hosting headers in [#223](https://github.com/NPJigaK/twitch-follower-checker/issues/223) remain unchanged. See the [contract and test record](p1-contract-review.md).
