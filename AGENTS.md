# lore-writer

A VS Code extension for writing defense-research prose in Markdown with Chicago
footnotes: a Vditor WYSIWYG editor, footnote tooling, and an MCP bridge to `lore`.
Status: all planned phases (0–7) shipped 2026-09-01; work since then is bugs and small features.

## One home per fact

| Fact | Home |
|---|---|
| How a subsystem works | `docs/ARCHITECTURE.md` (§5 module map, §6 contracts); live file layout = the table below |
| Standing decisions, newest first | `docs/DECISIONS.md` |
| Open work | GitHub issues (`gh issue list`); shipped phases and their scope: `docs/ARCHITECTURE.md` §7 |
| Extension ↔ webview messages | `docs/webview.md` |
| Footnote grammar (the only parser) | `src/footnotes/parse.ts`, `docs/ARCHITECTURE.md` §5.1 |
| lore MCP tools, citation and tag contract | `docs/lore-contract.md` |
| What must pass before "done" | `run_all_tests.sh` |
| Workflow, branches, commit trailers | `CLAUDE.md` |
| Upstream attribution | `NOTICE.md`, `LICENSE` |

## Layout

| Path | Holds |
|---|---|
| `src/extension.ts` | `activate()`: registrations only. Nothing else. |
| `src/common/` | `handler.ts` (webview message bus), `output.ts`, `fileUtil.ts`, `global.ts`, `util.ts` |
| `src/editor/` | `vditorEditor.ts` (custom editor), `webviewRequest.ts` (request/response over `Handler`), `clipboardImage.ts`, `holder.ts` |
| `src/export/` | `exportMarkdown.ts` + the markdown-it / puppeteer pipeline (PDF, HTML, docx) |
| `src/footnotes/` | `parse.ts` (the grammar, D2), `renumber.ts`, `model.ts` — all pure; `tree.ts`, `hover.ts`, `jump.ts`, `index.ts` (`registerFootnoteUx`) are the thin VS Code wiring |
| `src/lore/` | `client.ts` (`LoreClient`, pure, SDK behind the `LoreConnection` seam), `types.ts` (copied result shapes), `stdio.ts` (spawns `lore serve`), `status.ts` (status bar), `libraryRoot.ts` (library root for CLI calls: setting -> `ZLIB_ROOT` -> `~/.config/lore/root`; pure apart from `fs`/`os`), `tags.ts` (tag set arithmetic, pure), `report.ts` (one wording for a failed lore call), `tagItem.ts` (`loreWriter.tagItem`/`tagItemMine`), `index.ts` (`registerLore`) |
| `src/citations/` | `insertEdits.ts`, `coverageModel.ts`, `bibliographyText.ts`, `pickItems.ts` (pure); `pickItem.ts` (`pickLoreItem`, the shared input-box -> QuickPick item picker); `insert.ts` (`loreWriter.insertCitation`, text-editor path), `coverage.ts` (`loreWriter.checkCoverage`/`clearCoverage`, the `lore` DiagnosticCollection and its quick fix), `bibliography.ts` (`loreWriter.insertBibliography`), `index.ts` (`registerCitations`); `insert.ts` handles both editors (webview path via `webviewRequest.ts`) |
| `src/articles/` | `frontmatter.ts`, `tagsLine.ts` (merges frontmatter `tags:`), `slugs.ts`, `rootsToml.ts`, `scanOutput.ts` (pure); `cli.ts` (runs the `lore` CLI into the "lore" Output Channel), `tagDraft.ts` (the draft tag prompt), `register.ts` (`loreWriter.registerDraft`, `loreWriter.scanArticles`, `loreWriter.tagDraft`), `index.ts` (`registerArticles`) |
| `src/terms/` | `kwic.ts`, `dictionary.ts`/`.json` (pure); `occurrences.ts`, `spellcheck.ts`, `index.ts` (`registerTerms`) |
| `webview/` | `index.html`, `index.js`, `util.js`, `index.css`, `footnoteInsert.js`, `tableCurrency.js`, `commentPreview.js` (standalone comments in WYSIWYG), `lineMap.js` (rendered blocks -> source lines, pure), `lineNumbers.js` (draws them in the left padding, outside the editable DOM) — ours, editable |
| `webview/vendor/` | Prebuilt Vditor/Lute bundles. **Never open.** See its `README.md`, `PATCHES.md` |
| `resources/template/` | PDF/HTML export styling |
| `resources/clipboard/` | OS clipboard-image capture scripts |
| `test/` | Vitest, mirroring `src/`. `test/fixtures/*.md` hold regression documents |
| `docs/` | Architecture, decisions, contracts; `docs/history/` = the original USER sketch |

Build output goes to `out/` (`out/webview/`, `out/resources/` are copies). Never edit `out/`.

## Commands

```
npm run build     # esbuild src/extension.ts -> out/extension.js, copy webview/ resources/
npm test          # == ./run_all_tests.sh
npm run lint      # eslint src test
npm run package   # vsce package -> lore-writer-0.1.0.vsix
./run_all_tests.sh   # typecheck, lint, vitest, build, lore-integration, lore-cli in parallel, then build-output
```

`run_all_tests.sh` is the only test entry point. Every phase adds its checks
there. Logs land in `.test-logs/` (git-ignored). Its `lore-integration` job
spawns the real `lore serve`; it prints `SKIP` when `lore`, the library, or the
`mcp` extra is missing.

## Traps

- **Never read `webview/vendor/`.** `vditor.js` is 261 KB minified, `lute.min.js`
  is 2.9 MB. Grep excludes it or you lose the context window.
- **`package.json` command ids must match `src/extension.ts`.** Every
  `contributes.commands[].command` needs a `registerCommand('<id>'` and vice
  versa; same for `customEditors[].viewType`. `test/package-contract.test.ts`
  fails on drift — add both sides in one commit.
- **Asset paths are `out/`-relative at runtime.** The bundle is `out/extension.js`,
  so `__dirname` is `out/`; `resources/template` and `webview/vendor` are read
  from there, not from the repo root.
- **Pure core, thin shell.** Anything that parses or transforms text imports
  nothing from `vscode`, so Vitest can reach it. `renumber.ts` takes a
  `RenumberDocument` (`lineCount`, `lineAt(i).text`, `eol`), not a
  `vscode.TextDocument`; `extension.ts` does the conversion.
- **Bash calls cap at 10 minutes.** Background anything longer.
- **Always `git -C /var/home/qyfs/Projects/lore-writer …`.** Never `cd` inside a
  compound command. Subagents never push or merge; the orchestrating session merges to
  `main` and pushes to `origin` (github.com/MCancian/lore-writer) only when the USER asks.
- **Files stay under ~250 lines.** Split by responsibility before that, not after.

## Style

Terse. Exact paths and identifiers, no narration. Chinese comments in copied
upstream code get translated or deleted when the file is touched, not
retroactively. Test names are the spec: `renumber › leaves inline-code [^1] alone`.
