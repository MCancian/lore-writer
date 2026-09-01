import { describe, it, expect } from 'vitest';
import { computeInsertEdits } from '../../src/citations/insertEdits';

/** Apply both edits to `text` the way a WorkspaceEdit would (original offsets). */
function apply(text: string, cursor: number, citation: string): string {
    const { marker, definition } = computeInsertEdits(text, cursor, citation);
    const edits = [marker, definition].sort((a, b) => b.offset - a.offset);
    let out = text;
    for (const e of edits) out = out.slice(0, e.offset) + e.text + out.slice(e.offset);
    return out;
}

describe('computeInsertEdits', () => {

    it('first footnote gets [^1]', () => {
        const text = 'A claim.\n';
        const { marker, definition } = computeInsertEdits(text, 8, '@k Author, Title.');
        expect(marker.text).toBe('[^1]');
        expect(marker.offset).toBe(8);
        expect(definition.text.trimStart()).toBe('[^1]: @k Author, Title.\n');
    });

    it('next key skips non-numeric keys', () => {
        const text = 'A.[^note] B.[^2]\n\n[^note]: n\n[^2]: two\n';
        const { marker, definition } = computeInsertEdits(text, 2, 'cit');
        expect(marker.text).toBe('[^3]');
        expect(definition.text.startsWith('[^3]: ')).toBe(true);
    });

    it('definition goes after last multi-line definition', () => {
        const text = [
            'Body.[^1]',
            '',
            '[^1]: @a First note.',
            '    continued line.',
            '',
        ].join('\n');
        const out = apply(text, 9, '@b Second note.');
        expect(out).toBe([
            'Body.[^1][^2]',
            '',
            '[^1]: @a First note.',
            '    continued line.',
            '[^2]: @b Second note.',
            '',
        ].join('\n'));
    });

    it('definition at EOF gets a blank line before it', () => {
        const text = 'Only a paragraph.\n';
        const out = apply(text, 17, '@k Note.');
        expect(out).toBe('Only a paragraph.[^1]\n\n[^1]: @k Note.\n');
    });

    it('citation text inserted verbatim including @citekey', () => {
        const citation = '@smith2020war John Smith, *War* (New York: Press, 2020), 12.';
        const { definition } = computeInsertEdits('x\n', 1, citation);
        expect(definition.text.endsWith(`[^1]: ${citation}\n`)).toBe(true);
    });
});
