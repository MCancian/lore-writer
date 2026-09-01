import * as vscode from 'vscode';
import { VditorEditorProvider } from '../editor/vditorEditor';
import { FootnoteItem, firstRefFor, keyAtLine } from './model';
import { parseFootnotes } from './parse';
import { FootnoteTreeProvider } from './tree';

/** Reveal `line` of `uri`: text editor if one shows it, else Vditor, else open it. */
async function jumpToFootnote(vditor: VditorEditorProvider, uri: vscode.Uri, line: number) {
    if (!uri) return;
    const editor = vscode.window.visibleTextEditors
        .find(e => e.document.uri.toString() === uri.toString());
    if (editor) return revealLine(editor, line);

    const document = vscode.workspace.textDocuments
        .find(d => d.uri.toString() === uri.toString());
    if (document && vditor.panelFor(uri)) {
        const key = keyAtLine(parseFootnotes(document.getText()), line);
        if (key && vditor.scrollToFootnote(uri, key)) return;
    }

    const opened = document ?? await vscode.workspace.openTextDocument(uri);
    revealLine(await vscode.window.showTextDocument(opened), line);
}

function revealLine(editor: vscode.TextEditor, line: number) {
    const position = new vscode.Position(line, 0);
    editor.selection = new vscode.Selection(position, position);
    editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
}

/** Tree context menu passes the element; the palette/API path passes (uri, key). */
function resolveTarget(
    tree: FootnoteTreeProvider, first: vscode.Uri | FootnoteItem, second?: string,
): { uri: vscode.Uri; key: string } | undefined {
    if (first instanceof vscode.Uri) {
        return second ? { uri: first, key: second } : undefined;
    }
    const uri = tree.currentDocument()?.uri;
    return uri && first?.key ? { uri, key: first.key } : undefined;
}

export function registerFootnoteJump(
    context: vscode.ExtensionContext, vditor: VditorEditorProvider, tree: FootnoteTreeProvider,
) {
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'loreWriter.jumpToFootnote',
            (uri: vscode.Uri, line: number) => jumpToFootnote(vditor, uri, line),
        ),
        vscode.commands.registerCommand(
            'loreWriter.jumpToReference',
            async (first: vscode.Uri | FootnoteItem, second?: string) => {
                const target = resolveTarget(tree, first, second);
                if (!target) return;
                const document = vscode.workspace.textDocuments
                    .find(d => d.uri.toString() === target.uri.toString())
                    ?? await vscode.workspace.openTextDocument(target.uri);
                const ref = firstRefFor(parseFootnotes(document.getText()), target.key);
                if (!ref) {
                    vscode.window.showInformationMessage(`No reference to [^${target.key}].`);
                    return;
                }
                await jumpToFootnote(vditor, target.uri, ref.line);
            },
        ),
    );
}
