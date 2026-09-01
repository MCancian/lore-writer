/**
 * Tag set arithmetic for `loreWriter.tagItem` and the draft tag prompt. Pure —
 * one vocabulary is shared by items and drafts (DECISIONS 2026-09-01).
 */

export interface TagDiff {
    add: string[];
    remove: string[];
}

/** Trim, drop blanks, dedupe; order is first-occurrence. */
export function normalizeTags(tags: readonly (string | undefined | null)[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of tags) {
        const tag = (raw ?? '').trim();
        if (!tag || seen.has(tag)) continue;
        seen.add(tag);
        out.push(tag);
    }
    return out;
}

/** "a, b, a" -> ["a", "b"]. */
export function parseTagInput(value: string): string[] {
    return normalizeTags(value.split(','));
}

/** Additions keep the chosen order; removals keep the current order. */
export function tagDiff(current: readonly string[], chosen: readonly string[]): TagDiff {
    const now = normalizeTags(current);
    const want = normalizeTags(chosen);
    const nowSet = new Set(now);
    const wantSet = new Set(want);
    return {
        add: want.filter(t => !nowSet.has(t)),
        remove: now.filter(t => !wantSet.has(t)),
    };
}
