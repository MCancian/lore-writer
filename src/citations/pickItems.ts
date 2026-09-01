/**
 * QuickPick list shaping for the lore item picker. Pure — no `vscode` import,
 * so the ordering and labelling rules are unit-tested. `pickItem.ts` turns
 * these into real QuickPick items.
 */
import { ResolveCandidate, ResolveCitationResult, SearchHit, creatorNames } from '../lore/types';

/** Sentinel citekey for the "search the full text instead" row. */
export const SEARCH_ITEM = '__lore_search__';

export interface PickItem {
    citekey: string;
    label: string;
    description?: string;
    detail?: string;
    alwaysShow?: boolean;
}

/** Candidate first, then alternatives, deduped, with the search fallback last. */
export function resolvePickItems(resolved: ResolveCitationResult, query: string): PickItem[] {
    const candidates: ResolveCandidate[] = [
        ...(resolved.candidate ? [resolved.candidate] : []),
        ...(resolved.alternatives ?? []),
    ];
    const items = dedupe(candidates.map(toPick));
    items.push({
        citekey: SEARCH_ITEM,
        label: `$(search) Search full text for "${query}"…`,
        alwaysShow: true,
    });
    return items;
}

/** How many real matches `resolvePickItems` produced (the fallback row aside). */
export function matchCount(items: PickItem[]): number {
    return items.filter(i => i.citekey !== SEARCH_ITEM).length;
}

export function searchPickItems(hits: SearchHit[]): PickItem[] {
    return dedupe(hits.map(hit => ({
        citekey: hit.citekey,
        label: hit.citekey,
        detail: hit.snippet ?? '',
        description: hit.score !== undefined ? hit.score.toFixed(2) : undefined,
    })));
}

function toPick(candidate: ResolveCandidate): PickItem {
    const year = candidate.year !== null && candidate.year !== undefined ? String(candidate.year) : '';
    const names = creatorNames(candidate.creators);
    return {
        citekey: candidate.citekey,
        label: candidate.citekey,
        description: [year, names].filter(Boolean).join(' · '),
        detail: candidate.title ?? '',
    };
}

function dedupe(items: PickItem[]): PickItem[] {
    const seen = new Set<string>();
    return items.filter(item => {
        if (seen.has(item.citekey)) return false;
        seen.add(item.citekey);
        return true;
    });
}
