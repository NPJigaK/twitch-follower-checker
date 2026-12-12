# Mobile navigation and pagination contract review

Full review · 2026-12-12 UTC · [#320](https://github.com/NPJigaK/twitch-follower-checker/issues/320) and [#321](https://github.com/NPJigaK/twitch-follower-checker/issues/321)

## Contract ledger

The sources below were reviewed on the date above. The versioned theme and grid internals are implementation observations. Recheck these assumptions when changing Nextra, Headless UI, AG Grid or the responsive breakpoints.

| Area and primary source | Provider contract and variability | Application decision and code | Evidence |
| --- | --- | --- | --- |
| Mobile header · [WAI disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/), [navigation example, Keyboard Support](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/), [Nextra theme 3.3.1 distribution](https://unpkg.com/nextra-theme-docs@3.3.1/dist/index.js) | The example describes expanded state, Escape and focus return. Native Tab behavior can skip links. The Nextra body scroll-lock class, hamburger and sidebar selectors are version-specific. | `theme.config.tsx` hides the closed panel and omits the empty GitHub shortcut. `MobileNavigationToggle` handles keyboard opening, nested search, focus leaving the menu and the 768px breakpoint. | `navigation-mobile.pw.ts` covers signed-in and anonymous traversal, reverse order, shortcuts and rotation. `nextra-contract.pw.ts` and `dependency-regression.pw.ts` cover locale navigation, result order and nested Escape. |
| Follower paging · [AG Grid React 31.3.4, Row Pagination](https://www.ag-grid.com/archive/31.3.4/react-data-grid/row-pagination/), [CSS Containment 3, container queries](https://www.w3.org/TR/css-contain-3/#container-queries) | AG Grid supports a custom page size list. The internal elements and one-row theme measurements may change across versions. | `AppContainer` supplies 15, 20, 50 and 100. `globals.css` stacks the three groups at a grid width of 540 CSS pixels or less. Both values are local layout choices. | `pagination.pw.ts` checks individual text and control bounds, light and dark, 0/1/15/16 rows, 320/390/412px, a long label substitution, size changes, tab return, keyboard and touch. |

If a search list or theme picker is still open when the viewport crosses the desktop breakpoint, its focus handling can temporarily make the header unavailable. The toggle waits for the menu to close and the home link to be available before restoring focus. The rotation checks exercise a populated search and an open theme picker as well as the ordinary menu.

## Rejection challenges

None. These changes control local presentation, keyboard handling and the set of page sizes offered by the grid. They do not add response filters, discard stored state or change which follower rows are accepted. The diagnostics version follows the package version without changing the event fields or destination.

## Evidence and limits

Run `yarn verify:dependencies`, `yarn lint`, `yarn typecheck`, `yarn test`, `yarn build`, `yarn verify:artifact` and `yarn test:e2e`. The Playwright inventory includes 134 cases across four files, with 38 per desktop engine and five per touch project. See the pull request and its checks for results on the release commit.

Browser tests use synthetic inputs. Chromium, Firefox and WebKit keyboard behavior and four emulated touch projects are covered. Native devices and assistive technology remain unverified.
