# Lore Writer

A VS Code extension for writing defense-research prose in Markdown with Chicago
footnotes.

- **Editor** — Vditor WYSIWYG editing of `.md`, with footnote renumbering on save.
  The plain text editor is one keystroke away (`Ctrl+Alt+E`).
- **Export** — PDF, HTML and Word (`.docx`).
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

## Settings

All under `loreWriter.*`: `chromiumPath`, `pdfMarginTop`, `openOutline`,
`hideToolbar`, `previewCode`, `editorTheme`, `previewCodeHighlight.style`,
`previewCodeHighlight.showLineNumber`, `pasterImgPath`, `formatFootnotesOnSave`,
`editorLanguage`, `libraryRoot`.

## Development

See `AGENTS.md`. `./run_all_tests.sh` runs everything.
