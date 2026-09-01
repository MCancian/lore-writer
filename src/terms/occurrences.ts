import * as vscode from 'vscode';
import { kwic, KwicHit } from './kwic';

export const KWIC_SCHEME = 'lore-kwic';

interface Report {
    text: string;
    /** Source line for each rendered line index, or undefined for the header. */
    targets: (number | undefined)[];
    source: vscode.Uri;
}

const reports = new Map<string, Report>();

/** `L12: …before **match** after…` */
function renderHit(hit: KwicHit): string {
    const before = hit.before ? `…${hit.before} ` : '';
    const after = hit.after ? ` ${hit.after}…` : '';
    return `L${hit.line + 1}: ${before}**${hit.match}**${after}`;
}

function render(term: string, hits: KwicHit[], source: vscode.Uri): Report {
    const name = source.path.split('/').pop() ?? source.path;
    const header = `${hits.length} occurrence${hits.length === 1 ? '' : 's'} of "${term}" in ${name}`;
    const lines = [header, ''];
    const targets: (number | undefined)[] = [undefined, undefined];
    for (const hit of hits) {
        lines.push(renderHit(hit));
        targets.push(hit.line);
    }
    return { text: lines.join('\n') + '\n', targets, source };
}

/** The selection, or the word under the cursor. */
function termAt(editor: vscode.TextEditor): string {
    if (!editor.selection.isEmpty) return editor.document.getText(editor.selection).trim();
    const range = editor.document.getWordRangeAtPosition(editor.selection.active);
    return range ? editor.document.getText(range) : '';
}

export async function showOccurrences() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const term = termAt(editor);
    if (!term) {
        vscode.window.showInformationMessage('Lore Writer: select a term first.');
        return;
    }
    const uri = vscode.Uri.from({
        scheme: KWIC_SCHEME,
        path: `KWIC: ${term}`,
        query: editor.document.uri.toString(),
    });
    reports.set(uri.toString(), render(term, kwic(editor.document.getText(), term), editor.document.uri));
    const doc = await vscode.workspace.openTextDocument(uri);
    // Re-open forces a refresh when the same term is checked twice.
    contentChanged.fire(uri);
    await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.Beside, preview: false });
}

const contentChanged = new vscode.EventEmitter<vscode.Uri>();

const contentProvider: vscode.TextDocumentContentProvider = {
    onDidChange: contentChanged.event,
    provideTextDocumentContent: uri => reports.get(uri.toString())?.text ?? '',
};

const linkProvider: vscode.DocumentLinkProvider = {
    provideDocumentLinks(document) {
        const report = reports.get(document.uri.toString());
        if (!report) return [];
        const links: vscode.DocumentLink[] = [];
        for (let i = 0; i < document.lineCount; i++) {
            const line = report.targets[i];
            if (line === undefined) continue;
            const label = /^L\d+/.exec(document.lineAt(i).text);
            if (!label) continue;
            const range = new vscode.Range(i, 0, i, label[0].length);
            links.push(new vscode.DocumentLink(range, report.source.with({ fragment: `L${line + 1}` })));
        }
        return links;
    },
};

export function registerOccurrences(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        contentChanged,
        vscode.workspace.registerTextDocumentContentProvider(KWIC_SCHEME, contentProvider),
        vscode.languages.registerDocumentLinkProvider({ scheme: KWIC_SCHEME }, linkProvider),
        vscode.commands.registerCommand('loreWriter.termOccurrences', () => showOccurrences()),
    );
}
