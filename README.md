# Lore Writer

A VS Code extension for writing defense-research prose in Markdown with Chicago
footnotes.

- **Editor** — Vditor WYSIWYG editing of `.md`, with footnote renumbering on save.
  The plain text editor is one keystroke away (`Ctrl+Alt+E`).
- **Export** — PDF, HTML and Word (`.docx`).
- **Terminology** — keyword-in-context occurrence lists and near-miss spelling
  warnings for your defense terms.
- **lore bridge** *(Phase 3)* — search your library, insert formatted citations,
  and check that every footnote resolves.

Built on [cweijan/vscode-office](https://github.com/cweijan/vscode-office) (MIT).
See `NOTICE.md`.

## Install

There is no Marketplace release. Build and install the `.vsix`:

```bash
npm ci
npm run package                       # -> lore-writer-0.1.0.vsix
code --install-extension lore-writer-0.1.0.vsix
```

## Prerequisites

- **VS Code 1.90** or newer.
- **Chromium, Chrome or Edge** for PDF export. Set `loreWriter.chromiumPath` if
  it is not in a standard location. HTML and docx export need nothing extra.
- **`lore`, installed with the `mcp` extra**: `pip install 'lore[mcp]' 'mcp<2'`
  (`lore serve` uses FastMCP, which the `mcp` 2.x SDK renamed). The extension
  spawns `lore serve` on first use of a citation command; it is not started at
  VS Code startup.

## Library setup (once)

`lore` discovers your library from `ZLIB_ROOT` or by walking up for a
`config.toml`. Point the extension at it with the `loreWriter.libraryRoot`
setting (empty means "use lore's own discovery").

`lore` indexes drafts only from folders listed in that library's `config.toml`
under `[articles] roots`, and it has none by default. You do not have to edit it
by hand — see *Registering drafts* below. (Editing `[articles] roots` yourself
still works; the extension only ever appends to that array.)

## Registering drafts

Drafts stay where you keep them. **Lore Writer: Register this Draft with lore**
(editor context menu on a markdown file, or the command palette) does everything
`lore` needs for the open draft:

1. Adds YAML frontmatter if it is missing — `title` (the first `# ` heading, else
   the filename), `slug` and an empty `tags` list. Frontmatter you already have is
   never rewritten or reordered; only missing keys are appended.
2. Picks a `slug` no registered article uses. `lore` defaults a missing slug to
   the filename stem and keeps the first article per slug, so two `notes.md` in
   two folders would silently collide; an explicit slug avoids that.
3. Appends the draft's **folder** to `[articles] roots`, written as `~/…` when it
   is under your home directory. If a parent folder is already listed, nothing is
   written and the notification says which root covers it.
4. Runs `lore articles scan` and reports the linked/unlinked line.

Roots are curated one folder at a time on purpose: `lore`'s scanner walks each
root with a plain recursive `*.md` glob and has no ignore list, so a broad root
would descend into `node_modules`, `.git` and cloud mounts.

**Lore Writer: Rescan Drafts with lore** re-runs `lore articles scan` on its own
after you have edited several drafts. Both commands log the exact command line,
the `config.toml` line they added, and `lore`'s full output to the **lore** Output
Channel. Neither needs the `mcp` extra — they call the `lore` CLI, not `lore serve`.

Run `lore index` afterwards to embed the drafts; the reindex is hash-gated, so
only changed drafts are re-embedded.

## Footnote grammar

`lore`'s contract, which this extension preserves and never rewrites:

```
Some claim.[^1]

[^1]: @citekey Author, *Title* (Place: Publisher, 2024), 12.
```

The `@citekey` must be the first token of the definition body; that is how
`lore` turns drafts into citation-graph edges.

## Footnotes

The **Footnotes** view in the Explorer lists every definition in the current
markdown document in document order, labelled with the first 80 characters of
its body (the leading `@citekey` is kept). References with no definition are
listed last with a warning icon and "(no definition)". Click an item to jump to
its definition; the context menu has **Go to First Reference**. The title bar
`$(refresh)` button re-reads the document.

Jumping works in both editors: if the file is open in a text editor the cursor
moves to the line, and if it is open in the Vditor webview the view scrolls to
the rendered definition.

Hovering a `[^key]` marker shows the definition body, and hovering a definition
shows how many references point at it. **Hover only appears in the source text
editor** — a webview custom editor never renders native hovers (D3). Use
`Ctrl+Alt+E` (Switch Markdown Editor) to get there.

## Citations

**Lore Writer: Insert Citation from lore** (`Ctrl+Alt+C` / `Cmd+Alt+C` in a
markdown file) asks for an author, title, year or topic, resolves it against your
`lore` library, and inserts both halves of the footnote: `[^N]` at the cursor and
`[^N]: @citekey Formatted citation.` in the definition block. `N` is the highest
existing numeric key plus one; the file is saved afterwards, so renumber-on-save
puts everything back in document order.

It works in both editors. In the Vditor WYSIWYG editor the marker goes in at the
caret and the definition is appended at the end of the file; the save that
follows renumbers and reorders the notes.

The picker lists `lore`'s catalog matches first (citekey, year and authors, with
the title as the detail line). Its last entry, **Search full text for "…"**,
falls back to embedding search — useful when you remember a phrase rather than a
source, and the only step that needs `lore`'s embedding backend to be up.

