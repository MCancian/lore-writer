/**
 * `loreWriter.tagItem` and `loreWriter.tagItemMine` — item tags in the library
 * (`add_tag`/`remove_tag`, `docs/lore-contract.md`). Published pieces carry the
 * authorship tag; drafts carry it in frontmatter instead (DECISIONS 2026-09-01).
 */
import * as vscode from 'vscode';
import { pickLoreItem, progress } from '../citations/pickItem';
import { LoreClient } from './client';
import { reportLoreError } from './report';
import { normalizeTags, parseTagInput, tagDiff } from './tags';
import { GetItemResult } from './types';

const NEW_TAG = '__lore_new_tag__';

/** The first of `loreWriter.defaultDraftTags`, i.e. the authorship tag. */
export function defaultTag(): string {
    const tags = vscode.workspace.getConfiguration('loreWriter').get<string[]>('defaultDraftTags', ['mine']);
    return normalizeTags(tags)[0] ?? 'mine';
}

/** One step: pick an item and add the authorship tag. */
export async function tagItemMine(client: LoreClient) {
    const tag = defaultTag();
    try {
        const picked = await pickLoreItem(client, {
            title: `Tag a lore Item as ${tag}`,
            prompt: 'Author, title, year, or a topic',
        });
        if (!picked) return;
        await progress(`Tagging ${picked.citekey} as ${tag}…`, () =>
            client.call<string>('add_tag', { citekey: picked.citekey, tag }));
        vscode.window.showInformationMessage(`lore: ${picked.citekey} tagged "${tag}".`);
    } catch (error) {
        reportLoreError(error);
    }
}

/** Pick an item, then edit its whole tag set against the library vocabulary. */
export async function tagItem(client: LoreClient) {
    let picked: { citekey: string } | undefined;
    let current: string[] = [];
    let vocabulary: string[] = [];
    try {
        picked = await pickLoreItem(client, {
            title: 'Tag a lore Item',
            prompt: 'Author, title, year, or a topic',
        });
        if (!picked) return;
        const citekey = picked.citekey;
        [current, vocabulary] = await progress('Reading tags…', async () => {
            const item = await client.call<GetItemResult>('get_item', { citekey });
            const all = await client.call<string[]>('list_tags');
            return [normalizeTags(item.tags ?? []), normalizeTags(all ?? [])] as [string[], string[]];
        });
    } catch (error) {
        return reportLoreError(error);
    }

    const chosen = await chooseTags(picked.citekey, current, vocabulary);
    if (!chosen) return;

    const diff = tagDiff(current, chosen);
    if (diff.add.length === 0 && diff.remove.length === 0) {
        vscode.window.showInformationMessage(`lore: ${picked.citekey} tags unchanged.`);
        return;
    }

    try {
        await progress(`Updating tags on ${picked.citekey}…`, async () => {
            for (const tag of diff.add) {
                await client.call<string>('add_tag', { citekey: picked!.citekey, tag });
            }
            for (const tag of diff.remove) {
                await client.call<string>('remove_tag', { citekey: picked!.citekey, tag });
            }
        });
    } catch (error) {
        return reportLoreError(error);
    }

    const parts = [
        diff.add.length ? `added ${diff.add.join(', ')}` : '',
        diff.remove.length ? `removed ${diff.remove.join(', ')}` : '',
    ].filter(Boolean);
    vscode.window.showInformationMessage(`lore: ${picked.citekey} — ${parts.join('; ')}.`);
}

interface TagPick extends vscode.QuickPickItem {
    tag: string;
}

/**
 * Multi-select over the library vocabulary with the item's tags pre-checked,
 * plus a "New tag…" row that opens an input box. Undefined when cancelled.
 */
async function chooseTags(
    citekey: string, current: string[], vocabulary: string[],
): Promise<string[] | undefined> {
    const known = normalizeTags([...current, ...vocabulary]);
    const items: TagPick[] = known.map(tag => ({ tag, label: tag, picked: current.includes(tag) }));
    items.unshift({ tag: NEW_TAG, label: '$(add) New tag…', alwaysShow: true, picked: false });

    const chosen = await vscode.window.showQuickPick(items, {
        title: `Tags on ${citekey}`,
        placeHolder: 'Space to toggle, Enter to apply',
        canPickMany: true,
        ignoreFocusOut: true,
    });
    if (!chosen) return undefined;

    const tags = chosen.filter(c => c.tag !== NEW_TAG).map(c => c.tag);
    if (!chosen.some(c => c.tag === NEW_TAG)) return normalizeTags(tags);

    const typed = await vscode.window.showInputBox({
        title: 'New tag',
        prompt: 'Comma-separated; added to the selection above',
        ignoreFocusOut: true,
    });
    if (typed === undefined) return undefined;
    return normalizeTags([...tags, ...parseTagInput(typed)]);
}
