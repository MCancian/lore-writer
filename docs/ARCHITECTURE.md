# lore-writer — architecture

Status: approved by USER 2026-09-01 (Vditor default, docx export kept, term list to follow).
Implemented: Phases 0–7 (incl. 3b) merged to `main` on 2026-09-01; 218 Vitest cases; `run_all_tests.sh` green; CI green.
The live file layout is the table in `AGENTS.md`; §4 below is the plan it grew from.
Supersedes the original sketch (`docs/history/design-2026-08-sketch.md`, referred to as `design.md` below) where the two disagree (§1 lists every
disagreement). Once Phase 0 lands, `AGENTS.md` becomes the entry point and this file is the
"how it fits together" reference it points to.

## 0. What this is

A VS Code extension for writing defense-research prose in Markdown with Chicago footnotes.
Three parts:

1. **Editor** — the Vditor WYSIWYG webview taken from `cweijan/vscode-office` (MIT), with the
   footnote renumber-on-save work already done in the local fork.
2. **Footnote tooling** — native VS Code sidebar, hover, diagnostics. All driven by one shared
   footnote parser.
3. **lore bridge** — an MCP client that spawns `lore serve` and uses four of its tools to
   search the library, format citations, and check coverage.

The whole extension should stay under ~2,500 lines of code that an agent might ever need to
read. Everything else (the Vditor bundle, the Lute engine) is vendored and quarantined.

## 1. Premise checks — where `design.md` and reality differ

Checked against `~/Projects/vscode-office` (branch `feat/markdown-footnotes`, HEAD `81df48b`,
dirty) and `~/Projects/lore` on 2026-09-01.

| # | design.md says | Actually | Consequence |
|---|---|---|---|
| 1 | Footnote renumbering is "newly fixed" | It exists only as **uncommitted** changes in the vscode-office working tree (+307 lines across 7 files, plus an untracked test). No commit has it. | Phase 0 step 1 is to capture that work. Losing that checkout loses the feature. |
| 2 | MCP over "stdio or HTTP" | `lore serve` is **stdio only**. No port, no flags. Library root comes from `ZLIB_ROOT` env or a `config.toml` found by walking up from the process cwd. | Client spawns `lore serve` as a child process with `ZLIB_ROOT` set from a setting. No HTTP code. |
| 3 | Remove `file-type` and `cheerio` | Both are used by kept code: `file-type` guesses the extension of pasted clipboard images; `cheerio` builds the PDF outline. | Keep both. Word export (`vscode-html-to-docx`) is also kept: USER wants it (2026-09-01). |
| 4 | Deletion list (§2 of design.md) | List is correct but incomplete. Also dead once the viewers go: `src/common/reactApp.ts`, `src/service/autoClearCacheStorage.ts`, `vite.config.ts` and all React tooling, `resource/pdf/` (1.8 MB), `resource/java-decompiler.jar` (1.5 MB), `icons/` + the icon theme (2.8 MB), the two color themes, the `reg`/`http` languages, grammars and snippets, `lib.js`, two committed `.vsix` files (11 MB), the empty `vditor` submodule. | Start a fresh repo and copy in the keep-set (§3) rather than clone-and-delete. |
| 5 | Renumber pass "safely parses" | It skips fenced code blocks but **not inline code spans**, and accepts any characters as a footnote key. Evidence: `design.md` itself was mangled on save. Its regex `[^\]]+` became `[^2]`, and two empty definitions `[^1]:` / `[^2]:` were appended to the bottom of the file. | Phase 1 fixes the parser and adds this file as a regression fixture. |
| 6 | Hover provider and diagnostics squiggles alongside the Vditor editor | Hover and squiggles render only in VS Code's **text** editor. Inside a webview custom editor they never appear. The sidebar tree and the Problems panel work with either. | Both editors stay registered. Native hover/squiggles are for the source-text view. Jump-to-footnote works in both (webview already has scroll-to-definition code). See D3. |
| 7 | Footnote definition is `[^1]: [Formatted Citation Text]` | lore's contract (`lore/docs/technical/articles.md`) is `[^1]: @citekey Formatted text.` The `@citekey` **must be the first token**; that is how lore turns drafts into citation-graph edges. The `cite` tool already emits it. | Insert the `cite` output verbatim. Renumbering must never touch definition bodies. |
| 8 | Coverage check calls `resolve_citation` for every definition | lore already has a structural checker (`lore articles check`, CLI only) and `resolve_citation` is for **unlinked** notes (free text → suggested citekey). Linked notes are checked with `get_item`. | Two-tier check, §5.3. |
| 9 | `search` for the citation picker | `search` embeds the query, so it needs lore's embedding backend up. `resolve_citation(author=, year=, title=)` is a plain catalog lookup and always works. | Picker tries `resolve_citation` first, offers full-text `search` as a fallback item. |
| 10 | Shortcut `Ctrl+Shift+C` | Bound by VS Code to "Open in external terminal". | Use `Ctrl+Alt+C` (free in the markdown context). |
| 11 | Vditor is a clean upstream bundle | `resource/vditor/vditor.js` (261 KB, minified) carries **eight hand edits** — wider popover inputs, a multi-line footnote box, and removal of a 24-character label truncation. | Recorded in `webview/vendor/PATCHES.md` so a future upgrade can re-apply them. |
| 12 | Extension activates on startup and connects at once | Spawning a Python process in every VS Code window at startup is wasteful and fails noisily when there is no library. | Connect lazily on first lore command; status bar shows state. |