Point the extension at your library with `loreWriter.libraryRoot` (empty means
"use `lore`'s own discovery"). It spawns `lore serve` lazily, on the first
citation command; the `$(book) lore` status-bar item on the right shows the
connection state and turns red on failure — click it, or run **Lore Writer: lore
Connection Status**, to see the error and reconnect. `lore serve` needs the `mcp`
extra pinned below 2: `pip install 'lore[mcp]' 'mcp<2'`.

Drafts must be registered before `lore` sees them — run **Register this Draft
with lore** once per draft folder (see *Registering drafts* above).

Inside the Vditor editor the command asks you to switch to the source editor
(`Ctrl+Alt+E`) first; the in-webview path is Phase 3b.

## Coverage and bibliography

**Lore Writer: Check Citation Coverage with lore** (editor context menu on a
markdown file) walks every footnote definition once and reports into the Problems
panel under the `lore` source:

- a linked note (`@citekey`) whose citekey `lore` does not have →
  *"lore has no item '@citekey'"*;
- an unlinked note that `resolve_citation` matches with `exact` or `high`
  confidence → an information hint *"Unlinked note; lore suggests @citekey"*,
  with a **Link to @citekey** quick fix that writes the token in;
- any other unlinked note → *"Note is not linked to a lore item"*;
- structural problems that need no `lore` call at all — a `[^key]` with no
  definition, a definition never referenced, an empty footnote.

Lookups run one at a time with a cancellable progress notification. Diagnostics
are replaced on the next run, dropped when the document closes, and **Lore
Writer: Clear Citation Coverage Diagnostics** clears them all.

**Lore Writer: Insert or Update Bibliography from lore** formats every distinct
citekey in the document with `cite(style="chicago-bib")`, sorts the entries, and
writes them between `lore`'s own sentinels:

```markdown
<!-- lore:bibliography:start (DO NOT EDIT INSIDE THIS BLOCK) -->
Adams, John. *Alpha*. Press, 2001.
<!-- lore:bibliography:end -->
```

They are the same sentinels `lore bib --write` uses, so either tool can maintain
the block; prose outside it is never touched and re-running with the same sources
changes nothing. Citekeys `lore` cannot format are listed in one warning and
skipped. This command is text-editor only — inside Vditor it asks you to switch
with `Ctrl+Alt+E`.

## Terminology

Select a term and run **Lore Writer: Check Terminology Occurrences** (also on the
editor context menu). Every occurrence opens beside the editor in a read-only
`KWIC: <term>` document, one hit per line with six words of context each side;
click the `L<n>` prefix to jump to the source line.

While you edit markdown, tokens that near-miss a canonical term in
`src/terms/dictionary.json` — a wrong case (`ascm`), a listed variant (`ASCMs`),
or a one-character typo in a term of four characters or more (`ASCN`) — raise a
`lore-terms` warning with a "Replace with ASCM" quick fix. Code blocks and
inline code are skipped. Edit `dictionary.json` to add your own terms; it is a
flat map of canonical spelling to known wrong spellings. Set
`loreWriter.termCheck` to `false` to turn the warnings off.

## Settings

All under `loreWriter.*`: `chromiumPath`, `pdfMarginTop`, `openOutline`,
`hideToolbar`, `previewCode`, `editorTheme`, `previewCodeHighlight.style`,
`previewCodeHighlight.showLineNumber`, `pasterImgPath`, `formatFootnotesOnSave`,
`editorLanguage`, `libraryRoot`, `termCheck`.

## Development

See `AGENTS.md`. `./run_all_tests.sh` runs everything.
