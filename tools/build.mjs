// Builds the site: every page in src/pages becomes a full HTML file in docs/ (the folder GitHub
// Pages serves). No dependencies; run `node tools/build.mjs`.
//
// A page starts with one comment holding its settings as JSON:
//   <!-- {"title": "...", "description": "...", "nav": "software", "section": "vault-zip", "page": "faq"} -->
// `nav` marks the item of the top menu, `section` adds a program's own menu, `page` marks its item
// and `crumb` names an answer page below the program. `wide` leaves the columns to the page
// (<section class="sec"><div class="in">). The language comes from the path (`en/...` is English).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync, copyFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pagesDir = join(root, "src", "pages");
const staticDir = join(root, "src", "static");
const out = join(root, "docs");

const T = {
  ja: {
    site: "Toriinthecat",
    nav: [
      ["software", "/software/", "ソフト"],
      ["asks", "/#asks", "困ったとき"],
      ["about", "/about.html", "運営について"],
    ],
    legal: [
      ["/privacy-policy.html", "プライバシーポリシー"],
      ["/tokushoho.html", "特定商取引法に基づく表記"],
      ["/security.html", "セキュリティ"],
      ["/support.html", "応援する"],
    ],
    other: "English",
    skip: "本文へ移動",
    more: "くわしく見る",
    pages: (n) => `${n} のページ`,
    ended: "公開を終えたもの",
    coming: "準備中です。",
    started: "ダウンロードを始めました。つぎは 3 つだけ",
    tryTitle: (n) => `${n} を使ってみる`,
    steps: [
      ["落ちてきたファイルを開く", "ブラウザーの右上か、「ダウンロード」フォルダーにあります。"],
      ["警告が出たら「詳細情報」→「実行」", "署名がまだ無いために出る画面です。中身を調べた結果ではありません。"],
      ["ファイルを右クリックして圧縮", "「Vault-ZIPで圧縮」を選ぶだけ。パスワードは自動で台帳に残ります。"],
    ],
    stepAlt: "Windows の警告の画面。「詳細情報」を押します",
    store: "ストアから入れます。",
    beta: "いまはテスト版です。大切なファイルは、バックアップを取ってからお試しください。",
    devlogTitle: "開発記、書いています（note）",
    devlogText: "ソフトができるまでの過程を、note に書いています。どう設計したか、どこでつまずいたか、どうやって確かめたか、なぜそう決めたか。うまくいかなかったことも、そのまま書いています。",
    devlogButton: "note で開発記を読む",
    socialNote: "お問い合わせはメールでお願いします。SNS のメッセージには、お返事できないことがあります。",
    supportTitle: "応援してくださる方へ",
    supportText: "Vault-ZIP は、個人なら無料で使えます。気に入っていただけたら、私の活動を応援してもらえるとうれしいです。",
    supportMore: "応援のしかた →",
    supportButton: "応援する",
    contact: "お問い合わせ",
  },
  en: {
    site: "Toriinthecat",
    nav: [
      ["software", "/en/software/", "Software"],
      ["asks", "/en/#asks", "Solve a problem"],
      ["about", "/en/about.html", "About"],
    ],
    legal: [
      ["/privacy-policy.html#en", "Privacy policy"],
      ["/tokushoho.html", "Legal notice (Japanese)"],
      ["/en/security.html", "Security"],
      ["/en/support.html", "Support"],
    ],
    other: "日本語",
    skip: "Skip to content",
    more: "Learn more",
    pages: (n) => `${n} pages`,
    ended: "Discontinued",
    coming: "Coming.",
    started: "Your download has started. Three steps to go",
    tryTitle: (n) => `Try ${n}`,
    steps: [
      ["Open the downloaded file", "It is at the top right of your browser, or in the Downloads folder."],
      ["If Windows warns you: “More info”, then “Run anyway”", "It appears because there is no signature yet, not because the file was examined."],
      ["Right-click a file to zip it", "Choose the Vault-ZIP item. The password goes into the ledger by itself."],
    ],
    stepAlt: "The Windows warning (in Japanese). Click “More info”",
    store: "Install from the store.",
    beta: "This is a test version. Please keep a backup of important files.",
    devlogTitle: "A development journal on note",
    devlogText: "On note (in Japanese) we write about how the software comes together: how it was designed, where it got stuck, how it was tested and why things were decided, including what did not work.",
    devlogButton: "Read the journal on note",
    socialNote: "For inquiries, please use email. Messages on social media may go unanswered.",
    supportTitle: "If you'd like to support me",
    supportText: "Vault-ZIP is free for individuals. If you enjoy it, I would be very happy if you supported my work.",
    supportMore: "How to support →",
    supportButton: "Support",
    contact: "Contact",
  },
};

