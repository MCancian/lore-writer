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
- **`lore`, installed with the `mcp` extra** (Phase 3 onward):
  `pip install 'lore[mcp]'`. The extension spawns `lore serve` on first use of a
  citation command; it is not started at VS Code startup.

## Library setup (once)

`lore` discovers your library from `ZLIB_ROOT` or by walking up for a
`config.toml`. Point the extension at it with the `loreWriter.libraryRoot`
setting (empty means "use lore's own discovery").

For `lore` to index your drafts, that library's `config.toml` needs an
`[articles]` section naming your writing folders — it has none by default:

```toml
[articles]
roots = ["/path/to/your/writing/folder"]
```

Then `lore articles scan` and `lore index` will see the drafts. Draft files need
YAML frontmatter with a `title:` to be indexed.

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
