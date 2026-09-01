# Decisions

Standing calls, newest first. Copied from `docs/ARCHITECTURE.md` §2 and §8.
Supersede one here and note the date; do not edit history in place.

## 2026-09-01 — Draft vs published is a container, not a tag (USER)

- **A draft is a registered Markdown article; a published piece is a PDF item in
  the library.** Nothing tags the difference — the container carries it.
- **One authorship tag, `mine`,** on every published item (an item tag) and on
  every draft (frontmatter `tags:`). `loreWriter.defaultDraftTags` holds it, and
  its first entry is what "Tag a lore Item as mine" applies.
- **Topic tags are one vocabulary** shared by items and drafts. The tag picker
  offers `list_tags()` — the item vocabulary — for both.
- **A draft may carry `published: <citekey>`** in its frontmatter once its PDF is
  in the library. lore ignores unknown frontmatter keys, so this costs nothing;
  the extension never writes or reads it today.
- **Known limitation: two tag stores.** lore keeps item tags in `item_tags` and
  article tags in the `articles.tags` column. `list_tags` and `items_by_tag`
  therefore see items only, so a tag lookup will not find a draft that carries
  the tag in its frontmatter. Fixing that is a lore change (D8), not ours.

## 2026-09-01 — Drafts are registered per file via `loreWriter.registerDraft`

Drafts are registered one at a time — a curated `[articles] roots` list and an
explicit `slug` — not by pointing lore at a broad folder.

- **Broad roots rejected because lore's scanner has no ignore list.**
  `scan_roots` walks each root with a bare `rglob("*.md")`
  (`lore/src/lore/articles/scan.py`), so `~/Projects` would descend into every
  `node_modules` and `.git`, and a Google Drive mount would be walked on every
  scan. The command appends the *draft's own folder*, `~`-shortened, and skips
  the write when a parent root already covers it.
- **The extension always writes an explicit `slug`.** lore defaults a missing
  slug to the filename stem and keeps only the first article per slug, so two
  `notes.md` in two roots silently collide. Uniqueness is checked against
  `lore articles list`; when that CLI cannot run the slug gets a 6-character
  hash of the absolute path instead, and the notification says so.
- **This is the extension's first CLI shell-out.** `articles scan`/`list` have
  no MCP tool, and the CLI works without the `mcp` extra `lore serve` needs.
  `src/lore/libraryRoot.ts` therefore resolves the root itself (setting →
  `ZLIB_ROOT` → `~/.config/lore/root`) rather than leaving discovery to lore.
- **`config.toml` is written only when the roots array actually changes**, and
  the edit is line-based, not a TOML round-trip, so every other byte survives.
  No backup is made; the exact line added is logged to the **lore** Output Channel.

## 2026-09-01 — Phase 3 implementation notes

- **The SDK sits behind a `LoreConnection` seam.** `src/lore/client.ts` imports
  nothing from `@modelcontextprotocol/sdk`; `src/lore/stdio.ts` is the only file
  that does. Reason: the unit tests must never spawn `lore`. `LoreClient` takes a
  `connect()` factory, so `test/lore/client.test.ts` injects `FakeLoreTransport`.
- **`lore serve` needs `mcp<2`.** The installed `lore` on this box (a uv tool at
  `~/.local/share/uv/tools/lore`) has neither `anyio` nor `mcp`, and `mcp` 2.x
  renamed `FastMCP` to `MCPServer`, which `lore/src/lore/mcp_server.py` does not
  know. Both cases exit the child immediately and surface as "MCP error -32000:
  Connection closed". Fixing lore is out of scope (D8); the README and
  `docs/lore-contract.md` state the pin, and `run_all_tests.sh`'s
  `lore-integration` job probes for it and prints SKIP.
- **`computeInsertEdits` returns offsets in the original document.** Both
  insertions go into one `WorkspaceEdit`, which applies them at original
  positions, so the marker and the definition cannot shift each other.

## 2026-09-01 — Phase 1 implementation notes

