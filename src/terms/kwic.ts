/**
 * Keyword-in-context search. Pure: imports nothing from `vscode`.
 */

export interface KwicHit {
    /** Zero-based line of the match. */
    line: number;
    /** Zero-based column of the match within its line. */
    col: number;
    /** Up to `width` words of context before the match. */
    before: string;
    /** The matched text, exactly as it appears in the document. */
    match: string;
    /** Up to `width` words of context after the match. */
    after: string;
}

export interface KwicOptions {
    /** Words of context on each side. Default 6. */
    width?: number;
    /** Default false: `ascm` matches `ASCM`. */
    caseSensitive?: boolean;
    /** Default true: `ASCM` does not match inside `ASCMs`. */
    wholeWord?: boolean;
}

const DEFAULT_WIDTH = 6;

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Trailing/leading words of a fragment, at most `width` of them. */
function words(fragment: string, width: number, fromEnd: boolean): string {
    const all = fragment.split(/\s+/).filter(w => w.length > 0);
    const picked = fromEnd ? all.slice(Math.max(0, all.length - width)) : all.slice(0, width);
    return picked.join(' ');
}

function termPattern(term: string, opts: KwicOptions): RegExp {
    // Internal whitespace in a multi-word term matches any run of whitespace.
    const body = term.trim().split(/\s+/).map(escapeRegExp).join('\\s+');
    const wholeWord = opts.wholeWord !== false;
    const source = wholeWord ? `(?<![\\w])${body}(?![\\w])` : body;
    return new RegExp(source, opts.caseSensitive ? 'g' : 'gi');
}

/**
 * Every occurrence of `term` in `text`, in document order, with word context.
 * Matches never span lines.
 */
export function kwic(text: string, term: string, opts: KwicOptions = {}): KwicHit[] {
    const hits: KwicHit[] = [];
    if (term.trim().length === 0) return hits;
    const width = opts.width ?? DEFAULT_WIDTH;
    const re = termPattern(term, opts);
    const lines = text.split(/\r?\n/);

    for (let line = 0; line < lines.length; line++) {
        const source = lines[line];
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(source)) !== null) {
            if (m[0].length === 0) { re.lastIndex++; continue; }
            hits.push({
                line,
                col: m.index,
                before: words(source.slice(0, m.index), width, true),
                match: m[0],
                after: words(source.slice(m.index + m[0].length), width, false),
            });
        }
    }
    return hits;
}