const CONTACT = "support@toriinthecat.com";

// The software list (src/software.json) drives the top page, /software/, the get buttons, the
// download list and every program's menu. The needs that lead to a page are in src/asks.json.
const LIST = JSON.parse(readFileSync(join(root, "src", "software.json"), "utf8"));
const ASKS = JSON.parse(readFileSync(join(root, "src", "asks.json"), "utf8"));
const SOFTWARE = LIST.software;
const byId = (id) => SOFTWARE.find((s) => s.id === id) ?? fail(`${id} is not in software.json`);
const inOrder = (items, order, lang) => (lang === "en" ? order.map((id) => items.find((x) => x.id === id) ?? fail(`orderEn: ${id}`)) : items);
function fail(message) {
  throw new Error(message);
}

const STATUSES = ["available", "coming", "ended"];
for (const s of SOFTWARE) {
  if (!/^[a-z0-9-]+$/.test(s.id)) fail(`software.json: bad id ${s.id}`);
  if (!STATUSES.includes(s.status)) fail(`software.json: ${s.id}: status must be one of ${STATUSES}`);
  if (s.status === "available" && !(s.get?.length && s.kind && s.free && s.category)) fail(`software.json: ${s.id}: get, kind, free and category are needed`);
  for (const f of s.release?.files ?? []) if (!/^[0-9a-f]{64}$/.test(f.sha256)) fail(`software.json: ${s.id}: ${f.key}: sha256`);
  for (const key of s.strip ?? []) if (!s.menu.some(([k]) => k === key)) fail(`software.json: ${s.id}: strip ${key} is not in the menu`);
  for (const lang of ["ja", "en"]) {
    for (const [key] of s.menu) {
      const p = join(pagesDir, ...(lang === "en" ? ["en"] : []), s.id, `${key}.html`);
      if (!existsSync(p)) fail(`software.json: ${s.id}: menu page ${relative(root, p)} is missing`);
    }
  }
}
for (const lang of ["ja", "en"]) {
  if (LIST.orderEn.length !== SOFTWARE.length) fail("software.json: orderEn must name every program");
  inOrder(SOFTWARE, LIST.orderEn, lang);
}

