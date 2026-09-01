/**
 * Pure queries over `parseFootnotes` output, shared by the tree, hover and jump
 * wiring (D2: nothing here re-parses the grammar). No `vscode` import.
 */

import { FootnoteDef, FootnoteRef, ParsedFootnotes } from './parse';

export const LABEL_MAX = 80;
export const NO_DEFINITION = '(no definition)';

export interface FootnoteItem {
    key: string;
    /** Definition start line, or the orphan ref's line. */
    line: number;
    label: string;
    isOrphan: boolean;
}

/** Body collapsed to one line and cut to `LABEL_MAX` characters. */
export function footnoteLabel(body: string): string {
    const flat = body.replace(/\s+/g, ' ').trim();
    return flat.length > LABEL_MAX ? flat.slice(0, LABEL_MAX) : flat;
}

/** Definitions in document order, then one entry per orphan ref key. */
export function footnoteTreeItems(parsed: ParsedFootnotes): FootnoteItem[] {
    const items: FootnoteItem[] = parsed.defs.map(def => ({
        key: def.key,
        line: def.startLine,
        label: footnoteLabel(def.body),
        isOrphan: false,
    }));

    const seen = new Set<string>();
    for (const ref of parsed.orphanRefs) {
        if (seen.has(ref.key)) continue;
        seen.add(ref.key);
        items.push({ key: ref.key, line: ref.line, label: NO_DEFINITION, isOrphan: true });
    }
    return items;
}

export function definitionForKey(parsed: ParsedFootnotes, key: string): FootnoteDef | undefined {
    return parsed.defs.find(def => def.key === key);
}

/** The ref whose `[^key]` marker spans (line, col), if any. */
export function refAt(parsed: ParsedFootnotes, line: number, col: number): FootnoteRef | undefined {
    return parsed.refs.find(ref =>
        ref.line === line && col >= ref.col && col <= ref.col + ref.key.length + 2);
}

export function refsForKey(parsed: ParsedFootnotes, key: string): FootnoteRef[] {
    return parsed.refs.filter(ref => ref.key === key);
}

export function firstRefFor(parsed: ParsedFootnotes, key: string): FootnoteRef | undefined {
    return parsed.refs.find(ref => ref.key === key);
}

/** Key of the definition covering `line`, else the key of its first ref. */
export function keyAtLine(parsed: ParsedFootnotes, line: number): string | undefined {
    const def = parsed.defs.find(d => line >= d.startLine && line <= d.endLine);
    if (def) return def.key;
    return parsed.refs.find(ref => ref.line === line)?.key;
}
