/**
 * Footnote renumbering, on top of the shared parser (D2). Pure: no `vscode`
 * import, so it is unit-testable.
 *
 * Numbers are assigned in order of first reference in body text. Every
 * definition moves to the end of the document in that order with its body
 * preserved byte for byte; definitions nobody references follow, keeping their
 * original keys; references with no definition get an empty `[^n]: `.
 * Canonical text yields no edits.
 */

import { parseFootnotes, type FootnoteDef, type FootnoteRef } from './parse';

export interface RenumberLine {
    text: string;
}

/** The slice of `vscode.TextDocument` this module needs. */
export interface RenumberDocument {
    lineCount: number;
    lineAt(index: number): RenumberLine;
    eol: '\n' | '\r\n';
}

export interface Position {
    line: number;
    character: number;
}

export interface Range {
    start: Position;
    end: Position;
}

/** Shape-compatible with `vscode.TextEdit`; `extension.ts` converts. */
export interface TextEditLike {
    range: Range;
    newText: string;
}

const MARKER_RE = /^ {0,3}\[\^[A-Za-z0-9_-]+\]:/;

/** Rewrite every ref on `line` whose key has a new number. Right to left. */
function rewrite(line: string, refs: FootnoteRef[], numbers: Map<string, number>): string {
    let out = line;
    for (const ref of [...refs].sort((a, b) => b.col - a.col)) {
        const n = numbers.get(ref.key);
        if (n === undefined) continue;
        out = out.slice(0, ref.col) + `[^${n}]` + out.slice(ref.col + ref.key.length + 3);
    }
    return out;
}

/** Number keys by first body reference, then by first reference inside a body. */
function assignNumbers(refs: FootnoteRef[], inDef: Set<number>): Map<string, number> {
    const numbers = new Map<string, number>();
    let next = 1;
    for (const pass of [false, true]) {
        for (const ref of refs) {
            if (inDef.has(ref.line) !== pass) continue;
            if (!numbers.has(ref.key)) numbers.set(ref.key, next++);
        }
    }
    return numbers;
}

/** The rendered lines of one definition, marker relabelled, body untouched. */
function renderDef(
    def: FootnoteDef, label: string, lines: string[], byLine: Map<number, FootnoteRef[]>,
    numbers: Map<string, number>,
): string[] {
    const out: string[] = [];
    for (let i = def.startLine; i <= def.endLine; i++) {
        out.push(rewrite(lines[i], byLine.get(i) ?? [], numbers));
    }
    out[0] = `[^${label}]:` + out[0].replace(MARKER_RE, '');
    return out;
}

function buildLines(lines: string[]): string[] {
    const { refs, defs } = parseFootnotes(lines);
    if (refs.length === 0 && defs.length === 0) return lines;

    const inDef = new Set<number>();
    for (const def of defs) {
        for (let i = def.startLine; i <= def.endLine; i++) inDef.add(i);
    }

    const numbers = assignNumbers(refs, inDef);
    const byLine = new Map<number, FootnoteRef[]>();
    for (const ref of refs) {
        const bucket = byLine.get(ref.line);
        if (bucket) bucket.push(ref); else byLine.set(ref.line, [ref]);
    }

    const body: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        if (inDef.has(i)) continue;
        body.push(rewrite(lines[i], byLine.get(i) ?? [], numbers));
    }
    const hadTrailingNewline = lines[lines.length - 1] === '';
    while (body.length > 0 && body[body.length - 1].trim() === '') body.pop();

    // Referenced definitions first, in number order; then the unreferenced ones
    // in document order, keeping their original keys.
    const blocks: string[][] = [];
    const defined = new Set<number>();
    const numbered = defs
        .filter(d => numbers.has(d.key))
        .sort((a, b) => numbers.get(a.key)! - numbers.get(b.key)!);
    for (const def of numbered) {
        const n = numbers.get(def.key)!;
        if (defined.has(n)) continue;
        defined.add(n);
        blocks.push(renderDef(def, String(n), lines, byLine, numbers));
    }
    // Dangling references: an empty definition each, in number order.
    for (const n of [...numbers.values()].sort((a, b) => a - b)) {
        if (!defined.has(n)) blocks.splice(n - 1, 0, [`[^${n}]: `]);
    }
    for (const def of defs) {
        if (!numbers.has(def.key)) blocks.push(renderDef(def, def.key, lines, byLine, numbers));
    }

    const out = [...body];
    for (const block of blocks) {
        out.push('', ...block);
    }
    if (hadTrailingNewline) out.push('');
    return out;
}

export function renumberFootnotes(document: RenumberDocument): TextEditLike[] {
    const lines: string[] = [];
    for (let i = 0; i < document.lineCount; i++) lines.push(document.lineAt(i).text);

    const next = buildLines(lines);

    let a = 0;
    while (a < lines.length && a < next.length && lines[a] === next[a]) a++;
    if (a === lines.length && a === next.length) return [];

    let s = 0;
    while (s < lines.length - a && s < next.length - a &&
        lines[lines.length - 1 - s] === next[next.length - 1 - s]) s++;
    // Keep at least one original line in the replaced range, so the edit is a
    // plain line-range replacement rather than a degenerate insertion.
    if (s > 0 && (lines.length - 1 - s < a || next.length - 1 - s < a)) s--;

    const end = lines.length - 1 - s;
    return [{
        range: { start: { line: a, character: 0 }, end: { line: end, character: lines[end].length } },
        newText: next.slice(a, next.length - s).join(document.eol),
    }];
}
