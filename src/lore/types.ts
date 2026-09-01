/**
 * Result shapes for the four lore MCP tools this extension consumes.
 * Copied from lore, never imported. See `docs/lore-contract.md`.
 */

export interface LoreCreator {
    last: string;
    first?: string;
    creator_type?: string;
}

export interface ResolveCandidate {
    citekey: string;
    title?: string;
    year?: string | number | null;
    creators?: LoreCreator[];
}

export interface ResolveAlternative extends ResolveCandidate {
    score?: number;
}

export type LoreConfidence = 'exact' | 'high' | 'medium' | 'low' | 'none';

/** `resolve_citation(text?, author?, year?, title?, doi?)` */
export interface ResolveCitationResult {
    present: boolean;
    citekey: string | null;
    confidence: LoreConfidence;
    score?: number;
    matched_on?: string | null;
    candidate: ResolveCandidate | null;
    alternatives: ResolveAlternative[];
}

export interface SearchHit {
    citekey: string;
    section?: string;
    score?: number;
    snippet?: string;
}

/** `search(query, top_k=5, collection=[], tag=[], citekeys=[])` */
export interface SearchResult {
    results: SearchHit[];
    retrieval?: Record<string, unknown>;
    confidence?: string;
}

/** `cite(ref, style="chicago-note"|"chicago-bib")`. chicago-note starts with `@citekey `. */
export interface CiteResult {
    citation: string;
}

/** `get_item(citekey)` — `{}` when the citekey is unknown. */
export interface GetItemResult {
    citekey?: string;
    title?: string;
    /** Item tags; the same vocabulary drafts use in frontmatter. */
    tags?: string[];
    creators?: LoreCreator[];
    year?: string | number | null;
    [key: string]: unknown;
}

/** Every lore tool may instead return this; the client throws `LoreError` on it. */
export interface LoreErrorResult {
    error: string;
}

/** "Last, First" surnames joined for a QuickPick description. */
export function creatorNames(creators: LoreCreator[] | undefined): string {
    if (!creators || creators.length === 0) return '';
    return creators.map(c => c.last).filter(Boolean).join(', ');
}