## 2. Decisions

- **D1 — Fresh repository, not a clone.** Copy the keep-set from the vscode-office checkout into
  a new `git init`. Record the upstream commit and MIT notice in `NOTICE.md`. Reason: 13 MB of
  history and blame for spreadsheet and zip viewers only misleads agents, and no upstream merge
  is ever wanted. Cost: `git blame` on the copied files starts today.
- **D2 — One shared footnote parser.** `src/footnotes/parse.ts` is the only code that knows the
  footnote grammar. Renumber, tree, hover, coverage, and bibliography all consume its output.
  Zero `vscode` imports, so it is unit-testable without an editor.
- **D3 — Two editors, one document.** `.md` opens in Vditor by default (as today). The source
  text editor remains one command away (`loreWriter.switchEditor`, was `office.markdown.switch`).
  Sidebar tree and Problems panel are editor-agnostic. Hover and squiggles are text-view only.
  USER confirmed Vditor as default on 2026-09-01. Flipping it later is one `priority` field in
  `package.json`.
- **D4 — lore's footnote grammar is the contract.** `[^n]: @citekey Rest of note.` Nothing in
  this extension parses citation text; formatting is lore's job. The bibliography fence
  `<!-- lore:bibliography:start -->` … `:end` is also lore's.
- **D5 — esbuild only, four scripts.** `build`, `test`, `lint`, `package`. Vite and React go.
  Webview files are static and copied as-is. Export keeps all three targets (PDF, HTML, docx).
- **D6 — Vitest for pure modules; no VS Code integration harness yet.** The parser, renumber,
  KWIC and dictionary code have no editor dependency. Wiring code stays thin enough to check by
  hand. Add `@vscode/test-electron` only if a wiring bug bites twice.
- **D6a — Test-driven, one runner.** Every phase writes failing tests first, then code. All
  checks run through `run_all_tests.sh` (typecheck, lint, Vitest, build smoke) in parallel with
  one combined exit code. Each phase extends that script rather than adding a second entry point.
- **D7 — Setting names under `loreWriter.*`; command ids `loreWriter.<verb>`.** Drop every
  `vscode-office.*` and `office.*` id. Users of the old extension are not a migration concern.
- **D8 — lore stays untouched.** Everything needed exists in its MCP surface today. If a gap
  appears, it is an additive `ops/` function plus adapter in lore, filed there as an issue.

## 3. Keep-set (what moves from vscode-office)