const prefixOf = (lang) => (lang === "en" ? "/en" : "");
const pageHref = (s, key, lang) => `${prefixOf(lang)}/${s.id}/${key === "index" ? "" : key + (key.includes(".html") ? "" : ".html")}`;
const withVersion = (s, text) => text.replaceAll("{v}", s.release?.version ?? "");
const fileUrl = (s, f) => withVersion(s, s.release.base + f.name);
const checkUrl = (u) => (/^https:\/\//.test(u) ? u : fail(`a link must start with https://: ${u}`));

function releaseDate(s, lang) {
  const [y, m, d] = s.release.date.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return lang === "en" ? `${months[m - 1]} ${d}, ${y}` : `${y}年${m}月${d}日`;
}

/** A picture with its real size, so the text below does not move while it loads. */
function pic(src, alt, { lazy = true, cls = "" } = {}) {
  return `<img${cls ? ` class="${cls}"` : ""} src="${src}" alt="${esc(alt)}"${sizeOf(src)}${lazy ? ' loading="lazy"' : ""}>`;
}

// The get buttons of a program. With `for`, only the one that fits the visitor's system shows (a
// small script in <head> names the system; nothing is sent). Without the script, Windows and
// Android show. The styles do the rest: see [data-for] in site.css.
// A program marked `beta` says so under its button; `beta: false` where the page says it at length.
function getButtons(id, lang, { beta = true } = {}) {
  const s = byId(id);
  if (!s.get?.length) return `<p class="soon">${T[lang].coming}</p>`;
  return `<div class="get">\n${s.get
    .map((g) => {
      const only = g.for ? ` data-for="${g.for}"` : "";
      if (g.soon) return `<div${only}><p class="soon">${g.soon[lang]}</p><a class="btn sub" href="${pageHref(s, g.page, lang)}">${g.label[lang]}</a></div>`;
      const f = g.file ? s.release.files.find((x) => x.key === g.file) ?? fail(`${id}: get file ${g.file}`) : null;
      const href = checkUrl(f ? fileUrl(s, f) : g.url);
      return `<a class="btn"${only} href="${href}"${g.for === "windows" ? " data-started" : ""} rel="noopener">${g.label[lang]}<small>${g.sub[lang].replace("{mb}", f?.mb ?? "")}</small></a>`;
    })
    .join("\n")}\n</div>${s.beta && beta ? `\n<p class="beta">${T[lang].beta}</p>` : ""}`;
}

function alsoLinks(s, lang, more) {
  const links = [...(s.also ?? []).map(([page, ja, en]) => [pageHref(s, page, lang), lang === "en" ? en : ja]), ...(more ? [[pageHref(s, "index", lang), T[lang].more]] : [])];
  return links.length ? `<p class="also">${links.map(([href, label]) => `<a href="${href}">${label}</a>`).join(" ")}</p>` : "";
}

const steps = (lang) =>
  `<ol class="steps">${T[lang].steps.map(([h, p], i) => `<li><h3>${h}</h3><p>${p}</p>${i === 1 ? pic("/assets/vault-zip/smartscreen1.webp", T[lang].stepAlt) : ""}</li>`).join("")}</ol>`;
/** What to do next, shown when the Windows button is pressed. */
const startedPanel = (lang) => `<div class="done" id="after" tabindex="-1" hidden><h2>${T[lang].started}</h2>${steps(lang)}</div>`;

const idBlock = (s, lang, title) =>
  `<div class="id">${pic(s.icon, "", { lazy: false })}<div><small>${s.kind[lang]}</small>${title}</div></div>`;

const TERMINAL = {
  ja: "Steam のショートカットを調べています...\nSteam のショートカット：15 個\n\n  問題なし        14\n  アイコンなし     1\n\n  （ゲームの名前）   <b>直しました</b>\n\n終わりました。1 個直しました。",
  en: "Checking your Steam game shortcuts...\nSteam shortcuts: 15\n\n  OK              14\n  Missing icon     1\n\n  (name of the game)   <b>Fixed</b>\n\nDone. Icons fixed: 1",
};
const pictureOf = (s, lang, options) => (s.picture ? pic(s.picture[lang], s.picture.alt[lang], options) : s.id === "icomender" ? `<pre class="term">${TERMINAL[lang]}</pre>` : "");

/** The programs, each with its get button; the discontinued ones as a short list below. */
function softwareCards(lang, ended) {
  const all = inOrder(SOFTWARE, LIST.orderEn, lang);
  const cards = all
    .filter((s) => s.status !== "ended")
    .map((s, i) => `<li class="app"><div>${idBlock(s, lang, `<h2><a href="${pageHref(s, "index", lang)}">${esc(s.name)}</a></h2>`)}<p>${s.line[lang]}</p>${getButtons(s.id, lang)}${alsoLinks(s, lang, true)}</div><div class="shot-wide">${pictureOf(s, lang, { lazy: i > 0 })}</div>${s.id === "vault-zip" ? startedPanel(lang) : ""}</li>`);
  const old = all.filter((s) => s.status === "ended").map((s) => `<li><a href="${pageHref(s, "index", lang)}">${esc(s.name)}</a> <small>${s.line[lang]}</small></li>`);
  return `<ul class="apps">\n${cards.join("\n")}\n</ul>${ended && old.length ? `\n<h2>${T[lang].ended}</h2>\n<ul>${old.join("")}</ul>` : ""}`;
}

/** The needs that lead to a page: one program's, or every group. */
function askList(lang, id) {
  const list = (g, own) =>
    `<ul class="asks">\n${g.items
      .filter((x) => x.q[lang] && (own || !x.own))
      .map((x) => `  <li><a href="${prefixOf(lang)}${x.url}"><b>${x.q[lang]}</b><span>${x.a[lang]}</span></a></li>`)
      .join("\n")}\n</ul>`;
  if (id) return list(ASKS.groups.find((g) => g.id === id) ?? fail(`asks.json: ${id}`), true);
  return inOrder(ASKS.groups, ASKS.orderEn, lang).map((g) => `<h3>${g.name[lang]}</h3>\n${list(g)}`).join("\n");
}

function fileList(lang) {
  const s = byId("vault-zip");
  const play = s.get.find((g) => g.for === "android").url;
  return `<ul class="files" id="files">\n${s.release.files
    .map((f) => `  <li><div><h3>${f.label[lang]}</h3><p>${f.note[lang]}</p><p class="file">${withVersion(s, f.name)}</p></div><a href="${fileUrl(s, f)}"${f.key === "setup" ? " data-started" : ""}>${f.mb} MB <span aria-hidden="true">↓</span></a></li>`)
    .join("\n")}\n  <li><div><h3>Android</h3><p>${T[lang].store}</p></div><a href="${play}" rel="noopener">Google Play</a></li>\n</ul>`;
}
const shaList = () => {
  const s = byId("vault-zip");
  return `<pre><code>${s.release.files.map((f) => `${f.sha256}  ${withVersion(s, f.name)}`).join("\n")}</code></pre>`;
};

// Accounts (src/social.json). <!-- social:links --> is the row of buttons, <!-- social:devlog -->
// the block about the development journal. An account without a url is not shown.
const SOCIAL_FILE = JSON.parse(readFileSync(join(root, "src", "social.json"), "utf8"));
const SOCIAL = SOCIAL_FILE.social.filter((s) => s.url);
const SUPPORT = SOCIAL_FILE.support ?? { service: "", url: "" };
for (const s of [...SOCIAL, SUPPORT]) if (s.url) checkUrl(s.url);
const DEVLOG = SOCIAL.find((s) => s.devlog);

const supportButton = (lang) =>
  `<p><a class="btn inline" href="${esc(SUPPORT.url)}" rel="noopener">${T[lang].supportButton}${SUPPORT.service ? `（${esc(SUPPORT.service)}）` : ""}</a></p>`;
function supportCard(lang) {
  const t = T[lang];
  return `<div class="support-card">
  <p class="support-title">${t.supportTitle}</p>
  <p>${t.supportText}</p>
  <p><a href="${prefixOf(lang)}/support.html">${t.supportMore}</a></p>
</div>`;
}
const socialLinks = (lang) =>
  `<p class="sns-row">${SOCIAL.map((s) => `<a class="sns" href="${esc(s.url)}" rel="me noopener">${esc(s.name)}</a>`).join(" ")}</p>
<p class="note">${T[lang].socialNote}</p>`;
const devlogBlock = (lang) =>
  DEVLOG
    ? `<h2>${T[lang].devlogTitle}</h2>
<p>${T[lang].devlogText}</p>
<p><a href="${esc(DEVLOG.url)}" rel="me noopener">${T[lang].devlogButton}</a></p>`
    : "";

// The stylesheet's version in its URL: a browser that kept an older copy loads the new one.
const CSS_VERSION = createHash("sha256").update(readFileSync(join(staticDir, "assets", "site.css"))).digest("hex").slice(0, 10);

/** ` width="…" height="…"` of a PNG or WebP picture in src/static, from its header. */
const sizes = new Map();
function sizeOf(src) {
  if (src.endsWith(".svg")) return "";
  if (!sizes.has(src)) {
    const b = readFileSync(join(staticDir, src));
    const kind = b.toString("latin1", 12, 16);
    let wh;
    if (b.toString("latin1", 1, 4) === "PNG") wh = [b.readUInt32BE(16), b.readUInt32BE(20)];
    else if (b.toString("latin1", 8, 12) !== "WEBP") fail(`${src}: neither PNG nor WebP`);
    else if (kind === "VP8X") wh = [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    else if (kind === "VP8L") wh = [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1];
    else wh = [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    sizes.set(src, ` width="${wh[0]}" height="${wh[1]}"`);
  }
  return sizes.get(src);
}

const COPY_SCRIPT = `<script>document.addEventListener("click",function(e){var b=e.target.closest(".cmd-copy");if(!b)return;var t=b.getAttribute("data-copy"),l=b.textContent;function ok(){b.textContent=b.getAttribute("data-done");setTimeout(function(){b.textContent=l;},2000);}function sel(){var c=b.closest(".cmd").querySelector("code"),r=document.createRange();r.selectNodeContents(c);var s=getSelection();s.removeAllRanges();s.addRange(r);}if(navigator.clipboard){navigator.clipboard.writeText(t).then(ok,sel);}else{sel();}});</script>`;
const ZOOM_SCRIPT = `<script>document.addEventListener("keydown",function(e){if(e.key==="Escape"&&location.hash.indexOf("#zoom-")===0){location.hash="_";}});</script>`;
// The speed bars run in real time when asked.
const RACE_SCRIPT = `<script>document.addEventListener("click",function(e){var b=e.target.closest(".race");if(!b)return;var l=b.closest("p").nextElementSibling;l.classList.remove("run");void l.offsetWidth;l.classList.add("run");});</script>`;
// The visitor's system, for the get button that fits. Read in the browser only.
const SYSTEM_SCRIPT = `<script>(function(u){var o=/Android|CrOS/.test(u)?"android":/iPhone|iPad|Macintosh/.test(u)?"mac":/Windows/.test(u)?"windows":/Linux|X11/.test(u)?"linux":"";if(o)document.documentElement.setAttribute("data-os",o);})(navigator.userAgent);</script>`;
// The download itself is the link's own work; this only shows what to do next.
const STARTED_SCRIPT = `<script>document.addEventListener("click",function(e){var a=e.target.closest("[data-started]"),d=a&&a.closest("main").querySelector("#after");if(!d)return;d.hidden=false;d.focus({preventScroll:true});d.scrollIntoView({block:"start"});});</script>`;

function expand(body, lang) {
  let zoomCount = 0;
  const zoomLayers = [];
  const vz = byId("vault-zip");
  const html = body
    .replace(/<!-- support:if -->([\s\S]*?)<!-- \/support:if -->/g, (_, inner) => (SUPPORT.url ? inner : ""))
    .replace(/<!-- apps -->/g, () => softwareCards(lang, false))
    .replace(/<!-- apps:all -->/g, () => softwareCards(lang, true))
    .replace(/<!-- asks(?::([a-z-]+))? -->/g, (_, id) => askList(lang, id))
    .replace(/<!-- id:([a-z-]+) -->/g, (_, id) => idBlock(byId(id), lang, `<h1>${esc(byId(id).name)}</h1>`))
    .replace(/<!-- picture:([a-z-]+) -->/g, (_, id) => pictureOf(byId(id), lang, { lazy: false }))
    .replace(/<!-- get:([a-z-]+) -->/g, (_, id) => getButtons(id, lang, { beta: !body.includes('class="tell"') }))
    .replace(/<!-- also:([a-z-]+) -->/g, (_, id) => alsoLinks(byId(id), lang, false))
    .replace(/<!-- started -->/g, () => startedPanel(lang))
    .replace(/<!-- steps -->/g, () => steps(lang))
    .replace(/<!-- files -->/g, () => fileList(lang))
    .replace(/<!-- sha256 -->/g, () => shaList())
    .replace(/<!-- social:links -->/g, () => socialLinks(lang))
    .replace(/<!-- social:devlog -->/g, () => devlogBlock(lang))
    .replace(/<!-- support:button -->/g, () => supportButton(lang))
    .replace(/<!-- support:card -->/g, () => supportCard(lang))
    .replace(/\{\{(version|build|date)\}\}/g, (_, key) => (key === "date" ? releaseDate(vz, lang) : String(vz.release[key])))
    // Every picture gets its real size.
    .replace(/<img ([^>]*?)src="(\/assets\/[^"]+\.(?:png|webp))"([^>]*)>/g, (_, before, src, rest) => `<img ${before}src="${src}"${rest.replace(/\s(?:width|height)="\d+"/g, "")}${sizeOf(src)}>`)
    // A screenshot opens at full size on the same page (a CSS :target overlay, no script).
    .replace(/<img src="(\/assets\/vault-zip\/[^"]+)"([^>]*)>/g, (_, src, rest) => {
      const id = `zoom-${++zoomCount}`;
      zoomLayers.push(`<a class="lightbox" id="${id}" href="#_" aria-label="${lang === "en" ? "Close" : "閉じる"}"><img src="${src}"${/loading=/.test(rest) ? rest : rest + ' loading="lazy"'}></a>`);
      return `<a class="zoom" href="#${id}" title="${lang === "en" ? "Click to enlarge" : "クリックで拡大"}"><img src="${src}"${rest}></a>`;
    });
  const left = html.match(/<!-- [a-z]+(?::[a-z-]+)? -->/);
  if (left) fail(`unknown marker ${left[0]}`);
  return { html, tail: zoomLayers.length ? [...zoomLayers, ZOOM_SCRIPT].join("\n") : "" };
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** `vault-zip/faq.html` → `/vault-zip/faq.html`; `index.html` files become their folder. */
function urlOf(rel) {
  const u = "/" + rel.split(sep).join("/");
  return u.endsWith("/index.html") ? u.slice(0, -"index.html".length) : u;
}

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Search engines and link previews (SEO): canonical, the language pair (hreflang; x-default is the
// English page, for readers of neither language), robots, Open Graph, and structured data (JSON-LD).
const SITE_URL = "https://toriinthecat.com";

/** The Japanese and English URLs of a page that exists in both languages (null otherwise). */
function langPair(lang, url, otherUrl) {
  if (!otherUrl || otherUrl.includes("#")) return null; // one page holding both languages
  return lang === "ja" ? { ja: url, en: otherUrl } : { ja: otherUrl, en: url };
}

/** The picture shown when a page is shared (1200x630): the program's, else the trade name's. */
function shareImage(meta, lang) {
  const own = `/assets/share/${meta.section}-${lang}.png`;
  return meta.section && existsSync(join(staticDir, own)) ? own : `/assets/share/toriinthecat-${lang}.png`;
}

const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c")}</script>`;

const ORG = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#org`,
  name: "Toriinthecat",
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/assets/icons/toriinthecat.png`,
  email: CONTACT,
  sameAs: SOCIAL.map((s) => s.url),
};

function structuredData({ lang, meta, url }) {
  // Google takes the site's name from the root page only.
  if (url === "/") return [jsonLd({ "@type": "WebSite", name: "Toriinthecat", alternateName: "toriinthecat.com", url: `${SITE_URL}/`, publisher: { "@id": ORG["@id"] } }), jsonLd(ORG)];
  const s = SOFTWARE.find((x) => x.id === meta.section);
  if (!s) return [];
  const base = `${SITE_URL}${pageHref(s, "index", lang)}`;
  // A page below another one says where it stands.
  if (meta.page !== "index") {
    const label = meta.crumb ?? s.menu.find(([k]) => k === meta.page)?.[lang === "en" ? 2 : 1];
    const guide = meta.crumb && s.menu.find(([k]) => k === "guide");
    const trail = [[s.name, base], ...(guide ? [[guide[lang === "en" ? 2 : 1], `${base}guide.html`]] : []), [label, `${SITE_URL}${url}`]];
    return [jsonLd({ "@type": "BreadcrumbList", itemListElement: trail.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) })];
  }
  if (s.status !== "available") return [];
  const main = s.get[0];
  return [
    jsonLd({
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/${s.id}/#software`,
      name: s.name,
      description: meta.description,
      url: `${SITE_URL}${url}`,
      applicationCategory: s.category,
      operatingSystem: s.systems.join(", "),
      image: `${SITE_URL}${shareImage(meta, lang)}`,
      downloadUrl: main.file ? `${base}download.html` : main.url,
      ...(s.release ? { softwareVersion: s.release.version, dateModified: s.release.date } : {}),
      offers: { "@type": "Offer", price: "0", priceCurrency: "JPY", description: s.free[lang] },
      sameAs: [...s.get.filter((g) => g.url?.includes("play.google.com")).map((g) => g.url), ...(s.sameAs ?? [])],
      publisher: ORG,
    }),
  ];
}

