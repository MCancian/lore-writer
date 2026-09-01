# Extension ↔ webview message protocol

One `postMessage` envelope in both directions: `{ type, content }`.

- Extension side: `src/common/handler.ts` — `Handler.bind()` wires
  `webview.onDidReceiveMessage` to an `EventEmitter`; `emit()` posts back.
  Only one listener per event name (re-registering replaces it).
- Webview side: `webview/vendor/lib/vscode.js` defines the global `handler`
  (`handler.on`, `handler.emit`). Do not read the rest of `vendor/`.

Handlers are registered in `src/editor/vditorEditor.ts` `handleMarkdown()`.
Line numbers below are current as of Phase 0.

## Extension → webview

| Message | Content | Sent from |
|---|---|---|
| `open` | `{ title, config, scrollTop, language, rootPath, content }` | `src/editor/vditorEditor.ts:71` — reply to `init`; received at `webview/index.js:17` |
| `update` | full markdown text | `src/editor/vditorEditor.ts:86` — the file changed outside the webview; received at `webview/index.js:81` |
| `theme` | theme name, e.g. `"Solarized"` | `src/editor/vditorEditor.ts:135`; received at `webview/index.js:20` |
| `requestValue` | `{ requestId }` — "send me the current markdown and caret" | `src/citations/insert.ts` `applyInsertInWebview()` via `request()`; received in `webview/index.js` `after()` |
| `insertFootnote` | `{ requestId, marker: "[^N]", definition: "[^N]: @citekey …", definitionInsertOffset: number \| null }` | same; the extension owns the footnote grammar (D2), the webview only places the text |
| `scrollToFootnote` | `{ key }` | `VditorEditorProvider.scrollToFootnote()` — `loreWriter.jumpToFootnote` targeting a Vditor panel; received at `webview/index.js:83`, scrolls via `scrollToFootnote()` in `webview/util.js` |

## Webview → extension

| Message | Content | Handled at | Emitted from |
|---|---|---|---|
| `init` | — | `src/editor/vditorEditor.ts:70` | `webview/index.js:96` (`.emit("init")`) |
| `save` | markdown text | `:113` | `webview/index.js:64` (Vditor `input`) |
| `doSave` | markdown text | `:118` | `webview/util.js:389` (Ctrl+S) |
| `export` | `{ type?: 'pdf'\|'html'\|'docx', withoutOutline? }` | `:124` | `webview/util.js:97` (context menu) |
| `img` | binary string of a pasted/dropped image | `:98` | `webview/index.js:73` (Vditor `upload.handler`) |
| `openLink` | url or file path | `:89` | `webview/util.js:218, 222, 227, 245` |
| `scroll` | `{ scrollTop }` | `:96` | `webview/util.js:237` |
| `command` | a VS Code command id to execute | `:87` | `webview/util.js:301` (`loreWriter.pasteImage`) |
| `editInVSCode` | `true` for the same column, falsy for beside | `:110` | `webview/util.js:79, 376` |
| `theme` | a QuickPick item, or undefined to prompt | `:127` | `webview/util.js:107, 114` |
| `saveOutline` | boolean | `:137` | `webview/util.js:269` |
| `developerTool` | — | `:139` | `webview/util.js:382` (F12) |
| `quickOpen` | — | `:108` | `webview/util.js:88` |
| `value` | `{ requestId, value, cursorOffset }` — reply to `requestValue`. `cursorOffset` is a character offset in `value`, or `null` when it cannot be mapped (always `null` today: Vditor's WYSIWYG DOM does not correspond to markdown offsets) | `src/editor/webviewRequest.ts` `request()` | `webview/index.js` `after()` |
| `inserted` | `{ requestId, ok, error? }` — reply to `insertFootnote` | same, 5 s timeout | `webview/index.js` `after()` |
| `externalUpdate` | `vscode.TextDocumentChangeEvent` | `:80` | internal: `Handler.bind` on `onDidChangeTextDocument` |

## Request/response

`src/editor/webviewRequest.ts` `request(open, type, payload, replyType, timeoutMs)`
stamps a `requestId` on the outgoing message and resolves with the `replyType`
message carrying the same id. `Handler.on` keeps one listener per event name, so
it registers a single listener per panel per reply type and dispatches by id —
two in-flight requests never unhook each other. A reply that does not arrive in
5 s rejects, and the caller shows the error.

Insert-citation round trip (`loreWriter.insertCitation` with a Vditor panel
focused): `requestValue` → `value` → the extension computes `[^N]` and the
definition line with `computeInsertEdits` → `insertFootnote` → the webview calls
`vditor.insertValue(marker)` at the caret, places the definition with
`applyDefinition()` from `webview/footnoteInsert.js`, `setValue`s the result and
emits `doSave` (the normal manual-save path, so renumber-on-save runs) → `inserted`.

`developerTool` is registered **once**; the duplicate registration that
`markdownEditorProvider.ts` carried upstream was dropped (ARCHITECTURE §5.5).

## Asset paths

`webview.html` is `webview/index.html` with `{{rootPath}}`, `{{baseUrl}}` and
`{{configs}}` substituted, then run through `Util.buildPath` which rewrites every
relative `src`/`href` to a webview URI under `out/webview`.

- `rootPath` → `out/webview/vendor` (Vditor's `_lutePath`, `extPath`, `css/`).
- `baseUrl` → the document's own folder, so relative image links resolve.