| From `~/Projects/vscode-office` | To | Lines | Notes |
|---|---|---|---|
| `src/extension.ts` | `src/extension.ts` | 67 → ~60 | Rewritten: registrations only |
| `src/provider/markdownEditorProvider.ts` | `src/editor/vditorEditor.ts` | 172 | Custom editor provider |
| `src/service/markdownService.ts` :221-431 | `src/footnotes/renumber.ts` | ~210 | Made pure (§4) |
| `src/service/markdownService.ts` :30-90 | `src/export/exportMarkdown.ts` | ~60 | pdf / html / docx |
| `src/service/markdownService.ts` :92-213 | `src/editor/clipboardImage.ts` | ~120 | Paste image |
| `src/service/markdown/{markdown-pdf,html-export,outline}.js`, `ext/markdown-it-katex.js`, `holder.ts` | `src/export/` | ~620 | PDF, HTML and docx export all kept |
| `src/common/{handler,fileUtil,util,global,Output}.ts` | `src/common/` | ~200 | Prune unused helpers |
| `src/test/footnoteTest.ts` (untracked) | `test/footnotes/renumber.test.ts` | 248 | Convert stubs to Vitest |
| `resource/vditor/{index.html,index.js,util.js,index.css}` | `webview/` | ~500 | Ours, editable |
| `resource/vditor/{vditor.js,vditor.css,lute.min.js,dist/,css/,icon/}`, `resource/lib/*` | `webview/vendor/` | 4 MB | Never read |
| `template/` | `resources/template/` | | PDF export HTML/CSS |
| `lib/{pc.ps1,mac.applescript,linux.sh}` | `resources/clipboard/` | | Clipboard capture |
| `package.json` contributes: `markdownViewer`, `markdownViewer.optional`, `markdown.switch`, `markdown.paste`, `renumberFootnotes`, config keys `chromiumPath`, `pdfMarginTop`, `openOutline`, `hideToolbar`, `previewCode`, `editorTheme`, `previewCodeHighlight.*`, `pasterImgPath`, `formatFootnotesOnSave` | `package.json` | | Renamed per D7 |

Dependencies kept: `markdown-it` + the five `markdown-it-*` plugins, `katex`, `highlight.js`,
`mustache`, `puppeteer-core`, `chrome-finder`, `pdf-lib`, `cheerio`, `file-type`, `vscode-html-to-docx`.
Added: `@modelcontextprotocol/sdk`. Dev: `esbuild`, `typescript`, `vitest`, `@types/vscode`,
`@vscode/vsce`, `eslint` (minimal config).

Deleted: everything else. Total repo after Phase 0: about 2,000 lines of our code plus 4 MB
of vendored webview assets.

## 4. Repository layout and the token-efficiency rules

```
lore-writer/
  AGENTS.md              entry point, ≤120 lines: purpose, layout table, commands, contracts, traps
  CLAUDE.md              "@AGENTS.md" + workflow (issues → branch → PR), one screen
  README.md              human install/use
  NOTICE.md              upstream attribution (vscode-office @81df48b, MIT)
  docs/
    ARCHITECTURE.md      this file
    DECISIONS.md         standing calls, newest first
    lore-contract.md     the 4 MCP tools used, exact fields consumed, footnote grammar
    webview.md           message protocol between extension and Vditor page
  src/
    extension.ts         activate(): build services, register commands/providers. Nothing else.
    common/              handler.ts (webview message bus), output.ts, fileUtil.ts
    editor/              vditorEditor.ts, clipboardImage.ts
    export/              exportMarkdown.ts + the markdown-it/puppeteer pipeline
    footnotes/           parse.ts (pure), renumber.ts (pure), tree.ts, hover.ts, jump.ts
    lore/                client.ts (spawn + connect + call), types.ts (result shapes)
    citations/           insert.ts, coverage.ts, bibliography.ts
    terms/               kwic.ts (pure), spellcheck.ts, dictionary.json
  webview/
    index.html index.js util.js index.css      ours
    vendor/              prebuilt bundles; README says "do not read"; PATCHES.md lists hand edits
  resources/
    template/            PDF export styling
    clipboard/           OS clipboard-image scripts
  test/
    footnotes/ terms/ citations/               Vitest; fixtures/*.md include the mangled design.md case
  package.json tsconfig.json build.mjs vitest.config.ts .gitignore .vscodeignore
  .github/workflows/ci.yml                     build + test on PR
```

