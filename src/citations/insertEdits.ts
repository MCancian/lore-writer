/**
 * Pure edit arithmetic for `loreWriter.insertCitation`. No `vscode` import.
 *
 * Produces the two insertions that add one footnote: the `[^N]` marker at the
 * cursor and the `[^N]: <citation>` definition line. Both offsets are in the
 * ORIGINAL document, so a `WorkspaceEdit` can apply them together.
 */
import { parseFootnotes } from '../footnotes/parse';

export interface InsertEdit {
    offset: number;
    text: string;
}

export interface InsertEdits {
    marker: InsertEdit;
    definition: InsertEdit;
}

/** Highest existing numeric footnote key (refs or defs) + 1, or 1. */
export function nextFootnoteKey(text: string): number {
    const { refs, defs } = parseFootnotes(text);
    let max = 0;
    for (const key of [...refs.map(r => r.key), ...defs.map(d => d.key)]) {
        if (/^\d+$/.test(key)) max = Math.max(max, parseInt(key, 10));
    }
    return max + 1;
}

/** Character offset of the first character of every line. */
function lineStarts(text: string): number[] {
    const out = [0];
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') out.push(i + 1);
    return out;
}

export function computeInsertEdits(text: string, cursorOffset: number, citation: string): InsertEdits {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const key = nextFootnoteKey(text);
    const line = `[^${key}]: ${citation}`;

    const { defs } = parseFootnotes(text);
    const starts = lineStarts(text);

    let definition: InsertEdit;
    if (defs.length > 0) {
        const after = defs[defs.length - 1].endLine + 1;
        definition = after < starts.length
            ? { offset: starts[after], text: line + eol }
            // Last definition is the final line and carries no newline.
            : { offset: text.length, text: eol + line + eol };
    } else {
        // End of file, preceded by a blank line.
        let prefix = eol + eol;
        if (text === '' ) prefix = '';
        else if (text.endsWith(eol + eol)) prefix = '';
        else if (text.endsWith(eol)) prefix = eol;
        definition = { offset: text.length, text: prefix + line + eol };
    }

    return {
        marker: { offset: cursorOffset, text: `[^${key}]` },
        definition,
    };
}
