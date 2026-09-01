/**
 * The one place that knows the footnote grammar (D2). Pure: no `vscode` import.
 *
 * Grammar:
 *   ref  `[^key]` in body text, key `[A-Za-z0-9_-]+`, not in a fenced block and
 *        not in an inline code span.
 *   def  `[^key]:` at column 0 (up to 3 leading spaces), continued by following
 *        lines indented by >= 4 spaces or a tab, blank lines included when an
 *        indented line follows. `citekey` is a leading `@token` (lore's D4).
 */

export interface FootnoteRef {
    key: string;
    line: number;
    col: number;
}

export interface FootnoteDef {
    key: string;
    startLine: number;
    endLine: number;
    body: string;
    citekey: string | null;
}

export interface ParsedFootnotes {
    refs: FootnoteRef[];
    defs: FootnoteDef[];
    orphanRefs: FootnoteRef[];
    orphanDefs: FootnoteDef[];
}

const KEY = '[A-Za-z0-9_-]+';
export const REF_RE = new RegExp(`\\[\\^(${KEY})\\]`, 'g');
export const DEF_RE = new RegExp(`^ {0,3}\\[\\^(${KEY})\\]:`);
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const CITEKEY_RE = /^@([A-Za-z0-9_:.-]+)(?=\s|$)/;
const INDENT_RE = /^(?: {4}|\t)/;

/** Half-open [start, end) character ranges covered by inline code spans. */
function codeSpanRanges(line: string): [number, number][] {
    const runs: { start: number; len: number }[] = [];
    for (const m of line.matchAll(/`+/g)) runs.push({ start: m.index!, len: m[0].length });

    const ranges: [number, number][] = [];
    for (let i = 0; i < runs.length; i++) {
        const j = runs.findIndex((r, k) => k > i && r.len === runs[i].len);
        if (j === -1) continue;
        ranges.push([runs[i].start, runs[j].start + runs[j].len]);
        i = j;
    }
    return ranges;
}

function inRanges(ranges: [number, number][], col: number): boolean {
    return ranges.some(([a, b]) => col >= a && col < b);
}

/** Refs on `line`, skipping inline code spans and anything before `from`. */
function refsOnLine(line: string, lineNo: number, from = 0): FootnoteRef[] {
    const spans = codeSpanRanges(line);
    const out: FootnoteRef[] = [];
    REF_RE.lastIndex = 0;
    for (const m of line.matchAll(REF_RE)) {
        const col = m.index!;
        if (col < from || inRanges(spans, col)) continue;
        out.push({ key: m[1], line: lineNo, col });
    }
    return out;
}

/** Strip one level of continuation indentation (up to 4 spaces, or one tab). */
function dedent(line: string): string {
    return line.replace(/^(?:\t| {1,4})/, '');
}

export function parseFootnotes(text: string | string[]): ParsedFootnotes {
    const lines = typeof text === 'string' ? text.split('\n') : text;

    const refs: FootnoteRef[] = [];
    const defs: FootnoteDef[] = [];

    let fence: string | null = null;
    let open: FootnoteDef | null = null;
    let openLines: string[] = [];
    let pendingBlanks: string[] = [];

    const closeDef = () => {
        if (!open) return;
        open.body = openLines.join('\n');
        open.citekey = CITEKEY_RE.exec(open.body)?.[1] ?? null;
        defs.push(open);
        open = null;
        openLines = [];
        pendingBlanks = [];
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        const fenceMatch = FENCE_RE.exec(line);
        if (fence !== null) {
            // Inside a fence: only a matching closing run ends it.
            if (fenceMatch && fenceMatch[1][0] === fence[0] &&
                fenceMatch[1].length >= fence.length && fenceMatch[2].trim() === '') {
                fence = null;
            }
            continue;
        }
        if (fenceMatch) {
            closeDef();
            fence = fenceMatch[1];
            continue;
        }

        const defMatch = DEF_RE.exec(line);
        if (defMatch) {
            closeDef();
            const marker = defMatch[0].length;
            open = {
                key: defMatch[1],
                startLine: i,
                endLine: i,
                body: '',
                citekey: null,
            };
            openLines = [line.slice(marker).replace(/^ +/, '')];
            refs.push(...refsOnLine(line, i, marker));
            continue;
        }

        if (open) {
            if (line.trim() === '') {
                pendingBlanks.push('');
                continue;
            }
            if (INDENT_RE.test(line)) {
                openLines.push(...pendingBlanks, dedent(line));
                pendingBlanks = [];
                open.endLine = i;
                refs.push(...refsOnLine(line, i));
                continue;
            }
            closeDef();
        }

        refs.push(...refsOnLine(line, i));
    }
    closeDef();

    const defKeys = new Set(defs.map(d => d.key));
    const refKeys = new Set(refs.map(r => r.key));
    return {
        refs,
        defs,
        orphanRefs: refs.filter(r => !defKeys.has(r.key)),
        orphanDefs: defs.filter(d => !refKeys.has(d.key)),
    };
}
