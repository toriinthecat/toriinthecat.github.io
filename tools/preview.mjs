// A private preview of the whole site as one page and its pictures (for a phone, without publishing):
// `node tools/build.mjs && node tools/preview.mjs` → preview/site/ (not committed).
// Every built page becomes a hidden <section>; links inside the site become #p-<page>~<anchor> and a
// small script shows the page named in the hash. The stylesheet is inlined. docs/ is not changed.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, rmSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs");

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** "/vault-zip/specs.html" → "p-vault-zip-specs"; "/" → "p-top"; "/en/" → "p-en". */
function pageId(path) {
  let p = path.replace(/index\.html$/, "").replace(/\.html$/, "").replace(/^\/|\/$/g, "");
  return "p-" + (p === "" ? "top" : p.replace(/\//g, "-"));
}

const files = walk(out).filter((f) => f.endsWith(".html"));
const ids = new Set(files.map((f) => pageId("/" + relative(out, f).split(sep).join("/"))));
const sections = [];
const pictures = new Set();
for (const f of files) {
  const url = "/" + relative(out, f).split(sep).join("/");
  const html = readFileSync(f, "utf8");
  const title = (html.match(/<title>([^<]*)<\/title>/) ?? [, url])[1];
  let body = html.match(/<body>([\s\S]*)<\/body>/)[1];
  body = body
    .replace(/<a class="skip"[^>]*>[^<]*<\/a>/, "")
    .replace(/(src|href)="\/(assets\/[^"]+)"/g, (_, a, path) => (pictures.add(path), `${a}="${path}"`))
    .replace(/(id="|href="#)(zoom-\d+)"/g, (_, a, id) => `${a}${id}-${pageId(url)}"`)
    .replace(/href="(\/[^"#]*)(?:#([^"]*))?"/g, (m, path, anchor) => {
      const id = pageId(path);
      return ids.has(id) ? `href="#${id}${anchor ? "~" + anchor : ""}"` : m;
    })
    .replace(/\sid="main"/g, "");
  sections.push(`<section class="pv-page" id="${pageId(url)}" data-title="${title}" hidden>\n${body}\n</section>`);
}

const css = readFileSync(join(out, "assets", "site.css"), "utf8");
const page = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>公式サイト 公開前の確認</title>
${readFileSync(join(out, "index.html"), "utf8").match(/<script>\(function\(u\)[\s\S]*?<\/script>/)[0]}
<style>
${css}
.pv-banner { position: sticky; top: 0; z-index: 10; background: #6b5200; color: #fff; font-size: 0.8rem; padding: 6px 12px; text-align: center; }
</style>
</head>
<body>
<div class="pv-banner">非公開のプレビュー（${new Date().toISOString().slice(0, 10)}）</div>
${sections.join("\n")}
<script>
(function () {
  var pages = document.querySelectorAll(".pv-page");
  var current = null;
  function show() {
    var parts = location.hash.slice(1).split("~"), h = parts[0], anchor = parts[1];
    var target = h && document.getElementById(h);
    if (target && target.classList.contains("pv-page")) {
      if (current) current.hidden = true;
      target.hidden = false;
      current = target;
      document.title = target.getAttribute("data-title");
      window.scrollTo(0, 0);
      var to = anchor && target.querySelector("[id='" + anchor + "']");
      if (to) to.scrollIntoView();
      return;
    }
    if (!current) {
      current = document.getElementById("p-top");
      current.hidden = false;
    }
    if (h) {
      var inPage = current.querySelector("[id='" + h.replace(/'/g, "") + "']");
      if (inPage) inPage.scrollIntoView();
    }
  }
  window.addEventListener("hashchange", show);
  show();
})();
</script>
</body>
</html>
`;
const to = join(root, "preview", "site");
rmSync(to, { recursive: true, force: true });
for (const p of pictures) {
  mkdirSync(dirname(join(to, p)), { recursive: true });
  copyFileSync(join(out, p), join(to, p));
}
// Some third-party licence texts hold U+FFFD as they were received; written as an entity it is plainly meant.
writeFileSync(join(to, "index.html"), page.replaceAll("\ufffd", "&#xFFFD;"));
console.log(`preview/site/: ${pictures.size} pictures, ${sections.length} pages, ${(page.length / 1024).toFixed(0)} KiB`);
