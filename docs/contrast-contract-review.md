# Follower controls accessibility review

December 13, 2026 · [Issue #324](https://github.com/NPJigaK/twitch-follower-checker/issues/324)

The sign-in button, follower tabs and follower search labels target a minimum text contrast of 4.5:1 in the normal, hover and keyboard focus states. The selected tab uses a heavier label and a two-pixel underline. Focus has a separate two-pixel outline. The dark header's documentation search shortcut uses lighter text so the full-page contrast check can include the header. [WCAG 2.2 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) · [Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)

| Control | Light theme | Dark theme |
| --- | --- | --- |
| Twitch sign-in | 6.53:1 at rest, 8.29:1 on hover or focus | 6.53:1 at rest, 8.29:1 on hover or focus |
| Inactive follower tab | 7.56:1 at rest or with focus, 6.40:1 on hover | 12.81:1 at rest or with focus, 10.09:1 on hover |
| Selected follower tab | 8.72:1 at rest or with focus, 7.39:1 on hover | 10.68:1 at rest or with focus, 8.41:1 on hover |
| Follower search label | 7.56:1 at rest, on hover and with focus | 12.81:1 at rest, on hover and with focus |

Ratios use the foreground and background colors declared for each state. The browser tests also calculate contrast from computed styles to catch cascade changes.

Forced colors use the browser's system colors for the sign-in boundary, tab selection, focus outlines and grid boundaries. Reduced motion switches the tab underline and panel visibility immediately, stops grid and search field transitions, and suppresses animation in the header. Inactive panels stay mounted so search filters and grid state survive tab changes. [CSS Media Queries Level 5](https://www.w3.org/TR/mediaqueries-5/#prefers-reduced-motion) · [CSS Color Adjustment Level 1](https://www.w3.org/TR/css-color-adjust-1/#forced-colors-mode)

## Verification

Run `yarn build` and `yarn test:e2e contrast.pw.ts`. The test scans the full document with axe's `color-contrast` rule at signed-out root and with each follower tab active in light and dark mode. It checks computed text contrast and keyboard focus separately. Fixtures exercise retained, newly followed and unfollowed rows without Twitch credentials. The remaining cases check selection and row boundaries under forced colors and verify that switching the motion preference while signed in preserves search state.

All 18 cases passed on Playwright desktop Chromium, Firefox and WebKit. Screenshots from Chromium were reviewed for both themes at sign-in and on each follower tab, for the system-palette outlines and boundaries under forced colors, and for narrow-screen tab focus. The automated and visual checks used browser emulation for media preferences. Native operating-system palettes and assistive technologies remain unverified.
