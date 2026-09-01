import * as vscode from 'vscode';
import { LoreClient, LoreError } from '../lore/client';
import { CiteResult, ResolveCandidate, ResolveCitationResult, SearchResult, creatorNames } from '../lore/types';
import { computeInsertEdits } from './insertEdits';
import { OpenPanel, VditorEditorProvider } from '../editor/vditorEditor';
import { RequestId, request } from '../editor/webviewRequest';

const SEARCH_ITEM = '__lore_search__';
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

interface Pick extends vscode.QuickPickItem {
    citekey: string;
}

/** `loreWriter.insertCitation` — text-editor path (ARCHITECTURE §5.3; webview is Phase 3b). */
export async function insertCitation(client: LoreClient) {
    const query = await vscode.window.showInputBox({
        title: 'Insert Citation from lore',
        prompt: 'Author, title, year, or a topic',
        ignoreFocusOut: true,
    });
    if (!query) return;

    let citekey: string | undefined;
    try {
        citekey = await chooseCitekey(client, query);
    } catch (error) {
        return reportLoreError(error);
    }
    if (!citekey) return;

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
            client.call<CiteResult>('cite', { ref: citekey!, style: 'chicago-note' }));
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

async function chooseCitekey(client: LoreClient, query: string): Promise<string | undefined> {
    const resolved = await progress('Resolving citation…', () =>
        client.call<ResolveCitationResult>('resolve_citation', { text: query }));

    const candidates: ResolveCandidate[] = [
        ...(resolved.candidate ? [resolved.candidate] : []),
        ...(resolved.alternatives ?? []),
    ];
    const items: Pick[] = candidates.map(toPick);
    items.push({
        citekey: SEARCH_ITEM,
        label: `$(search) Search full text for "${query}"…`,
        alwaysShow: true,
    });

    const picked = await vscode.window.showQuickPick(items, {
        title: `lore: ${candidates.length} match${candidates.length === 1 ? '' : 'es'}`,
        placeHolder: candidates.length ? 'Pick a source' : 'No catalog match — try full-text search',
        matchOnDescription: true,
        matchOnDetail: true,
    });
    if (!picked) return undefined;
    if (picked.citekey !== SEARCH_ITEM) return picked.citekey;

    return fullTextSearch(client, query);
}

async function fullTextSearch(client: LoreClient, query: string): Promise<string | undefined> {
    const found = await progress('Searching the library…', () =>
        client.call<SearchResult>('search', { query, top_k: 8 }));
    const hits = found.results ?? [];
    if (hits.length === 0) {
        vscode.window.showInformationMessage(`lore found nothing for "${query}".`);
        return undefined;
    }
    const picked = await vscode.window.showQuickPick(
        hits.map(hit => ({
            citekey: hit.citekey,
            label: hit.citekey,
            detail: hit.snippet ?? '',
            description: hit.score !== undefined ? hit.score.toFixed(2) : undefined,
        })),
        { title: 'lore full-text search', placeHolder: 'Pick a source', matchOnDetail: true },
    );
    return picked?.citekey;
}

function toPick(candidate: ResolveCandidate): Pick {
    const year = candidate.year !== null && candidate.year !== undefined ? String(candidate.year) : '';
    const names = creatorNames(candidate.creators);
    return {
        citekey: candidate.citekey,
        label: candidate.citekey,
        description: [year, names].filter(Boolean).join(' · '),
        detail: candidate.title ?? '',
    };
}

function progress<T>(title: string, work: () => Promise<T>): Promise<T> {
    return Promise.resolve(vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title, cancellable: false },
        () => work(),
    ));
}

function reportLoreError(error: unknown) {
    const message = error instanceof LoreError
        ? `lore ${error.tool}: ${error.message}`
        : `lore: ${error instanceof Error ? error.message : String(error)}`;
    vscode.window.showErrorMessage(message);
}
