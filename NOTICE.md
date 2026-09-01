# Notice

Lore Writer contains code from **vscode-office** by cweijan, used under the MIT
License. See `LICENSE` for the full text.

- Upstream: https://github.com/cweijan/vscode-office
- Fork the code was taken from: `MCancian/vscode-office`, branch `feat/markdown-footnotes`
- Source commit: `21e73d9`

Copied and modified: the Vditor custom editor provider, the clipboard-image
paste handler, the markdown-it / puppeteer export pipeline (PDF, HTML, docx),
the footnote renumbering pass, and the Vditor webview assets under
`webview/` and `webview/vendor/`. Identifiers were renamed to `loreWriter.*`
per `docs/DECISIONS.md` D7.

`webview/vendor/` also contains prebuilt third-party bundles (Vditor, Lute,
KaTeX, highlight.js styles, Material icons) redistributed under their own
licenses.
