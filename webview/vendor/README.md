# Do not read these files

Prebuilt third-party bundles for the Vditor WYSIWYG editor. Everything here is
minified or generated; opening `vditor.js` (261 KB) or `lute.min.js` (2.9 MB)
burns a context window and teaches you nothing.

| Path | What |
|---|---|
| `vditor.js`, `vditor.css` | Vditor editor bundle (vscode-vditor 3.8.19 line) |
| `lute.min.js` | Lute, Vditor's GopherJS markdown engine |
| `dist/` | KaTeX, highlight.js and other assets Vditor loads at runtime |
| `css/` | Vditor base, editor and content themes |
| `icon/` | Material icon sprite |
| `lib/` | `vscode.js` (webview message bridge), `context_material.min.css` |

Editable code lives one level up: `webview/index.html`, `index.js`, `util.js`,
`index.css`. Change those.

`vditor.js` is **not** a clean upstream build; see `PATCHES.md`.
