// Run manually with node scripts/generate-social-cards.mjs after changing the copy.
// Commit the PNGs along with the corresponding alt text in lib/socialCards.ts.
// The reference artwork uses Windows fonts (Segoe UI, Noto Sans JP, Malgun Gothic).
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const labels = {
  en: ["Example", "Yesterday", "Today", "New follows", "Unfollows"],
  ja: ["比較例", "昨日", "今日", "新規フォロー", "フォロー解除"],
  de: ["Beispiel", "Gestern", "Heute", "Neue Follows", "Unfollows"],
  es: ["Ejemplo", "Ayer", "Hoy", "Nuevos seguidores", "Bajas"],
  fr: ["Exemple", "Hier", "Aujourd’hui", "Nouveaux followers", "Départs"],
  pt: ["Exemplo", "Ontem", "Hoje", "Novos seguidores", "Deixaram de seguir"],
  ko: ["비교 예시", "어제", "오늘", "신규 팔로우", "언팔로우"],
  ru: ["Пример", "Вчера", "Сегодня", "Подписались", "Отписались"],
};

function card(locale, [example, yesterday, today, gained, lost]) {
  const total = (1024).toLocaleString(locale);
  return `<!doctype html>
  <html lang="${locale}">
  <style>
    body { margin: 0; color: white; background: #160f32; font: 700 44px/1 "Segoe UI", "Noto Sans JP", "Malgun Gothic", sans-serif; }
    svg { position: absolute; z-index: -1; }
    header { display: flex; align-items: center; justify-content: space-between; padding: 0 68px 0 158px; height: 156px; font-size: 57px; letter-spacing: -1.8px; }
    small { font-size: 38px; color: #ece3ff; letter-spacing: 0; }
    main, footer { display: grid; grid-template-columns: 1fr 1fr; padding: 0 40px; text-align: center; }
    main { padding-top: 42px; color: #d4c0ff; letter-spacing: .3px; }
    strong { display: block; color: white; font: 900 148px/1.17 "Segoe UI", sans-serif; letter-spacing: -6px; }
    footer { position: absolute; inset: 446px 0 50px; font-size: 40px; letter-spacing: -.8px; }
    footer div { display: flex; align-items: center; justify-content: center; gap: 22px; white-space: nowrap; }
    b { font-size: 81px; line-height: 1; letter-spacing: -4px; color: #63f5c3; }
    div + div b { color: #ff93ad; }
  </style>
  <svg width="1200" height="630" viewBox="0 0 1200 630">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#392072"/><stop offset="1" stop-color="#170d36"/>
      </linearGradient>
      <linearGradient id="banner" x2="0" y2="1">
        <stop stop-color="#6734dc"/><stop offset="1" stop-color="#5126bb"/>
      </linearGradient>
      <path id="spark" d="M0 -15v10h5v5h10v5h-10v5h-5v10h-5v-10h-5v-5h-10v-5h10v-5h5v-10z"/>
    </defs>
    <rect fill="url(#sky)" width="1200" height="630"/>
    <path fill="#a283ff" opacity=".12" d="M0 356h30v-48h25v-47h24v-50h30v-28h27v-50H0ZM1200 261h-27v32h-26v60h-25v40h-25v55h-24v182h127Z"/>
    <path fill="url(#banner)" d="M0 0h1200v150H0z"/>
    <path fill="#a07cff" d="M0 147h1200v4H0z"/>
    <g transform="translate(61 42) scale(6)" fill="#ff79b3">
      <use href="#heart" fill="#431d97" y="1"/>
      <path id="heart" d="M0 2h1V1h1V0h3v1h1v1h1V1h1V0h3v1h1v1h1v4h-1v1h-1v1h-1v1H9v1H8v1H7v1H6v-1H5v-1H4V9H3V8H2V7H1V6H0Z"/>
      <path fill="#ff4694" d="M12 2h1v4h-1v1h-1v1h-1v1H9v1H8v1H7v1H6v-1H5v-1h1V9h2V8h1V7h1V6h1V5h1z"/>
      <path fill="#fff" d="M2 2h2v1H2v2H1V3h1z"/>
    </g>
    <path fill="#b495ff" d="M544 326h86v-10h-10v-10h-10v-10h-10v-10h20v10h10v10h10v10h10v10h10v20h-10v10h-10v10h-10v10h-10v10h-20v-10h10v-10h10v-10h10v-10h-86z"/>
    <g fill="#bc9cff">
      <use href="#spark" x="82" y="368"/><use href="#spark" x="1091" y="228"/>
      <path d="M1114 257h9v9h-9zM111 342h9v9h-9zM556 208h10v10h-10zM634 241h6v6h-6z"/>
    </g>
    <path fill="#160e2f" stroke="#7050b6" stroke-width="3" d="M58 446h1084v9h10v9h9v98h-9v9h-10v9H58v-9H48v-9h-9v-98h9v-9h10z"/>
    <path stroke="#574088" stroke-width="3" d="M600 474v78"/>
  </svg>
  <header>Twitch Follower Checker<small>${example}</small></header>
  <main>
    <div>${yesterday}<strong>${total}</strong></div>
    <div>${today}<strong>${total}</strong></div>
  </main>
  <footer>
    <div><b>+3</b>${gained}</div>
    <div><b>−3</b>${lost}</div>
  </footer>
  </html>`;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [locale, copy] of Object.entries(labels)) {
    await page.setContent(card(locale, copy));
    await page.screenshot({
      path: fileURLToPath(new URL(`../public/social/${locale}.png`, import.meta.url)),
    });
  }
} finally {
  await browser.close();
}