Rules that keep a cold-start agent cheap:

1. **`AGENTS.md` is the only required read.** Same shape as lore's: a "one home per fact"
   table, minimum reads by task, traps. Under 120 lines. `CLAUDE.md` holds workflow only.
2. **Folder name = feature = command.** An agent asked about citation coverage opens
   `src/citations/coverage.ts` and nothing else. No `service/`, `provider/`, `utils/` grab-bags.
3. **Pure core, thin shell.** Any file that does parsing or text transformation imports nothing
   from `vscode`. Wiring files are short and boring. Tests live against the pure files.
4. **Vendored code is quarantined and labelled.** `webview/vendor/README.md` says: do not open
   these, here is what they are, here is the patch list. Agents that grep the repo will hit
   the minified bundle otherwise and waste a context window.
5. **Contracts written once, locally.** `docs/lore-contract.md` records the exact tool names,
   parameters and result fields this extension consumes, so an agent never needs to open the
   lore repo to work here. It also names the lore doc it was copied from, for when it drifts.
6. **No generated files in git.** `out/`, `*.vsix`, `node_modules/` ignored.
7. **Files under ~250 lines.** Split by responsibility before that, not after.
8. **Test names are the spec.** `renumber › leaves inline-code [^1] alone` reads as a rule.
9. **Upstream comments in Chinese get translated or deleted when a file is touched.** Not
   retroactively.
10. **Terse docs, exact identifiers.** Same style rule as lore's `AGENTS.md`.

## 5. Module map and data flow

### 5.1 Footnote core (`src/footnotes/`)

`parse.ts` exports one function over a document's text (string or line array):

```
parseFootnotes(text) → {
  refs:  [{ key, line, col }],           // [^key] in body text, excluding code fences and inline code
  defs:  [{ key, startLine, endLine, body, citekey | null }],  // [^key]: body…  (multi-line aware)
  orphanRefs, orphanDefs                 // refs without def, defs without ref
}
```