// The questions and answers of a FAQ page (<dl class="faq">), as text for search engines and AI answers.
function faqData(body) {
  const list = /<dl class="faq">([\s\S]*?)<\/dl>/.exec(body)?.[1] ?? "";
  const text = (h) =>
    h.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const items = [...list.matchAll(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)].map(([, q, a]) => ({
    "@type": "Question",
    name: text(q),
    acceptedAnswer: { "@type": "Answer", text: text(a) },
  }));
  return items.length ? jsonLd({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items }) : "";
}

function seoHead({ lang, meta, title, url, otherUrl }) {
  const description = meta.description ?? "";
  const lines = [`<meta name="description" content="${esc(description)}">`];
  if (meta.noindex) {
    // A page that must not be listed (the 404 page): no canonical, no pair, no preview data.
    lines.push(`<meta name="robots" content="noindex">`);
    return lines.join("\n");
  }
  lines.push(`<link rel="canonical" href="${SITE_URL}${url}">`);
  const pair = langPair(lang, url, otherUrl);
  if (pair) for (const [h, u] of hreflang(pair)) lines.push(`<link rel="alternate" hreflang="${h}" href="${SITE_URL}${u}">`);
  const image = shareImage(meta, lang);
  lines.push(
    `<meta property="og:type" content="${url === "/" || url === "/en/" ? "website" : "article"}">`,
    `<meta property="og:site_name" content="${T[lang].site}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${SITE_URL}${url}">`,
    `<meta property="og:image" content="${SITE_URL}${image}">`,
    ...sizeOf(image).match(/\d+/g).map((n, i) => `<meta property="og:image:${i ? "height" : "width"}" content="${n}">`),
    `<meta property="og:locale" content="${lang === "ja" ? "ja_JP" : "en_US"}">`,
    ...(pair ? [`<meta property="og:locale:alternate" content="${lang === "ja" ? "en_US" : "ja_JP"}">`] : []),
    `<meta name="twitter:card" content="summary_large_image">`,
    ...structuredData({ lang, meta, url }),
  );
  return lines.join("\n");
}
const hreflang = (pair) => [["ja", pair.ja], ["en", pair.en], ["x-default", pair.en]];

