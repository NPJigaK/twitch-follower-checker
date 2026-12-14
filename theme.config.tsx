import type { ComponentProps } from "react";
import { GitHubIcon } from "nextra/icons";
import type { DocsThemeConfig } from "nextra-theme-docs";
import { Navbar, useConfig } from "nextra-theme-docs";
import CommunityFooter from "@/components/CommunityFooter";
import MobileNavigationToggle from "@/components/MobileNavigationToggle";
import { useRouter } from "next/router";
import { repositoryUrl, supportedLocales } from "@/lib/constants";
import { socialCardAlt } from "@/lib/socialCards";

const siteOrigin = "https://twitch-follower-checker.devkey.jp";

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

    // Only use the static page route. OAuth callbacks and search state live in asPath.
    const { pathname } = useRouter();
    const route = pathname.replace(/\/$/, "");
    const [, language, section, ...rest] = route.split("/");
    const localized =
      Object.hasOwn(supportedLocales, language) &&
      rest.length === 0 &&
      (!section || section === "how_to_use" || section === "contribute");
    const metaTitle = title || "Twitch Follower Checker";
    if (pathname !== "/" && !localized) {
      return (
        <>
          <title>{metaTitle}</title>
          <meta name="robots" content="noindex, follow" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <link rel="icon" href="/favicon.ico" />
        </>
      );
    }

    const locale = localized ? (language as keyof typeof supportedLocales) : "en";
    const canonical = siteOrigin + route + "/";
    const alternateUrl = (lang: string) =>
      siteOrigin + "/" + lang + "/" + (section ? section + "/" : "");
    const socialCard = `${siteOrigin}/social/${locale}.png`;
    const imageAlt = socialCardAlt[locale];
    const description = frontMatter.description;

    return (
      <>
        <meta name="msapplication-TileColor" content="#fff" />
        <meta name="theme-color" content="#fff" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{metaTitle}</title>
        <meta name="apple-mobile-web-app-title" content={metaTitle} />
        <meta name="robots" content="index, follow" />
        <meta name="description" content={description} />
        <link rel="canonical" href={canonical} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={canonical} />
        <meta property="og:type" content="website" />
        <meta property="og:locale" content={supportedLocales[locale].replace("-", "_")} />
        <meta property="og:image" content={socialCard} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:alt" content={imageAlt} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:creator" content="@KagiJPN" />
        <meta name="twitter:title" content={metaTitle} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={socialCard} />
        <meta name="twitter:image:alt" content={imageAlt} />
        <meta name="twitter:url" content={canonical} />
        {localized && [...Object.keys(supportedLocales), "x-default"].map((lang) => (
          <link
            key={lang}
            rel="alternate"
            hrefLang={lang}
            href={alternateUrl(lang === "x-default" ? "en" : lang)}
          />
        ))}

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
