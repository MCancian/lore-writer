/**
 * The defense-term dictionary and the near-miss check that feeds the
 * `lore-terms` diagnostics. Pure: imports nothing from `vscode`.
 */
import rawDictionary from './dictionary.json';

export interface NearMiss {
    /** Zero-based line of the offending token. */
    line: number;
    /** Zero-based column of the offending token. */
    col: number;
    /** The token as written. */
    found: string;
    /** The canonical spelling to use instead. */
    suggest: string;
}

/** Terms shorter than this are matched by case only, never fuzzily. */
const FUZZY_MIN_LENGTH = 4;

const dictionary: Record<string, string[]> = Object.fromEntries(
    Object.entries(rawDictionary as Record<string, unknown>)
        .filter(([key, value]) => !key.startsWith('_') && Array.isArray(value))
        .map(([key, value]) => [key, value as string[]]),
);

/** Canonical spellings, in dictionary order. */
export function canonicalTerms(): string[] {
    return Object.keys(dictionary);
}

const exact = new Set(canonicalTerms());
/** lower-cased variant or canonical -> canonical */
const byLower = new Map<string, string>();
for (const [canonical, variants] of Object.entries(dictionary)) {
    byLower.set(canonical.toLowerCase(), canonical);
    for (const variant of variants) byLower.set(variant.toLowerCase(), canonical);
}

/** Levenshtein distance, bailing out once it exceeds `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        let best = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
            best = Math.min(best, row[j]);
        }
        if (best > max) return max + 1;
        prev = row;
    }
    return prev[b.length];
}

/** The canonical term a token should have been, or undefined if it is fine. */
function suggestionFor(token: string): string | undefined {
    if (exact.has(token)) return undefined;
    const lower = token.toLowerCase();
    const known = byLower.get(lower);
    if (known) return known;
    for (const canonical of exact) {
        if (canonical.length < FUZZY_MIN_LENGTH) continue;
        if (editDistance(lower, canonical.toLowerCase(), 1) <= 1) return canonical;
    }
    return undefined;
}

/**
 * Blank out inline code spans so their contents are not tokenised.
 * Kept local on purpose: `src/footnotes/parse.ts` is another phase's file.
 */
function maskInlineCode(line: string): string {
    return line.replace(/`+[^`]*`+/g, span => ' '.repeat(span.length));
}

const FENCE = /^\s*(```|~~~)/;
const TOKEN = /[A-Za-z][A-Za-z0-9_']*/g;

/** Tokens that near-miss a canonical term, in document order. Code is skipped. */
export function findNearMisses(text: string): NearMiss[] {
    const misses: NearMiss[] = [];
    const lines = text.split(/\r?\n/);
    let inFence = false;

    for (let line = 0; line < lines.length; line++) {
        if (FENCE.test(lines[line])) { inFence = !inFence; continue; }
        if (inFence) continue;
        const source = maskInlineCode(lines[line]);
        TOKEN.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = TOKEN.exec(source)) !== null) {
            const suggest = suggestionFor(m[0]);
            if (suggest) misses.push({ line, col: m.index, found: m[0], suggest });
        }
    }
    return misses;
}