- **`renumberFootnotes` emits one line-range replacement, not a pile of edits.**
  The shape (`TextEditLike`) is unchanged, so `extension.ts` needs no change,
  but the semantics are: Phase 1 renders the whole desired document, trims the
  common prefix and suffix, and returns at most one edit replacing the differing
  line range. Reason: idempotence is then structural — canonical text renders to
  itself and yields zero edits — instead of an emergent property of a dozen
  interacting replace/delete/insert edits. Cost: an edit near the top of a file
  spans to the footnote block at the bottom.
- **`renumber › leaves inline-code [^1] alone` no longer asserts byte equality.**
  `test/fixtures/design-mangled.md` ends with two stray empty definitions sitting
  directly under a paragraph line; the canonical definition block wants a blank
  line before it, so one edit survives. The test now asserts the body is
  unchanged and the tail is exactly those two definitions. The zero-edit
  acceptance from ARCHITECTURE §7 Phase 1 lives in the new
  `test/fixtures/design-original.md` instead.
- **Definition bodies are preserved verbatim, including the space after the
  colon.** The fork forced `[^n]: `; Phase 1 copies the original bytes, since
  normalising it would make renumber non-idempotent on hand-written files.

## 2026-09-01 — USER answers

- `.md` opens in **Vditor** by default. Confirmed (D3).
- Phase 5 dictionary: the USER will supply a term list. Seed with the three
  terms named in `design.md` (ASCM, JFPS, PLA) until then.
- **docx export is kept.** Many readers still use Word.

## 2026-09-01 — D1–D8

- **D8 — lore stays untouched.** Everything needed exists in its MCP surface
  today. If a gap appears, it is an additive `ops/` function plus adapter in
  lore, filed there as an issue.
- **D7 — Setting names under `loreWriter.*`; command ids `loreWriter.<verb>`.**
  Drop every `vscode-office.*` and `office.*` id. Users of the old extension are
  not a migration concern.
- **D6a — Test-driven, one runner.** Every phase writes failing tests first,
  then code. All checks run through `run_all_tests.sh` (typecheck, lint, Vitest,
  build smoke) in parallel with one combined exit code. Each phase extends that
  script rather than adding a second entry point.
- **D6 — Vitest for pure modules; no VS Code integration harness yet.** The
  parser, renumber, KWIC and dictionary code have no editor dependency. Wiring
  code stays thin enough to check by hand. Add `@vscode/test-electron` only if a
  wiring bug bites twice.
- **D5 — esbuild only, four scripts.** `build`, `test`, `lint`, `package`. Vite
  and React go. Webview files are static and copied as-is. Export keeps all
  three targets (PDF, HTML, docx).
- **D4 — lore's footnote grammar is the contract.** `[^n]: @citekey Rest of note.`
  Nothing in this extension parses citation text; formatting is lore's job. The
  bibliography fence `<!-- lore:bibliography:start -->` … `:end` is also lore's.
- **D3 — Two editors, one document.** `.md` opens in Vditor by default. The
  source text editor remains one command away (`loreWriter.switchEditor`, was
  `office.markdown.switch`). Sidebar tree and Problems panel are
  editor-agnostic. Hover and squiggles are text-view only. Flipping the default
  later is one `priority` field in `package.json`.
- **D2 — One shared footnote parser.** `src/footnotes/parse.ts` is the only code
  that knows the footnote grammar. Renumber, tree, hover, coverage and
  bibliography all consume its output. Zero `vscode` imports, so it is
  unit-testable without an editor. (Phase 1 delivers it; Phase 0's
  `renumber.ts` still carries the fork's ad-hoc regexes.)
- **D1 — Fresh repository, not a clone.** Copy the keep-set from the
  vscode-office checkout into a new `git init`. Record the upstream commit and
  MIT notice in `NOTICE.md`. Reason: 13 MB of history and blame for spreadsheet
  and zip viewers only misleads agents, and no upstream merge is ever wanted.
  Cost: `git blame` on the copied files starts today.

## 2026-09-01 — Phase 0 implementation notes

- **`markdown-it-mermaid` dropped** for `src/export/ext/markdown-it-mermaid.js`.
  The package pulls in d3 and the full mermaid browser bundle, which read
  `window` at module load and crash the extension host when bundled to CJS.
  The local plugin emits the same `<div class="mermaid">` and the same mermaid
  CDN script is still injected, so export output is unchanged.
