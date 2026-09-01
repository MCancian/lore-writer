/**
 * The shared "pick a lore item" flow: an input box, then a QuickPick over
 * `resolve_citation`'s candidates with a `$(search)` full-text fallback.
 * Extracted from `insert.ts` (Phase 7) so tagging reuses it verbatim.
 */
import * as vscode from 'vscode';
import { LoreClient } from '../lore/client';
import { ResolveCitationResult, SearchResult } from '../lore/types';
import { PickItem, SEARCH_ITEM, matchCount, resolvePickItems, searchPickItems } from './pickItems';

export interface PickedItem {
    citekey: string;
    title?: string;
}

export interface PickLoreItemOptions {
    /** Input-box title; defaults to the citation wording. */
    title?: string;
    /** Input-box prompt. */
    prompt?: string;
}

interface Pick extends vscode.QuickPickItem {
    citekey: string;
    title?: string;
}

/** Undefined when the user cancels. Throws `LoreError`; the caller reports it. */
export async function pickLoreItem(
    client: LoreClient, opts: PickLoreItemOptions = {},
): Promise<PickedItem | undefined> {
    const query = await vscode.window.showInputBox({
        title: opts.title ?? 'Find a lore Item',
        prompt: opts.prompt ?? 'Author, title, year, or a topic',
        ignoreFocusOut: true,
    });
    if (!query) return undefined;

    const resolved = await progress('Resolving citation…', () =>
        client.call<ResolveCitationResult>('resolve_citation', { text: query }));

    const items = resolvePickItems(resolved, query);
    const matches = matchCount(items);
    const picked = await vscode.window.showQuickPick(items.map(toQuickPick), {
        title: `lore: ${matches} match${matches === 1 ? '' : 'es'}`,
        placeHolder: matches ? 'Pick a source' : 'No catalog match — try full-text search',
        matchOnDescription: true,
        matchOnDetail: true,
    });
    if (!picked) return undefined;
    if (picked.citekey !== SEARCH_ITEM) return { citekey: picked.citekey, title: picked.title };

    return fullTextSearch(client, query);
}

async function fullTextSearch(client: LoreClient, query: string): Promise<PickedItem | undefined> {
    const found = await progress('Searching the library…', () =>
        client.call<SearchResult>('search', { query, top_k: 8 }));
    const items = searchPickItems(found.results ?? []);
    if (items.length === 0) {
        vscode.window.showInformationMessage(`lore found nothing for "${query}".`);
        return undefined;
    }
    const picked = await vscode.window.showQuickPick(items.map(toQuickPick), {
        title: 'lore full-text search',
        placeHolder: 'Pick a source',
        matchOnDetail: true,
    });
    return picked ? { citekey: picked.citekey, title: picked.title } : undefined;
}

function toQuickPick(item: PickItem): Pick {
    return {
        citekey: item.citekey,
        label: item.label,
        description: item.description,
        detail: item.detail,
        alwaysShow: item.alwaysShow,
        title: item.detail || undefined,
    };
}

export function progress<T>(title: string, work: () => Promise<T>): Promise<T> {
    return Promise.resolve(vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title, cancellable: false },
        () => work(),
    ));
}
