import * as vscode from 'vscode';
import { parseFootnotes } from '../footnotes/parse';
import { LoreClient, LoreError } from '../lore/client';
import { CiteResult } from '../lore/types';
import { insertBibliography } from './bibliographyText';

const NOT_TEXT_EDITOR =
    'Open in the source editor (Ctrl+Alt+E) to insert a bibliography';

/** `loreWriter.insertBibliography` (ARCHITECTURE §5.3). Text-editor path only. */
export function registerBibliography(context: vscode.ExtensionContext, client: LoreClient) {
    context.subscriptions.push(
        vscode.commands.registerCommand('loreWriter.insertBibliography', () => runBibliography(client)),
    );
}

async function runBibliography(client: LoreClient) {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'markdown') {
        vscode.window.showWarningMessage(NOT_TEXT_EDITOR);
        return;
    }
    const document = editor.document;
    const text = document.getText();

    const citekeys = [...new Set(
        parseFootnotes(text).defs.map(d => d.citekey).filter((k): k is string => !!k),
    )].sort();
    if (citekeys.length === 0) {
        vscode.window.showInformationMessage('No linked footnotes (@citekey) to build a bibliography from.');
        return;
    }

    const entries: string[] = [];
    const failed: string[] = [];
    const cancelled = await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: 'Building the bibliography from lore',
            cancellable: true,
        },
        async (progress, token) => {
            for (let i = 0; i < citekeys.length; i++) {
                if (token.isCancellationRequested) return true;
                const ref = citekeys[i];
                progress.report({ message: `${i + 1} / ${citekeys.length}`, increment: 100 / citekeys.length });
                try {
                    const result = await client.call<CiteResult>('cite', { ref, style: 'chicago-bib' });
                    if (result.citation) entries.push(result.citation); else failed.push(ref);
                } catch (error) {
                    if (error instanceof LoreError) failed.push(ref); else throw error;
                }
            }
            return token.isCancellationRequested;
        },
    ).then(value => value, error => {
        reportLoreError(error);
        return true;
    });
    if (cancelled) return;

    if (failed.length > 0) {
        vscode.window.showWarningMessage(
            `lore could not format ${failed.length} citekey(s), skipped: ${failed.map(k => `@${k}`).join(', ')}`);
    }

    const updated = insertBibliography(text, entries);
    if (updated === text) {
        vscode.window.showInformationMessage('Bibliography is already up to date.');
        return;
    }

    const whole = new vscode.Range(
        document.positionAt(0), document.positionAt(text.length));
    const edit = new vscode.WorkspaceEdit();
    edit.replace(document.uri, whole, updated);
    if (!(await vscode.workspace.applyEdit(edit))) {
        vscode.window.showErrorMessage('lore-writer could not update the bibliography.');
        return;
    }
    vscode.window.showInformationMessage(`Bibliography updated: ${entries.length} entr(ies).`);
}

function reportLoreError(error: unknown) {
    const message = error instanceof LoreError
        ? `lore ${error.tool}: ${error.message}`
        : `lore: ${error instanceof Error ? error.message : String(error)}`;
    vscode.window.showErrorMessage(message);
}
