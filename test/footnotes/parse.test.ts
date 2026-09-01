import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseFootnotes } from '../../src/footnotes/parse';

const keys = (xs: { key: string }[]) => xs.map(x => x.key);

describe('parse', () => {

    it('finds refs and defs in plain text', () => {
        const p = parseFootnotes([
            'A[^a] and B[^b].',
            '',
            '[^a]: Alpha.',
            '[^b]: Beta.',
        ]);
        expect(keys(p.refs)).toEqual(['a', 'b']);
        expect(keys(p.defs)).toEqual(['a', 'b']);
        expect(p.refs[0]).toEqual({ key: 'a', line: 0, col: 1 });
        expect(p.orphanRefs).toHaveLength(0);
        expect(p.orphanDefs).toHaveLength(0);
    });

    it('skips refs inside fenced blocks', () => {
        const p = parseFootnotes([
            'Real[^1].',
            '```',
            'fake[^9] here',
            '```',
            '   ~~~js',
            'also fake[^8]',
            '   ~~~',
            'Real again[^2].',
        ]);
        expect(keys(p.refs)).toEqual(['1', '2']);
    });

    it('skips definitions inside fenced blocks', () => {
        const p = parseFootnotes([
            '```',
            '[^x]: not a definition',
            '```',
        ]);
        expect(p.defs).toHaveLength(0);
        expect(p.refs).toHaveLength(0);
    });

    it('skips refs inside inline code', () => {
        const p = parseFootnotes(['Text `[^1]` and ``a [^2] b`` and real[^3].']);
        expect(keys(p.refs)).toEqual(['3']);
    });

    it('closing backtick run must match length', () => {
        // The `` run never closes, so the [^1] after it is ordinary text.
        const p = parseFootnotes(['open `` then [^1] then ` single']);
        expect(keys(p.refs)).toEqual(['1']);
    });

    it('key charset rejects ]', () => {
        // The fork's `[^\]]+` regex: no key here, so nothing is a ref.
        const p = parseFootnotes(['regex ^\\[\\^([^\\]]+)\\]:(.*) text']);
        expect(p.refs).toHaveLength(0);
        expect(p.defs).toHaveLength(0);
    });

    it('key charset rejects spaces and punctuation', () => {
        const p = parseFootnotes(['[^a b] [^a.b] [^a-b_C9]']);
        expect(keys(p.refs)).toEqual(['a-b_C9']);
    });

    it('multi-line definition ends before next blank+unindented line', () => {
        const p = parseFootnotes([
            'See[^a].',
            '',
            '[^a]: First line.',
            '    Second line.',
            '',
            '    Third line after a blank.',
            '',
            'Ordinary paragraph.',
        ]);
        expect(p.defs).toHaveLength(1);
        expect(p.defs[0].startLine).toBe(2);
        expect(p.defs[0].endLine).toBe(5);
        expect(p.defs[0].body).toBe('First line.\nSecond line.\n\nThird line after a blank.');
    });

    it('a def line is not itself a ref but refs in its body are', () => {
        const p = parseFootnotes(['[^a]: see also [^b].']);
        expect(keys(p.refs)).toEqual(['b']);
        expect(keys(p.defs)).toEqual(['a']);
    });

    it('citekey is first token only', () => {
        const p = parseFootnotes(['[^1]: @smith2020 Rest of the note.']);
        expect(p.defs[0].citekey).toBe('smith2020');
        expect(p.defs[0].body).toBe('@smith2020 Rest of the note.');
    });

    it('citekey with colon (article:slug)', () => {
        const p = parseFootnotes(['[^1]: @article:some-slug Rest.']);
        expect(p.defs[0].citekey).toBe('article:some-slug');
    });

    it('email-like @ in prose is not a citekey', () => {
        const p = parseFootnotes(['[^1]: Write to me@example.com about it.']);
        expect(p.defs[0].citekey).toBeNull();
    });

    it('reports orphan refs and orphan defs', () => {
        const p = parseFootnotes(['Cite[^a] and[^z].', '', '[^a]: Used.', '[^q]: Unused.']);
        expect(keys(p.orphanRefs)).toEqual(['z']);
        expect(keys(p.orphanDefs)).toEqual(['q']);
    });

    it('accepts a definition marker indented up to three spaces', () => {
        const p = parseFootnotes(['   [^a]: Three spaces.', '    [^b]: Four spaces.']);
        expect(keys(p.defs)).toEqual(['a']);
    });

    it('design-mangled.md has no refs outside inline code', () => {
        const text = readFileSync(join(__dirname, '../fixtures/design-mangled.md'), 'utf8');
        const p = parseFootnotes(text);
        expect(p.refs).toHaveLength(0);
        expect(keys(p.defs)).toEqual(['1', '2']);
    });

    it('design-original.md has no footnotes at all', () => {
        const text = readFileSync(join(__dirname, '../fixtures/design-original.md'), 'utf8');
        const p = parseFootnotes(text);
        expect(p.refs).toHaveLength(0);
        expect(p.defs).toHaveLength(0);
    });
});
