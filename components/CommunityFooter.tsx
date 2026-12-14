import Link from "next/link";
import { useRouter } from "next/router";
import { GitHubIcon } from "nextra/icons";
import { repositoryUrl, type supportedLocales } from "@/lib/constants";
import { version } from "@/package.json";
import styles from "./CommunityFooter.module.css";

const messages = {
  en: {
    join: "Help improve this tool",
    guide: "How to help",
    bug: "Report a problem",
    idea: "Suggest an improvement",
    discussions: "Questions and feedback",
    releases: "Releases",
  },
  de: {
    join: "Dieses Tool verbessern",
    guide: "So kannst du helfen",
    bug: "Problem melden",
    idea: "Verbesserung vorschlagen",
    discussions: "Fragen und Feedback",
    releases: "Versionen",
  },
  es: {
    join: "Ayuda a mejorar la herramienta",
    guide: "Cómo ayudar",
    bug: "Informar de un problema",
    idea: "Sugerir una mejora",
    discussions: "Preguntas y comentarios",
    releases: "Versiones",
  },
  fr: {
    join: "Améliorer cet outil",
    guide: "Comment aider",
    bug: "Signaler un problème",
    idea: "Proposer une amélioration",
    discussions: "Questions et avis",
    releases: "Versions",
  },
  ja: {
    join: "このツールをもっと良くする",
    guide: "お手伝いできること",
    bug: "不具合を報告",
    idea: "改善のアイデアを送る",
    discussions: "質問・ご意見",
    releases: "リリース",
  },
  ko: {
    join: "도구 개선에 참여하기",
    guide: "도움을 주는 방법",
    bug: "문제 신고",
    idea: "개선 제안",
    discussions: "질문과 의견",
    releases: "릴리스",
  },
  pt: {
    join: "Ajude a melhorar a ferramenta",
    guide: "Como ajudar",
    bug: "Relatar um problema",
    idea: "Sugerir uma melhoria",
    discussions: "Perguntas e sugestões",
    releases: "Versões",
  },
  ru: {
    join: "Помочь улучшить сервис",
    guide: "Как помочь",
    bug: "Сообщить о проблеме",
    idea: "Предложить улучшение",
    discussions: "Вопросы и отзывы",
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
      <ul className={styles.links}>
        <li><a href={`${repositoryUrl}/issues/new`} {...external}>{text.bug}</a></li>
        <li>
          <a href={`${repositoryUrl}/discussions/categories/ideas`} {...external}>
            {text.idea}
          </a>
        </li>
        <li><a href={`${repositoryUrl}/discussions`} {...external}>{text.discussions}</a></li>
        <li><Link href={`/${locale}/contribute/`}>{text.guide}</Link></li>
        <li><a href={`${repositoryUrl}/issues/388`} {...external}>{text.join}</a></li>
        <li>
          <a href={repositoryUrl} {...external}>
            <GitHubIcon width="16" height="16" aria-hidden="true" />
            GitHub
          </a>
        </li>
      </ul>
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
