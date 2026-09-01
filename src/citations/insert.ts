import * as vscode from 'vscode';
import { LoreClient } from '../lore/client';
import { CiteResult } from '../lore/types';
import { reportLoreError } from '../lore/report';
import { computeInsertEdits } from './insertEdits';
import { OpenPanel, VditorEditorProvider } from '../editor/vditorEditor';
import { RequestId, request } from '../editor/webviewRequest';
import { pickLoreItem, progress } from './pickItem';

const NO_MARKDOWN = 'Open a markdown file to insert a citation';

interface ValueReply extends RequestId {
    value: string;
    /** Caret offset in the markdown value, or null when Vditor cannot map it. */
    cursorOffset: number | null;
}

interface InsertedReply extends RequestId {
    ok: boolean;
    error?: string;
}

/** `loreWriter.insertCitation` — text-editor path (ARCHITECTURE §5.3; webview is Phase 3b). */
export async function insertCitation(client: LoreClient) {
    let picked;
    try {
        picked = await pickLoreItem(client, { title: 'Insert Citation from lore' });
    } catch (error) {
        return reportLoreError(error);
    }
    if (!picked) return;
    const citekey = picked.citekey;

    const editor = vscode.window.activeTextEditor?.document.languageId === 'markdown'
        ? vscode.window.activeTextEditor
        : undefined;
    const open = editor ? undefined : VditorEditorProvider.activeOpenPanel();
    if (!editor && !open) {
        vscode.window.showWarningMessage(NO_MARKDOWN);
        return;
    }

    let citation: string;
    try {
        const result = await progress(`Formatting ${citekey}…`, () =>
            client.call<CiteResult>('cite', { ref: citekey, style: 'chicago-note' }));
        citation = result.citation;
    } catch (error) {
        return reportLoreError(error);
    }
    if (!citation) {
        vscode.window.showWarningMessage(`lore returned no citation for ${citekey}.`);
        return;
    }

    if (editor) await applyInsert(editor, citation);
    else await applyInsertInWebview(open!, citation);
}

/**
 * Vditor path (Phase 3b, docs/webview.md). The footnote grammar stays here: the
 * webview is told the exact marker and definition text to place.
 */
export async function applyInsertInWebview(open: OpenPanel, citation: string) {
    let reply: ValueReply;
    try {
        reply = await request<ValueReply>(open, 'requestValue', {}, 'value');
    } catch (error) {
        vscode.window.showErrorMessage(`${error instanceof Error ? error.message : error}`);
        return;
    }

    const value = reply.value ?? '';
    const caret = typeof reply.cursorOffset === 'number' ? reply.cursorOffset : null;
    const { marker, definition } = computeInsertEdits(value, caret ?? value.length, citation);

    // Without a caret offset the webview places the marker itself, so a
    // definition offset computed against the pre-marker value would be stale.
    const definitionInsertOffset = caret === null ? null : definition.offset;

    let inserted: InsertedReply;
    try {
        inserted = await request<InsertedReply>(open, 'insertFootnote', {
            marker: marker.text,
            definition: definition.text.trim(),
            definitionInsertOffset,
        }, 'inserted');
    } catch (error) {
        vscode.window.showErrorMessage(`${error instanceof Error ? error.message : error}`);
        return;
    }
    if (!inserted.ok) {
        vscode.window.showErrorMessage(
            `lore-writer could not insert the citation: ${inserted.error ?? 'unknown error'}`);
        return;
    }
    await open.document.save();
}

/** Two insertions in one WorkspaceEdit, then save so renumber-on-save runs. */
export async function applyInsert(editor: vscode.TextEditor, citation: string) {
    const document = editor.document;
    const text = document.getText();
    const cursor = document.offsetAt(editor.selection.active);
    const { marker, definition } = computeInsertEdits(text, cursor, citation);

    const edit = new vscode.WorkspaceEdit();
    edit.insert(document.uri, document.positionAt(marker.offset), marker.text);
    edit.insert(document.uri, document.positionAt(definition.offset), definition.text);
    if (!(await vscode.workspace.applyEdit(edit))) {
        vscode.window.showErrorMessage('lore-writer could not apply the citation edit.');
        return;
    }
    await document.save();
}
