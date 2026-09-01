import { describe, it, expect } from 'vitest';
import { parseFootnotes } from '../../src/footnotes/parse';
import {
    footnoteTreeItems, definitionForKey, refAt, refsForKey, firstRefFor, keyAtLine,
} from '../../src/footnotes/model';

const doc = [
    'Body with a ref[^1] and another[^2].',                 // 0
    'A dangling one[^missing] here.',                        // 1
    '',                                                      // 2
    '[^1]: @smith2020 First note body.',                     // 3
    '[^2]: Second note body,',                               // 4
    '    continued on the next line.',                       // 5
].join('\n');

const parsed = parseFootnotes(doc);

describe('footnoteTreeItems', () => {

    it('lists one item per definition in document order', () => {
        const items = footnoteTreeItems(parsed);
        expect(items.slice(0, 2).map(i => i.key)).toEqual(['1', '2']);
        expect(items[0].line).toBe(3);
        expect(items[1].line).toBe(4);
    });

    it('keeps the @citekey in the label', () => {
        expect(footnoteTreeItems(parsed)[0].label).toBe('@smith2020 First note body.');
    });

    it('flattens a multi-line body into a single-line label', () => {
        expect(footnoteTreeItems(parsed)[1].label).toBe('Second note body, continued on the next line.');
    });

    it('truncates a label to 80 characters', () => {
        const long = ['x[^1]', '', `[^1]: ${'a'.repeat(200)}`].join('\n');
        const label = footnoteTreeItems(parseFootnotes(long))[0].label;
        expect(label).toHaveLength(80);
    });

    it('appends orphan refs marked isOrphan with a placeholder label', () => {
        const items = footnoteTreeItems(parsed);
        const orphan = items.find(i => i.key === 'missing');
        expect(orphan).toEqual({ key: 'missing', line: 1, label: '(no definition)', isOrphan: true });
    });

    it('marks definitions as not orphan', () => {
        expect(footnoteTreeItems(parsed).filter(i => !i.isOrphan).map(i => i.key)).toEqual(['1', '2']);
    });

    it('lists an orphan ref once even when it appears twice', () => {
        const twice = parseFootnotes('a[^x] b[^x]\n');
        expect(footnoteTreeItems(twice).filter(i => i.key === 'x')).toHaveLength(1);
    });

    it('returns nothing for a document with no footnotes', () => {
        expect(footnoteTreeItems(parseFootnotes('plain text\n'))).toEqual([]);
    });
});

describe('definitionForKey', () => {

    it('finds the definition for a key', () => {
        expect(definitionForKey(parsed, '1')?.startLine).toBe(3);
    });

    it('returns undefined for a key with no definition', () => {
        expect(definitionForKey(parsed, 'missing')).toBeUndefined();
    });
});

describe('refAt', () => {

    it('finds the ref spanning the given position', () => {
        expect(refAt(parsed, 0, 16)?.key).toBe('1');
    });

    it('matches at the first and last character of the marker', () => {
        const col = parsed.refs.find(r => r.key === '1')!.col;
        expect(refAt(parsed, 0, col)?.key).toBe('1');
        expect(refAt(parsed, 0, col + 3)?.key).toBe('1');
    });

    it('returns undefined just past the marker', () => {
        const col = parsed.refs.find(r => r.key === '1')!.col;
        expect(refAt(parsed, 0, col + 4)).toBeUndefined();
    });

    it('returns undefined on a line with no refs', () => {
        expect(refAt(parsed, 2, 0)).toBeUndefined();
    });
});

describe('refsForKey', () => {

    it('returns every ref with that key', () => {
        expect(refsForKey(parseFootnotes('a[^x] b[^x]\n'), 'x')).toHaveLength(2);
    });

    it('returns an empty list for an unknown key', () => {
        expect(refsForKey(parsed, 'nope')).toEqual([]);
    });
});

describe('firstRefFor', () => {

    it('returns the first ref of a key in document order', () => {
        expect(firstRefFor(parsed, '2')?.line).toBe(0);
    });

    it('returns undefined for an orphan definition', () => {
        expect(firstRefFor(parseFootnotes('[^z]: body\n'), 'z')).toBeUndefined();
    });
});

describe('keyAtLine', () => {

    it('resolves a definition start line to its key', () => {
        expect(keyAtLine(parsed, 3)).toBe('1');
    });

    it('resolves a continuation line to the same key', () => {
        expect(keyAtLine(parsed, 5)).toBe('2');
    });

    it('falls back to the first ref on the line', () => {
        expect(keyAtLine(parsed, 1)).toBe('missing');
    });

    it('returns undefined for a line with neither', () => {
        expect(keyAtLine(parsed, 2)).toBeUndefined();
    });
});