/** The program's own menu: one line under the header, and every page at the end of the text. */
function programMenus(s, meta, lang) {
  const link = ([key, ja, en]) => `<a href="${pageHref(s, key, lang)}"${meta.page === key ? ' aria-current="page"' : ""}>${lang === "en" ? en : ja}</a>`;
  const strip = s.strip ? s.strip.map((key) => s.menu.find(([k]) => k === key)) : s.menu;
  const out = (s.out ?? []).map(([label, href]) => `<a href="${checkUrl(href)}" rel="noopener">${label}</a>`);
  const items = [...strip.map(link), ...out];
  return {
    strip: items.length > 1 ? `<nav class="strip" aria-label="${s.name}"><div class="in">${items.join("")}</div></nav>\n` : "",
    more: s.menu.length > strip.length ? `<nav class="more" aria-label="${T[lang].pages(s.name)}"><h2>${T[lang].pages(s.name)}</h2><p>${s.menu.map(link).join(" ")}</p></nav>` : "",
  };
}

function layout({ lang, meta, body, url, otherUrl }) {
  const t = T[lang];
  const { html, tail } = expand(body, lang);
  const s = meta.section ? byId(meta.section) : null;
  const menus = s ? programMenus(s, meta, lang) : { strip: "", more: "" };
  // `"bare": true`: the title stands alone (search results show the site's name separately).
  const title = meta.bare ? meta.title : `${meta.title} - ${t.site}`;
  const alt = otherUrl
    ? `<a class="lang" href="${otherUrl}" hreflang="${lang === "ja" ? "en" : "ja"}" lang="${lang === "ja" ? "en" : "ja"}">${t.other}</a>`
    : "";
  let main = html.trim();
  // An answer page has the button right below its answer too, for a reader who came from a search.
  if (meta.crumb && s.status === "available") main = main.replace(/<div class="answer">[\s\S]*?<\/div>/, (x) => `${x}\n${getButtons(s.id, lang)}`);
  if (!meta.wide) {
    const name = s && meta.page !== "index" ? `<p class="crumb"><a href="${pageHref(s, "index", lang)}">${pic(s.icon, "", { lazy: false })}${s.name}</a></p>\n` : "";
    // An answer page ends with the way to get the program.
    const get = meta.crumb ? `\n<div class="done"><h2>${t.tryTitle(s.name)}</h2><p>${s.line[lang]}</p>${getButtons(s.id, lang)}${alsoLinks(s, lang, false)}</div>${s.id === "vault-zip" ? startedPanel(lang) : ""}` : "";
    main = `<div class="in read">\n${name}${main}${get}\n${menus.more}\n</div>`;
  } else if (menus.more) main += `\n<section class="sec"><div class="in">${menus.more}</div></section>`;
  const used = main + tail;
  const scripts = [used.includes('class="race"') && RACE_SCRIPT, body.includes("data-copy=") && COPY_SCRIPT, used.includes("data-started") && used.includes('id="after"') && STARTED_SCRIPT].filter(Boolean);
  const nav = t.nav.map(([key, href, label]) => `<a href="${href}"${meta.nav === key ? ' aria-current="true"' : ""}>${label}</a>`).join("");
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${[seoHead({ lang, meta, title, url, otherUrl }), faqData(body), used.includes("data-for=") && SYSTEM_SCRIPT].filter(Boolean).join("\n")}
<link rel="stylesheet" href="/assets/site.css?v=${CSS_VERSION}">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/assets/icons/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/assets/icons/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<header class="top${menus.strip ? " product" : ""}"><div class="in">
  <a class="logo" href="${prefixOf(lang)}/">${pic("/assets/icons/toriinthecat-mark.webp", "", { lazy: false })}<b>Tori<span>in</span>thecat</b></a>
  <nav class="nav" aria-label="${t.site}">${nav}</nav>
  ${alt}
</div></header>
${menus.strip}<main id="main">
${main}
</main>
<footer class="foot"><div class="in">
  <p>${t.nav.slice(0, 2).concat(t.legal.map((x) => ["", ...x])).map(([, href, label]) => `<a href="${href}">${label}</a>`).join(" ")}</p>
  <p>${SOCIAL.map((x) => `<a href="${esc(x.url)}" rel="me noopener">${esc(x.name)}</a>`).join(" ")}</p>
  <p>${t.contact}: <a href="mailto:${CONTACT}">${CONTACT}</a></p>
  <p>&copy; Toriinthecat</p>
</div></footer>
${[tail, ...scripts].filter(Boolean).join("\n")}
</body>
</html>
`;
}

/** The day each source file last changed: the commit's day, or today for a file not committed yet. */
function changeDays() {
  const git = (...args) => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const today = new Date().toLocaleDateString("sv-SE");
  const days = new Map();
  let day = today;
  for (const line of git("log", "--format=@%cs", "--name-only", "--", "src/pages").split("\n")) {
    if (line.startsWith("@")) day = line.slice(1);
    else if (line && !days.has(line)) days.set(line, day);
  }
  for (const line of git("status", "--porcelain", "-uall", "--", "src/pages").split("\n")) if (line) days.set(line.slice(3), today);
  return days;
}

const errors = [];
const pages = walk(pagesDir)
  .filter((p) => p.endsWith(".html"))
  .map((file) => {
    const rel = relative(pagesDir, file);
    const src = readFileSync(file, "utf8");
    const m = src.match(/^<!--\s*(\{[\s\S]*?\})\s*-->/) ?? fail(`${rel}: the settings comment is missing`);
    // A real direction override (U+202A-202E, U+2066-2069) reorders the text around it on screen;
    // write such characters as "U+202E" instead.
    const bidi = src.search(/[\u202a-\u202e\u2066-\u2069]/);
    if (bidi >= 0) fail(`${rel}: a text-direction control character at offset ${bidi}; write it as U+XXXX`);
    return { rel, src, meta: JSON.parse(m[1]), body: src.slice(m[0].length), lang: rel.startsWith("en" + sep) ? "en" : "ja", url: urlOf(rel) };
  });
const urls = new Set(pages.map((p) => p.url));

// What a page must have before it is built.
const titles = new Map();
for (const { rel, src, meta, lang, url } of pages) {
  if (titles.has(meta.title)) errors.push(`${rel}: the same title as ${titles.get(meta.title)}`);
  titles.set(meta.title, rel);
  if (!meta.noindex && !meta.description) errors.push(`${rel}: no description`);
  if (meta.section && meta.page === "index" && meta.title.trim() === byId(meta.section).name) errors.push(`${rel}: the title must say what the program is`);
  if (/class="[^"]*\bph(-block)?\b/.test(src)) errors.push(`${rel}: a placeholder (class "ph") is left`);
  if (!meta.noindex && !meta.alt && !meta.only && !urls.has(lang === "en" ? url.slice(3) : "/en" + url)) errors.push(`${rel}: no page in the other language (or set "only": true)`);
  const old = src.match(/\/releases\/\d+\.\d+\.\d+\/|Vault-ZIP_\d+\.\d+\.\d+_/);
  if (old) errors.push(`${rel}: ${old[0]} is written by hand; use <!-- files --> or {{version}}`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const days = changeDays();
const sitemap = [];
for (const { rel, meta, body, lang, url } of pages) {
  const otherUrl = meta.alt ?? (lang === "en" ? url.slice(3) : "/en" + url);
  const shownOther = urls.has(otherUrl.split("#")[0]) ? otherUrl : null;
  const target = join(out, rel);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, layout({ lang, meta, body, url, otherUrl: shownOther }));
  if (!meta.noindex) sitemap.push({ url, pair: langPair(lang, url, shownOther), day: days.get("src/pages/" + rel.split(sep).join("/")) });
}

// sitemap.xml (every listed page with its last change and language pair) and robots.txt pointing to it.
sitemap.sort((a, b) => a.url.localeCompare(b.url));
const sitemapEntries = sitemap.map(({ url, pair, day }) => {
  const alts = pair ? hreflang(pair).map(([h, u]) => `\n    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE_URL}${u}"/>`).join("") : "";
  return `  <url>\n    <loc>${SITE_URL}${url}</loc>${day ? `\n    <lastmod>${day}</lastmod>` : ""}${alts}\n  </url>`;
});
writeFileSync(
  join(out, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntries.join("\n")}
</urlset>
`,
);
writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
for (const file of walk(staticDir)) {
  const target = join(out, relative(staticDir, file));
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}

// Every link inside the site must lead to a file, and its #anchor to an id on that page.
const built = new Map(walk(out).filter((p) => p.endsWith(".html")).map((p) => [p, readFileSync(p, "utf8")]));
for (const [file, html] of built) {
  for (const [, href, hash] of html.matchAll(/(?:href|src)="(\/?[^":?#]*)(?:\?[^"#]*)?(?:#([^"]*))?"/g)) {
    if (href && !href.startsWith("/")) continue;
    const path = href ? join(out, href.endsWith("/") ? href + "index.html" : href) : file;
    if (!existsSync(path)) errors.push(`broken link in ${relative(out, file)}: ${href}`);
    else if (hash && hash !== "_" && built.has(path) && !built.get(path).includes(`id="${hash}"`)) errors.push(`broken anchor in ${relative(out, file)}: ${href}#${hash}`);
  }
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`built ${pages.length} pages into docs/ (${sitemap.length} in sitemap.xml)`);
