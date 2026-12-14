import type { ComponentProps } from "react";
import { GitHubIcon } from "nextra/icons";
import type { DocsThemeConfig } from "nextra-theme-docs";
import { Navbar, useConfig } from "nextra-theme-docs";
import CommunityFooter from "@/components/CommunityFooter";
import MobileNavigationToggle from "@/components/MobileNavigationToggle";
import { repositoryUrl } from "@/lib/constants";

const localizedDocsRoutes = new Set([
  "/de",
  "/es",
  "/fr",
  "/ja",
  "/ko",
  "/pt",
  "/ru",
]);

const ApplicationNavbar = ({ items }: ComponentProps<typeof Navbar>) => (
  <>
    <Navbar
      items={items.filter(
        // Keep the GitHub text link in the mobile menu. The bar has an icon.
        (item) =>
          item.name !== "github" &&
          !("route" in item && localizedDocsRoutes.has(item.route)),
      )}
    />
    <style jsx global>{`
      .nextra-hamburger:not(.application-menu-toggle) {
        display: none;
      }
      .dark .nextra-nav-container kbd {
        color: #d1d5db;
      }
      .application-github {
        display: grid;
        place-items: center;
        width: 2.5rem;
        height: 2.5rem;
        border-radius: 0.5rem;
      }
      .application-github:hover {
        background-color: rgb(128 128 128 / 12%);
      }
      @media (prefers-reduced-motion: reduce) {
        .nextra-nav-container *,
        .nextra-nav-container *::before,
        .nextra-nav-container *::after {
          animation: none;
          transition: none;
        }
      }
      @media not all and (min-width: 768px) {
        /* Nextra's menu state sets the body scroll lock when the sidebar opens. */
        body:not([class~="max-md:_overflow-hidden"]) .nextra-sidebar-container {
          display: none;
        }
      }
    `}</style>
  </>
);

const logo = (
  <>
    <span className="_sr-only">Twitch Follower Checker home</span>
    <svg
      aria-hidden="true"
      height="20"
      viewBox="0 0 361 70"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
    >
      <image href="/nav-icon.svg" />
      <style jsx>{`
        svg {
          mask-image: linear-gradient(
            60deg,
            black 25%,
            rgba(0, 0, 0, 0.2) 50%,
            black 75%
          );
          mask-size: 400%;
          mask-position: 0%;
        }
        @media (prefers-reduced-motion: no-preference) {
          svg:hover {
            mask-position: 100%;
            transition: mask-position 1s ease, -webkit-mask-position 1s ease;
          }
        }
      `}</style>
    </svg>
  </>
);

const config: DocsThemeConfig = {
  // Nextra 3 stable changed its light background default to rgb(250 250 250).
  // Preserve the existing application surface while migrating the docs theme.
  backgroundColor: {
    dark: "17,17,17",
    light: "255,255,255",
  },
  docsRepositoryBase: `${repositoryUrl}/tree/main`,
  logo,
  project: {
    link: repositoryUrl,
    icon: (
      <span className="application-github">
        <GitHubIcon aria-hidden="true" />
        <span className="_sr-only">GitHub</span>
      </span>
    ),
  },
  navbar: {
    component: ApplicationNavbar,
    extraContent: MobileNavigationToggle,
  },
  head: function useHead() {
    const { title, frontMatter } = useConfig();

    // const { route } = useRouter();
    // const metaTitle = (
    //   route === "/" || !title
    //     ? `${title}`
    //     : `${title} - Twitch Follower Checker`
    // ) as string;

    const socialCard = "https://twitch-follower-checker.devkey.jp/og-image.jpg";
    const metaTitle =
      title || "Twitch Follower Checker - Follows & Unfollows Tracking Free";
    const description =
      frontMatter.description ||
      "The Twitch Follower Checker is a web application that easily allows you to track new followers and unfollows on your Twitch channel.";

    return (
      <>
        <meta name="msapplication-TileColor" content="#fff" />
        <meta name="theme-color" content="#fff" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta
          name="keywords"
          content="Twitch, Follower Checker, unfollows, unfollows Checker, Twitch Follower Tracker, Unfollow Tracker, Twitch Analytics, アンフォロー, フォロー解除"
        />

        <title>{metaTitle}</title>
        <meta name="description" content={description} />

        <meta name="apple-mobile-web-app-title" content={metaTitle} />

        <meta name="robots" content="index, follow" />
        <meta name="googlebot" content="index, follow" />

        <meta name="og:title" content={metaTitle} />
        <meta name="og:description" content={description} />
        <meta
          name="og:url"
          content="https://twitch-follower-checker.devkey.jp/"
        />
        <meta name="og:image" content={socialCard} />
        <meta name="og:type" content="website" />

        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:creator" content="@KagiJPN" />
        <meta name="twitter:image" content={socialCard} />
        <meta
          name="twitter:site:domain"
          content="twitch-follower-checker.devkey.jp"
        />
        <meta
          name="twitter:url"
          content="https://twitch-follower-checker.devkey.jp/"
        />

        <link rel="icon" href="/favicon.ico" type="image/vnd.microsoft.icon" />
        <link
          rel="icon"
          href="/favicon.ico"
          type="image/vnd.microsoft.icon"
          media="(prefers-color-scheme: dark)"
        />

        <meta name="msvalidate.01" content="7B9D9DB35830909D0ABC0C6F18DD3B49" />
      </>
    );
  },
  editLink: {
    content: "Edit this page on GitHub →",
  },
  feedback: {
    content: "Question? Give us feedback →",
    labels: "feedback",
  },
  sidebar: {
    defaultMenuCollapseLevel: 4,
    toggleButton: true,
  },
  footer: {
    content: CommunityFooter,
  },
  toc: {
    backToTop: true,
  },
};

export default config;
