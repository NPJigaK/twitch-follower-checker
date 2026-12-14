# Twitch Follower Checker

**See who’s new on your Twitch channel, even when the follower count stays the same.** This free browser tool compares your current follower list with one you saved earlier.

**[Open the app](https://twitch-follower-checker.devkey.jp/)** · [How to use it](https://twitch-follower-checker.devkey.jp/en/how_to_use/) · **[Help maintain this project](https://github.com/NPJigaK/twitch-follower-checker/issues/388)** · [Find a first task](https://github.com/NPJigaK/twitch-follower-checker/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22)

[![Latest release](https://img.shields.io/github/v/release/NPJigaK/twitch-follower-checker?display_name=tag&sort=semver&label=latest%20release)](https://github.com/NPJigaK/twitch-follower-checker/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/NPJigaK/twitch-follower-checker/nextjs.yml?branch=main&event=push&label=CI)](https://github.com/NPJigaK/twitch-follower-checker/actions/workflows/nextjs.yml)
[![License: PolyForm Perimeter 1.0.1](https://img.shields.io/badge/license-PolyForm%20Perimeter%201.0.1-blue)](LICENSE)

**Guides** · [English](https://twitch-follower-checker.devkey.jp/en/) · [日本語](https://twitch-follower-checker.devkey.jp/ja/) · [Deutsch](https://twitch-follower-checker.devkey.jp/de/) · [Español](https://twitch-follower-checker.devkey.jp/es/) · [Français](https://twitch-follower-checker.devkey.jp/fr/) · [한국어](https://twitch-follower-checker.devkey.jp/ko/) · [Português](https://twitch-follower-checker.devkey.jp/pt/) · [Русский](https://twitch-follower-checker.devkey.jp/ru/)

## How it works

1. **First visit.** Choose **Authenticate with Twitch** using the account for your channel. The first successful check saves a starting list in this browser. Both change lists start empty.
2. **Next visit.** Return in the same browser profile. **New followed List** shows people who are only in the current list. **Unfollowed List** shows people who were only in the saved list. Search each list by name or ID.
3. **Choose when to save.** **Refresh Lists** fetches the latest list and keeps your starting point. On either change tab, use **Check Done** only when you want to save the current list for your next comparison.

**Six followers yesterday, six today.** In this example, PixelHarbor and MoonlitMaple are new, while two other names have left the list. The screenshots and demo use fictional data.

![Desktop view showing six current followers, the three list tabs, search and the last check date](docs/images/follower-list.png)

<details>
<summary>Watch the 9-second demo of the change lists and search</summary>

![Switching to two new followers, searching for PixelHarbor, then viewing the two names missing from the current list](docs/images/compare-followers.gif)

</details>

<details>
<summary>See the new followers on a phone-sized screen</summary>

<img src="docs/images/new-followers-mobile.png" width="340" alt="New followed List in dark mode with PixelHarbor and MoonlitMaple, follow dates and a Details button for each row">

</details>

The comparison can’t recover changes from before your first check or tell you exactly when someone left. If someone leaves and returns between checks, they can appear in both saved and current lists, so you may see no change. Switching browsers or clearing site data can leave you without the saved list.

## Help maintain Twitch Follower Checker

[Join the maintainer discussion](https://github.com/NPJigaK/twitch-follower-checker/issues/388) in any language. Try one task or tell us which part you’d like to look after over time. You can get started without writing code.

| I’d like to… | A first step |
| --- | --- |
| Help other streamers | Read a guide on your phone and [tell us where you got stuck](https://github.com/NPJigaK/twitch-follower-checker/issues/388). |
| Translate or edit a guide | [Pick a documentation task](https://github.com/NPJigaK/twitch-follower-checker/issues?q=is%3Aissue%20is%3Aopen%20label%3Adocumentation%20label%3A%22good%20first%20issue%22) in a language you know. |
| Test on my device | [Try a device or accessibility check](https://github.com/NPJigaK/twitch-follower-checker/issues/305) and describe what you observed. |
| Improve the design | [Suggest how to illustrate the first two visits](https://github.com/NPJigaK/twitch-follower-checker/issues/355). A written idea is welcome. |
| Write code | [Start with a small test](https://github.com/NPJigaK/twitch-follower-checker/issues?q=is%3Aissue%20is%3Aopen%20label%3Atesting%20label%3A%22good%20first%20issue%22) using invented data. |

[Introduce yourself](https://github.com/NPJigaK/twitch-follower-checker/discussions/387) · [Ask a question](https://github.com/NPJigaK/twitch-follower-checker/discussions/categories/q-a) · [Suggest an idea](https://github.com/NPJigaK/twitch-follower-checker/discussions/categories/ideas) · [Report a bug](https://github.com/NPJigaK/twitch-follower-checker/issues/new) · [Product roadmap](https://github.com/NPJigaK/twitch-follower-checker/issues/209) · [Release priorities](https://github.com/NPJigaK/twitch-follower-checker/issues/225)

Keep account details, follower data, tokens and sign-in URLs out of public posts. [Report security issues privately](https://github.com/NPJigaK/twitch-follower-checker/security/advisories/new).

## Run locally

The app uses TypeScript, React, Next.js and AG Grid. It reads follower lists through the Twitch API. The guides use Nextra and MDX.

Fork and clone this repository. From the project directory, use [Node.js 24](.node-version) and [Yarn 4.18.0](package.json) via Corepack.

```sh
corepack yarn install --immutable
corepack yarn dev
```

Open [the local guide](http://localhost:3000/en/) to preview documentation changes. The configured Twitch sign-in redirects to the hosted app. You can edit guides and run comparison tests without a Twitch account. In a second terminal, run the two test files below.

```sh
node --test tests/follower-snapshot.test.mjs tests/follower-refresh-workflow.test.mjs
```

For the wider checks, see [Contributing](CONTRIBUTING.md) and [Browser support and testing](BROWSER_SUPPORT.md). Draft pull requests are welcome.

## Contributors and project history

[NPJigaK](https://github.com/NPJigaK) maintains the project. Thanks to [the contributors](https://github.com/NPJigaK/twitch-follower-checker/graphs/contributors) and the streamers who report problems and check fixes.

In November 2025, the [project retrospective (Japanese)](https://blog.devkey.jp/posts/twitch-follower-checker-lessons-learned/) reported over **100,000 cumulative active users** in Google Analytics 4. The same person may be counted more than once.

## License and contributions

Twitch Follower Checker is source-available under the [PolyForm Perimeter License 1.0.1](LICENSE). Use of this software to provide a competing product or service is not permitted. See [third-party notices](THIRD_PARTY_NOTICES.md) for component licenses.

General feedback is welcome without signing a CLA. Pull requests submitting code, documentation, tests or other material require acceptance of the [Contributor License Agreement](CONTRIBUTOR_LICENSE_AGREEMENT.md). Please read the [contribution guide](CONTRIBUTING.md) before submitting.
