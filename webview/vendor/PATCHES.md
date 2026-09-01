# Hand edits carried in `vditor.js`

`webview/vendor/vditor.js` is not a stock upstream bundle. It carries eight hand
edits made in `cweijan/vscode-office` and its `MCancian` fork, recorded in
`docs/ARCHITECTURE.md` §1 row 11. Re-apply them if the bundle is ever upgraded.

The edits fall into three groups:

1. **Wider popover inputs.** The link/footnote popover input fields were
   widened so a full citation is visible while editing, instead of a few
   characters.
2. **Multi-line footnote box.** The footnote editing control accepts and
   displays multiple lines; the stock bundle uses a single-line input, which
   truncates Chicago-note bodies.
3. **No 24-character label truncation.** Upstream truncates popover labels to
   24 characters with an ellipsis. That truncation was removed so footnote keys
   and citation text are shown in full.

These were made by editing the minified file in place, so there is no patch
series to apply. Do not diff the bundle to recover them: re-derive the three
behaviours against the new upstream version instead.
