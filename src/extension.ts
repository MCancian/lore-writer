import * as vscode from 'vscode';
import { loadClipboardImage } from './editor/clipboardImage';
import { Holder } from './editor/holder';
import { VditorEditorProvider } from './editor/vditorEditor';
import { ExportType, exportMarkdown } from './export/exportMarkdown';
import { renumberFootnotes, RenumberDocument, TextEditLike } from './footnotes/renumber';
import { registerArticles } from './articles';
import { registerFootnoteUx } from './footnotes';
import { registerLore } from './lore';
import { registerTerms } from './terms';

export function activate(context: vscode.ExtensionContext) {
    const viewOption = {
        webviewOptions: { retainContextWhenHidden: true, enableFindWidget: true },
    };
    const vditor = new VditorEditorProvider(context);

    context.subscriptions.push(
        vscode.commands.registerCommand('loreWriter.switchEditor', (uri?: vscode.Uri) => switchEditor(uri)),
        vscode.commands.registerCommand('loreWriter.pasteImage', () => loadClipboardImage(context)),
        vscode.commands.registerCommand('loreWriter.renumberFootnotes', () => applyRenumber()),
        vscode.commands.registerCommand('loreWriter.exportPdf', (uri?: vscode.Uri) => runExport('pdf', uri)),
        vscode.commands.registerCommand('loreWriter.exportHtml', (uri?: vscode.Uri) => runExport('html', uri)),
        vscode.commands.registerCommand('loreWriter.exportDocx', (uri?: vscode.Uri) => runExport('docx', uri)),
        vscode.window.registerCustomEditorProvider('loreWriter.vditor', vditor, viewOption),
        vscode.window.registerCustomEditorProvider('loreWriter.vditor.optional', vditor, viewOption),
        vscode.workspace.onWillSaveTextDocument(event => {
            if (event.document.languageId !== 'markdown') return;
            if (!vscode.workspace.getConfiguration('loreWriter').get('formatFootnotesOnSave', true)) return;
            const edits = renumberEdits(event.document);
            if (edits.length > 0) event.waitUntil(Promise.resolve(edits));
        }),
    );
    registerFootnoteUx(context, vditor);
    registerTerms(context);
    registerLore(context);
    registerArticles(context);
}

export function deactivate() { }

function activeDocument(uri?: vscode.Uri): vscode.TextDocument | undefined {
    if (uri) {
        return vscode.workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
    }
    return vscode.window.activeTextEditor?.document ?? Holder.activeDocument ?? undefined;
}

function activeUri(uri?: vscode.Uri): vscode.Uri | undefined {
    return uri ?? activeDocument()?.uri;
}

function switchEditor(uri?: vscode.Uri) {
    const target = activeUri(uri);
    if (!target) return;
    // From the text editor go to Vditor; from Vditor go back to the text editor.
    const type = vscode.window.activeTextEditor ? 'loreWriter.vditor' : 'default';
    vscode.commands.executeCommand('vscode.openWith', target, type);
}

function runExport(type: ExportType, uri?: vscode.Uri) {
    const target = activeUri(uri);
    if (target) exportMarkdown(target, { type });
}

/** Bridge `vscode.TextDocument` to the pure renumber module and back. */
function renumberEdits(document: vscode.TextDocument): vscode.TextEdit[] {
    const doc: RenumberDocument = {
        lineCount: document.lineCount,
        lineAt: (i: number) => ({ text: document.lineAt(i).text }),
        eol: document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n',
    };
    return renumberFootnotes(doc).map(toTextEdit);
}

function toTextEdit(edit: TextEditLike): vscode.TextEdit {
    const range = new vscode.Range(
        edit.range.start.line, edit.range.start.character,
        edit.range.end.line, edit.range.end.character,
    );
    return new vscode.TextEdit(range, edit.newText);
}

function applyRenumber() {
    const document = activeDocument();
    if (!document) return;
    const edits = renumberEdits(document);
    if (edits.length === 0) return;
    const edit = new vscode.WorkspaceEdit();
    edit.set(document.uri, edits);
    vscode.workspace.applyEdit(edit);
}
