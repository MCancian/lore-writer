# lore-writer: Design Document (original USER sketch, August 2026)

> Historical. Superseded by `docs/ARCHITECTURE.md` on 2026-09-01; §1 there lists where this
> sketch and the code differ. Kept verbatim, including the two stray footnote definitions at
> the bottom that the old renumber-on-save pass added (now `test/fixtures/design-mangled.md`).

`lore-writer` is a highly specialized, stripped-down fork of `vscode-office` tailored for defense research and academic writing. It removes all generic file viewers in favor of a focused, WYSIWYG Markdown editor (Vditor) that is deeply integrated with a local `lore` MCP server for citation management, footnote handling, and terminology checking.

---

## 1. Architecture Overview

- **Core UI**: Vditor WYSIWYG Markdown editor running in a VS Code Webview (`MarkdownEditorProvider`).
- **Data Source**: Local Markdown files on disk.
- **Agentic Backend**: Connects to the local `lore` MCP server (via `stdio` or HTTP) to execute searches, resolve citations, and format Chicago-style footnotes.
- **VS Code Native UI**: Replaces custom React/Ant-Design sidebars with native VS Code `TreeDataProvider` (for footnotes), `HoverProvider` (for inline review), and `DiagnosticCollection` (for coverage).

## 2. Trimming the Fat (Removals)

The first step of the fork is aggressive pruning. You MUST execute the following deletions exactly:

### A. Delete Directories & Files

Delete these entirely (using `rm -rf`):

- `src/react/` (the entire React/Ant-Design frontend bundle)
- `src/bundle/` (the HTTP extension bundle)
- `src/provider/javaDecompilerProvider.ts`
- `src/provider/officeViewerProvider.ts`
- `src/provider/handlers/`
- `src/provider/compress/`
- `src/service/htmlService.ts`
- `src/service/zip/`

### B. Clean up `src/extension.ts`

In `src/extension.ts`, remove the following:

- Imports for `JavaDecompilerProvider`, `OfficeViewerProvider`, `HtmlService`, `ReactApp`, and `httpExt` (lines 2, 4, 5, 9, 10).
- The `activeHTTP(context)` call (line 14) and the `activeHTTP` function definition (lines 48-54).
- The `ReactApp.init(context)` call (line 17).
- Instantiations of `viewerInstance` (line 19).
- The command registrations for `office.html.preview` (line 26) and `decompile_java` (line 27).
- The spread operator registering the office custom editors: `...viewerInstance.bindCustomEditors(viewOption)` (line 30).

### C. Clean up `package.json`

Remove the following bloat from `package.json`:

- **Dependencies**: Remove `react`, `react-dom`, `antd`, `@ant-design/icons`, `x-data-spreadsheet`, `xlsx`, `docx-preview`, `adm-zip`, `node-unrar-js`, `file-type`, `cheerio`.
- **Custom Editors (`contributes.customEditors`)**: Remove the entries for `"cweijan.officeViewer"`, `"cweijan.imageViewer"`, `"cweijan.htmlViewer"`, and `"cweijan.classViewer"`. Keep ONLY `"cweijan.markdownViewer"` and `"cweijan.markdownViewer.optional"`.
- **Commands (`contributes.commands`)**: Remove `"office.html.preview"`, `"vscode-office.save-response-body"`, and `"vscode-office.copy-response-body"`.

## 3. Core Components (Retained)

1. **Vditor Integration (`MarkdownEditorProvider.ts`)**:
   - Injects `resource/vditor/index.html` into a `vscode.WebviewPanel`.
   - Handles `handler.on("save", ...)` and two-way sync between the Webview and VS Code's `TextDocument`.
2. **Footnote Renumbering (`MarkdownService.ts`)**:
   - The newly fixed `getRenumberFootnotesEdits` runs on `onWillSaveTextDocument`.
   - Safely parses and renumbers `[^1]` keys sequentially without duplicating them or destroying multi-line notes.
3. **PDF Export**:
   - Retain the Puppeteer-based `MarkdownService.exportMarkdown` pipeline.

## 4. New Features & Implementation Details

### A. Lore MCP Client

- **Implementation**: Add an MCP client (using `@modelcontextprotocol/sdk`) to `extension.ts` that connects to `lore serve` running locally.
- **Lifecycle**: Client connects on extension activation. Gracefully degrade or prompt the user to run `lore serve` if connection fails.

### B. Citation Workflow (`lore-writer.insertCitation`)

- **Trigger**: Command palette or keyboard shortcut (e.g., `Ctrl+Shift+C`).
- **Flow**:
  1. Opens a `vscode.window.showInputBox` for the query.
  2. Calls Lore MCP `search` tool with the query.
  3. Displays results in a `vscode.window.showQuickPick`.
  4. Upon selection, calls Lore MCP `cite` tool (requesting Chicago note style).
  5. Edits the active `TextDocument`:
     - Inserts the next available `[^1]` at the cursor.
     - Appends `[^1]: [Formatted Citation Text]` to the bottom of the document.
  6. Triggers a save (which automatically runs the sequential renumbering pass).

### C. Footnote Explorer (`FootnoteTreeProvider`)

- **UI**: A native VS Code `TreeView` registered in the `explorer` view container.
- **Logic**:
  - Listens to `vscode.workspace.onDidChangeTextDocument`.
  - Parses the current Markdown file for `^\[\^([^2]]+)\]:(.*)` regex.
  - Populates a tree list of footnotes.
- **Interaction**: Clicking a tree item executes a command that jumps the editor cursor to the line number of that footnote definition.

### D. Inline Footnote Review (Hover Provider)

- **UI**: Standard `vscode.HoverProvider` registered for `markdown` language.
- **Logic**:
  - When hovering over a regex match of `\[\^(\d+)\]` in body text.
  - Scans the document for the corresponding definition.
  - Returns a `vscode.Hover` containing the parsed markdown text of the footnote definition.

### E. Citation Coverage Diagnostics (`lore-writer.checkCoverage`)

- **Trigger**: Manual command (to avoid spamming the MCP server on every keystroke).
- **Flow**:
  1. Extracts all footnote definitions from the document.
  2. Iterates through them, calling the Lore MCP `resolve_citation` tool.
  3. Maps unresolved or missing citations to VS Code `Diagnostics` (yellow squiggly lines) highlighting the footnote definition.

### F. Terminology Checker (`lore-writer.termOccurrences`)

- **Trigger**: Highlight a term -> Right-click -> "Check Terminology Occurrences".
- **UI**: Opens a `vscode.WebviewPanel` (or output channel/search panel) displaying every usage of the term in the draft, with a few words of context on either side (KWIC - Key Word In Context).
- **Domain Spell Check**: Introduce a static JSON dictionary of defense/military terminology (e.g., ASCM, JFPS, PLA). Register a `DiagnosticProvider` that highlights misspellings of these specific terms in the active document.

## 5. Development Phases

**Phase 1: Strip and Stabilize**

- Rip out all non-Markdown viewers and React bundles.
- Ensure the Vditor Markdown editor still compiles, loads, saves, and accurately renumbers footnotes on save.

**Phase 2: Footnote UX**

- Implement `FootnoteTreeProvider` (Explorer sidebar).
- Implement Markdown `HoverProvider` for inline footnote previews.

**Phase 3: Lore Integration**

- Integrate `@modelcontextprotocol/sdk`.
- Build the `lore-writer.insertCitation` QuickPick workflow.

**Phase 4: Advanced Tooling**

- Implement Coverage Diagnostics via MCP.
- Implement the Terminology Checker and defense-specific spell check dictionary.
[^1]: 

[^2]: 
