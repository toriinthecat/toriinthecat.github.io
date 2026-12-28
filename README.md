# toriinthecat.com

The site of Toriinthecat: one site for every program the trade name has published, publishes and
will publish. The trade name, the software list, and one section per program. Japanese at `/`,
English at `/en/`. Plain HTML and one CSS file. The few scripts are small, inline and written by `tools/build.mjs`: which get button fits the visitor's system (read in the browser, nothing is sent), the panel after a download starts, the copy buttons, and Esc for an enlarged screenshot. Every page works without them.

- Pages: `src/pages/` (one file per page; the first line is a comment with its settings, see `tools/build.mjs`).
- The software list: `src/software.json`; the needs that lead to a page: `src/asks.json` (see below).
- Files copied as they are: `src/static/` (CSS, icon, `CNAME`, `.nojekyll`, `security.txt`).
- Build: `node tools/build.mjs` writes `docs/`. It stops on: a link or an #anchor inside the site that leads nowhere, a program whose menu names a missing page, a title used twice, a program page whose title does not say what it is, a page without the other language (unless `"only": true`), a placeholder left in, and a version or download URL written by hand.
- Look at it: `node tools/serve.mjs`, then open http://127.0.0.1:8080/.
- Private preview on a phone (nothing published): `node tools/preview.mjs` after a build writes `preview/site/`, the whole site as one page with its pictures (links become `#p-<page>`); `preview/` is not committed.
- Publishing: GitHub Pages from the `main` branch, folder `/docs`, custom domain `toriinthecat.com`.

Text marked `class="ph"` / `ph-block` is a placeholder still to be written; the build stops while one is left.
The URLs `/privacy-policy.html` and `/tokushoho.html` must not change (store listings link to them).

## What is shared and what belongs to a program

| Shared by every program | Per program |
|---|---|
| The top page, `/software/`, header, footer, CSS | `src/pages/<id>/` and `src/pages/en/<id>/` (any number of pages) |
| `/privacy-policy.html` part 1 (operator, basic policy, children, changes) | Its part in part 2 of `/privacy-policy.html` (anchor `#<id>`, English `#en-<id>`); a long one gets its own `privacy.html` and a short summary with a link in part 2 |
| `/tokushoho.html` operator table | Its own table in `/tokushoho.html` (anchor `#<id>`) if it is sold |
| `/security.html`, `/.well-known/security.txt` | |

## The software list (`src/software.json`)

In the order of the top page; `orderEn` is the order of the English one. Each entry: `id` (the
folder name), `name`, `status` (`available`, `coming`, `ended`; an ended program stays listed on
/software/), `kind` (what it is, in a few words), `line` (one sentence), `picture`, `get` (the get
buttons; with `for`, the one for the visitor's system shows), `free`, `systems` and `category`
(structured data), `menu` (its pages in both languages) and `strip` (the few shown under the header).

**A new release of Vault-ZIP changes only its `release`** (version, build, date, and each file's
`mb` and `sha256`) and the text of `history.html`. The buttons, the download list, the SHA-256 list,
the version in the texts and the structured data all come from it.

Markers a page can hold: `<!-- apps -->`, `<!-- apps:all -->` (with the ended ones), `<!-- asks -->`,
`<!-- asks:<id> -->`, `<!-- id:<id> -->`, `<!-- picture:<id> -->`, `<!-- get:<id> -->`,
`<!-- also:<id> -->`, `<!-- started -->` (what to do after the download, shown on a press),
`<!-- steps -->`, `<!-- files -->`, `<!-- sha256 -->`, and `{{version}}`, `{{build}}`, `{{date}}`.
A page with `crumb` is an answer page: it ends with the program's get button.

Pictures are WebP, at most 1400 px wide; the ones for sharing are `assets/share/<id>-<ja|en>.png`
(1200x630). piyoleap's numbers (lessons, chapters, words) follow the version on Google Play.

## Social media (`src/social.json`)

The accounts (note, X, Reddit, Instagram; the same four as Vault-ZIP's "About" screen). One with an
empty `url` is not shown, and neither is the support button. The one with `devlog: true` (note, the development journal) is the
site's selling point: `<!-- social:devlog -->` puts its block on a page, `<!-- social:links -->` the
row of all accounts; the footer lists them on every page.

## Adding a program

1. `node tools/new-software.mjs <id> "<Name>"`: writes both languages' `index.html` and adds the entry (status `coming`).
2. Fill in the entry in `src/software.json` and the pages; add pages to `menu` as you write them.
3. Add its part to `/privacy-policy.html` part 2, Japanese and English.
4. If it is sold, add its table to `/tokushoho.html`.
5. `node tools/build.mjs`, look at it, commit.

When a program is withdrawn, set `status` to `ended` and keep its pages and its part of the policy.
