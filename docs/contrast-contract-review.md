# Follower controls accessibility review

December 13, 2026 · [Issue #324](https://github.com/NPJigaK/twitch-follower-checker/issues/324)

The sign-in button, follower tabs and follower search labels target a minimum text contrast of 4.5:1 in the normal, hover and keyboard focus states. The selected tab uses a heavier label and a two-pixel underline. A separate two-pixel focus indicator surrounds each control and clears the floating search label. The dark header's documentation search shortcut uses lighter text so the full-page contrast check can include the header. [WCAG 2.2 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) · [Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)

| Control | Light theme | Dark theme |
| --- | --- | --- |
| Twitch sign-in | 6.53:1 at rest, 8.29:1 on hover or focus | 6.53:1 at rest, 8.29:1 on hover or focus |
| Inactive follower tab | 7.56:1 at rest or with focus, 6.40:1 on hover | 12.81:1 at rest or with focus, 10.09:1 on hover |
| Selected follower tab | 8.72:1 at rest or with focus, 7.39:1 on hover | 10.68:1 at rest or with focus, 8.41:1 on hover |
| Follower search label | 7.56:1 at rest, on hover and with focus | 12.81:1 at rest, on hover and with focus |

Ratios use the foreground and background colors declared for each state. The browser tests also calculate contrast from computed styles to catch cascade changes.

Forced colors use the browser's system colors for the sign-in boundary, tab selection, focus outlines and grid boundaries. Reduced motion switches the tab underline and panel visibility immediately, stops grid and search field transitions, and suppresses animation in the header. Inactive panels stay mounted so search filters and grid state survive tab changes. [CSS Media Queries Level 5](https://www.w3.org/TR/mediaqueries-5/#prefers-reduced-motion) · [CSS Color Adjustment Level 1](https://www.w3.org/TR/css-color-adjust-1/#forced-colors-mode)

## External contract review

Full review for #324, 2026-12-12 UTC. These changes affect the sign-in and signed-in browser journeys. The rules below describe local design decisions and the browser behavior they rely on. The bundled components and their rendered markup are pinned implementation details.

| Primary source and behavior | What can vary | Local choice and code | Regression evidence in `tests/e2e/contrast.pw.ts` |
| --- | --- | --- | --- |
| [WCAG 2.2, SC 1.4.3](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#contrast-minimum), [1.4.1](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#use-of-color) and [2.4.7](https://www.w3.org/TR/2024/REC-WCAG22-20241212/#focus-visible) cover normal text, non-color cues and visible keyboard focus. | Font metrics, available width, dark theme and wrapping affect the presentation. The target here includes inactive but operable tabs. | `AuthenticateWithTwitch.tsx`, `AppContainer.tsx` and `pages/accessibility.css` supply a darker button, theme-specific text, a selected underline and distinct focus frames. Tabs stretch across the row height. `theme.config.tsx` sets the dark documentation shortcut color. | Public sign-in and each active follower tab in both themes, rest, hover, keyboard focus, axe contrast scan and narrow tab hit tests at 320 and 340px. |
| [Selectors Level 4, focus-visible](https://www.w3.org/TR/2026/WD-selectors-4-20260122/#the-focus-visible-pseudo) and [focus-within](https://www.w3.org/TR/2026/WD-selectors-4-20260122/#the-focus-within-pseudo) support a UA focus indication and a focused descendant. | Focus heuristics vary. The label opening and the wrapper inside Material Tailwind 2.1.10 are specific to its outlined input. | `AppContainer.tsx` marks the input wrapper and label. `pages/accessibility.css` frames the focused wrapper around the raised label. Recheck the selectors on library upgrades. | Focus the search from the keyboard, measure the raised text against the top border, check separation from the grid and confirm that the frame cannot intercept pointer input. |
| [CSS Color Adjustment 1, forced colors mode](https://www.w3.org/TR/2025/CR-css-color-adjust-1-20251216/#forced-colors-mode) allows user-agent adjustment of text, border and outline colors. | The system palette and supported media features vary. AG Grid 31.3.4 theme variables are implementation-specific. | `pages/accessibility.css` uses system colors and real borders for selection, focus and row boundaries. Retain automatic browser adjustment. | Forced colors case with synthetic grid rows and keyboard focus. A browser without that emulation cannot demonstrate its native palette. |
| [Media Queries 5, prefers-reduced-motion](https://www.w3.org/TR/2026/WD-mediaqueries-5-20260219/#prefers-reduced-motion) exposes a user preference for reduced motion. | The preference can change during a visit. The effects and their duration are local choices. Component-library animation styles may be inline. | `pages/accessibility.css` switches active panels without motion, keeps inactive panels mounted and suppresses transitions in search and grids. `theme.config.tsx` suppresses header effects. | Toggle the preference while signed in and check selected content, retained search, grid transitions and header effects. |

**Rejection-condition challenge — None.** These styles and component attributes accept the same OAuth responses, follower rows, account states and stored baselines. They do not parse, discard or invalidate any external values. The motion preference changes presentation only. A passing contrast test alone does not certify WCAG conformance.

## Verification

Run `yarn build` and `yarn test:e2e contrast.pw.ts`. The test scans the full document with axe's `color-contrast` rule at signed-out root and with each follower tab active in light and dark mode. It checks computed text contrast and keyboard focus separately. Fixtures exercise retained, newly followed and unfollowed rows without Twitch credentials. The remaining cases check selection and row boundaries under forced colors and verify that switching the motion preference while signed in preserves search state.

All 18 cases passed on Playwright desktop Chromium, Firefox and WebKit. Screenshots from Chromium were reviewed for both themes at sign-in and on each follower tab, for the system-palette outlines and boundaries under forced colors, and for narrow-screen tab focus. The automated and visual checks used browser emulation for media preferences. Native operating-system palettes and assistive technologies remain unverified.
