import Link from "next/link";
import { useRouter } from "next/router";
import { GitHubIcon } from "nextra/icons";
import { repositoryUrl, type supportedLocales } from "@/lib/constants";
import { version } from "@/package.json";
import styles from "./CommunityFooter.module.css";

const messages = {
  en: {
    join: "Become a contributor",
    guide: "Contribution guide",
    bug: "Report a bug",
    idea: "Share an idea",
    discussions: "Discussions",
    releases: "Releases",
  },
  de: {
    join: "Mach mit im Projekt",
    guide: "Leitfaden für Mitwirkende",
    bug: "Fehler melden",
    idea: "Idee vorschlagen",
    discussions: "Diskussionen",
    releases: "Versionen",
  },
  es: {
    join: "Únete al proyecto",
    guide: "Guía de contribución",
    bug: "Informar de un error",
    idea: "Compartir una idea",
    discussions: "Debates",
    releases: "Versiones",
  },
  fr: {
    join: "Rejoindre le projet",
    guide: "Guide de contribution",
    bug: "Signaler un bug",
    idea: "Proposer une idée",
    discussions: "Discussions",
    releases: "Versions",
  },
  ja: {
    join: "プロジェクトの参加者を募集中",
    guide: "参加ガイド",
    bug: "バグを報告",
    idea: "アイデアを提案",
    discussions: "ディスカッション",
    releases: "リリース",
  },
  ko: {
    join: "프로젝트에 참여하기",
    guide: "기여 가이드",
    bug: "버그 신고",
    idea: "아이디어 제안",
    discussions: "토론",
    releases: "릴리스",
  },
  pt: {
    join: "Participe do projeto",
    guide: "Guia de contribuição",
    bug: "Relatar um erro",
    idea: "Sugerir uma ideia",
    discussions: "Discussões",
    releases: "Versões",
  },
  ru: {
    join: "Присоединиться к проекту",
    guide: "Руководство для участников",
    bug: "Сообщить об ошибке",
    idea: "Предложить идею",
    discussions: "Обсуждения",
    releases: "Релизы",
  },
} satisfies Record<keyof typeof supportedLocales, Record<string, string>>;

const external = { target: "_blank", rel: "noopener noreferrer" };

export default function CommunityFooter() {
  const { pathname } = useRouter();
  const segment = pathname.split("/")[1];
  const locale = Object.hasOwn(messages, segment)
    ? (segment as keyof typeof messages)
    : "en";
  const text = messages[locale];

  return (
    <div className={styles.community}>
      <div className={styles.row}>
        <div className={styles.invitation}>
          <a className={styles.join} href={`${repositoryUrl}/issues/388`} {...external}>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            >
              <path d="M12 21 3.6 12.5A5.8 5.8 0 0 1 12 4.6a5.8 5.8 0 0 1 8.4 7.9Z" />
            </svg>
            {text.join}
            <span aria-hidden="true">↗</span>
          </a>
          <Link href={`/${locale}/contribute/`}>{text.guide}</Link>
        </div>
        <ul className={styles.links}>
          <li>
            <a href={repositoryUrl} {...external}>
              <GitHubIcon width="16" height="16" aria-hidden="true" />
              GitHub
            </a>
          </li>
          <li><a href={`${repositoryUrl}/issues/new`} {...external}>{text.bug}</a></li>
          <li>
            <a href={`${repositoryUrl}/discussions/categories/ideas`} {...external}>
              {text.idea}
            </a>
          </li>
          <li><a href={`${repositoryUrl}/discussions`} {...external}>{text.discussions}</a></li>
        </ul>
      </div>
      <div className={`${styles.row} ${styles.credits}`}>
        <div lang="en">
          <a href="https://blog.devkey.jp/" {...external}>Powered by devkey</a>
          <span>© {new Date().getFullYear()} The devkey Project.</span>
        </div>
        <a href={`${repositoryUrl}/releases`} {...external}>
          {text.releases}
          <span className={styles.version}>v{version}</span>
        </a>
      </div>
    </div>
  );
}