Key charset: `[A-Za-z0-9_-]+`. Inline code spans and fenced blocks are skipped. `citekey` is
the leading `@token` of the body if present (lore's grammar).

`renumber.ts` takes `parseFootnotes` output and returns text edits as `{startLine, endLine,
newText}` triples. It renumbers keys in order of first reference, moves all definitions to the
end, preserves bodies byte-for-byte, and creates empty definitions for dangling refs. The
`extension.ts` save hook converts those triples to `vscode.TextEdit`.

`tree.ts` (TreeDataProvider), `hover.ts` (HoverProvider), `jump.ts` (command) all call
`parseFootnotes` on the active document and hold no state of their own. Refresh on
`onDidChangeTextDocument`, debounced 300 ms.

### 5.2 lore client (`src/lore/client.ts`)

- `StdioClientTransport` from `@modelcontextprotocol/sdk` spawning `lore serve` with
  `env.ZLIB_ROOT = setting loreWriter.libraryRoot` (default: empty → lore's own discovery).
- Lazy: first call connects. Failure shows one notification with a "How to install lore" link
  and leaves a red status-bar item. Retry on next call.
- Every tool call goes through `call<T>(name, args)` which unwraps lore's `{"error": …}`
  convention into a thrown `LoreError`. lore's per-tool timeout is 150 s; the client wraps calls
  in `withProgress` so the user sees a spinner.
- `types.ts` holds the four result shapes actually consumed. Copied from lore, not imported.

### 5.3 Citation workflows (`src/citations/`)

**insert.ts** — `loreWriter.insertCitation`:
1. Input box for the query.
2. `resolve_citation(text=query)` → show `candidate` + `alternatives` in a QuickPick
   (label = citekey, description = year + creators, detail = title).
   Last item: "Search full text for …" → `search(query, top_k=8)` → second QuickPick
   (label = citekey, detail = snippet).
3. On pick: `cite(ref=citekey, style="chicago-note")` → `{citation}`.
4. Edit: insert `[^N]` at cursor where N = highest existing numeric key + 1; append
   `[^N]: <citation>` after the last definition (or at end of file).
5. Save. Renumber-on-save normalises the order.

If the Vditor webview is the active editor, step 4 posts an `insertFootnote` message instead
and the webview performs the same two edits through Vditor's API. (Phase 3 delivers the text
editor path; the webview path is Phase 3b so the core ships first.)

**coverage.ts** — `loreWriter.checkCoverage`, manual command:
1. `parseFootnotes` → defs.
2. Linked defs (have `@citekey`): `get_item(citekey)` in sequence. Empty `{}` → Warning
   "unknown citekey".
3. Unlinked defs: `resolve_citation(text=body)`. Confidence `exact`/`high` → Information
   "unlinked note; lore suggests @citekey" with a code action that inserts the token.
   Otherwise → Warning "not found in library".
4. Structural: orphan refs and orphan defs → Warning, no lore call needed.
5. One `DiagnosticCollection` named `lore`. Cleared on document close.

**bibliography.ts** — `loreWriter.insertBibliography`: for each distinct citekey in defs,
`cite(citekey, "chicago-bib")`; sort; replace the sentinel-fenced block or append one. Same
sentinels as `lore bib --write`, so either tool can maintain it.

### 5.4 Terminology (`src/terms/`)

- `kwic.ts`: pure. `kwic(text, term, width=6)` → `[{line, before, match, after}]`, word-boundary
  and case-insensitive by default.
- `loreWriter.termOccurrences` (editor context menu on selection): runs `kwic` and prints to a
  read-only virtual document `lore-kwic:<term>` opened beside the editor. Lines are clickable
  via a `DocumentLinkProvider`. No webview.
- `dictionary.json`: `{ "canonical": ["variant", …] }`, e.g. `"ASCM": ["ASCM's", "ascm"]`.
  Keep it a flat map; a term with no variants is just a known-good word.
- `spellcheck.ts`: on document change (debounced 500 ms), flag tokens that fuzzy-match a
  canonical term (case-insensitive equal, or Levenshtein ≤ 1 for terms ≥ 4 chars) but are not
  exactly it. Diagnostic + code action "Replace with ASCM". Second `DiagnosticCollection`
  named `lore-terms`.

### 5.5 Editor (`src/editor/`, `webview/`)

Unchanged in behaviour from vscode-office. `docs/webview.md` records the message names:
extension → webview `open`, `update`, `theme`, and (new) `insertFootnote`, `scrollToFootnote`;
webview → extension `init`, `save`, `doSave`, `export`, `img`, `openLink`, `scroll`, `command`,
`editInVSCode`, `theme`, `saveOutline`, `developerTool`. The duplicate `developerTool`
registration in the current provider is dropped.

## 6. Contracts

### 6.1 lore MCP tools consumed (`docs/lore-contract.md` will hold the full copy)

| Tool | Args used | Fields read |
|---|---|---|
| `resolve_citation` | `text`, or `author`/`year`/`title` | `present`, `citekey`, `confidence`, `candidate`, `alternatives[].{citekey,title,year,creators}` |
| `search` | `query`, `top_k` | `results[].{citekey, snippet, score}` |
| `cite` | `ref`, `style` (`chicago-note` \| `chicago-bib`) | `citation` or `error` |
| `get_item` | `citekey` | `{}` vs non-empty; `title` for labels |

Source: `lore/src/lore/mcp_server.py` and `docs/technical/mcp.md` § Layering (signatures are
frozen contract on lore's side).

### 6.2 Footnote grammar

From `lore/docs/technical/articles.md` § Contract. Draft files need YAML frontmatter with
`title:` to be indexed by lore. Phase 6's `loreWriter.registerDraft` adds `title`, `slug`
and `tags` on request — never silently, and never rewriting keys already there
(`src/articles/frontmatter.ts`).

### 6.3 Library setup (user, once)

`~/Projects/lore-library/config.toml` has no `[articles]` section today; without
`roots = ["<your writing folder>"]`, `lore articles scan` and `lore index` never see the
drafts. Phase 6 maintains that array: `loreWriter.registerDraft` appends the open draft's
folder, one curated root at a time (DECISIONS 2026-09-01), because lore's scanner has no
ignore list. Hand-editing still works — the extension only appends. See README
§ *Registering drafts* and `docs/lore-contract.md` § CLI use.

## 7. Phases (all shipped 2026-09-01, one Opus subagent per phase, test-first)

**Phase 0 — Bootstrap** (issue: "Stand up lore-writer from the vscode-office keep-set")
1. In `~/Projects/vscode-office`: commit the footnote work on `feat/markdown-footnotes` and
   push, so it is recoverable. Delete the five scratch files at the repo root.
2. `git init` here; copy the keep-set (§3) into the layout (§4); write `NOTICE.md`.
3. `package.json` from scratch: D5 scripts, D7 ids, pruned dependencies, two custom editors.
4. `build.mjs`: esbuild `src/extension.ts` → `out/extension.js`, cjs, target node 20, bundle
   everything except `vscode`; copy `webview/`, `resources/` to `out/`.
5. `AGENTS.md`, `CLAUDE.md`, `docs/DECISIONS.md` (D1–D8), `docs/webview.md`, CI.
Acceptance: `npm run build && npm run package` yields a `.vsix`; installing it opens `.md` in
Vditor; edit → save round-trips; renumber-on-save still runs; PDF, HTML and docx export work.

**Phase 1 — Footnote core** (issue: "Shared footnote parser; renumber must skip inline code")
`parse.ts`, `renumber.ts` rewritten on top of it, Vitest suite converted from
`footnoteTest.ts`, plus regression fixtures: inline-code refs, `[^\]]+` regex text, multi-line
definitions, definitions inside fences, a body with a leading `@citekey`.
Acceptance: saving a copy of the original `design.md` changes nothing.

**Phase 2 — Footnote UX** (issue: "Footnote explorer, hover, jump")
`tree.ts`, `hover.ts`, `jump.ts`; jump works in both editors (`scrollToFootnote` message).
Acceptance: manual checklist in the PR body.

**Phase 3 — lore bridge + insert citation** (issue: "MCP client and insertCitation")
`lore/client.ts`, `types.ts`, `citations/insert.ts` (text-editor path), `docs/lore-contract.md`,
status-bar item, `loreWriter.libraryRoot` setting. Vitest covers the `{error}` unwrapping with a
fake transport.
Acceptance: pick a source, get `[^N]` + `[^N]: @citekey …` inserted, save renumbers.
**Phase 3b** — same command from inside the Vditor webview (`insertFootnote` message).

**Phase 4 — Coverage + bibliography** (issue: "checkCoverage diagnostics and insertBibliography")
`coverage.ts`, `bibliography.ts`, code action for unlinked notes.

**Phase 6 — Register drafts** (added after Phase 5): `loreWriter.registerDraft` adds frontmatter
(title, explicit unique slug, tags), appends the file's folder to `[articles] roots` in the library
config, and runs `lore articles scan`. First CLI shell-out (`src/articles/cli.ts`).

**Phase 7 — Tagging**: `loreWriter.tagItem` / `tagItemMine` (MCP `add_tag`/`remove_tag`),
`loreWriter.tagDraft`, `loreWriter.defaultDraftTags` (default `["mine"]`); convention in
`docs/DECISIONS.md`.

**Phase 5 — Terminology** (issue: "KWIC occurrences and defense-term spellcheck")
`kwic.ts`, `spellcheck.ts`, `dictionary.json` seeded with a first list from the user, context
menu entry.

## 8. USER answers (2026-09-01)

1. D3: `.md` opens in Vditor by default. Confirmed.
2. Phase 5 dictionary: USER will supply a term list; seed with the three terms named in
   `design.md` (ASCM, JFPS, PLA) until then.
3. docx export: keep it. Many readers still use Word.
