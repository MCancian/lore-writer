import { describe, it, expect } from 'vitest';
import { kwic } from '../../src/terms/kwic';

describe('kwic', () => {

    it('whole-word by default', () => {
        const text = 'The ASCM flew. Many ASCMs flew.';
        const hits = kwic(text, 'ASCM');
        expect(hits).toHaveLength(1);
        expect(hits[0].match).toBe('ASCM');
        expect(hits[0].col).toBe(4);
        expect(kwic(text, 'ASCM', { wholeWord: false })).toHaveLength(2);
    });

    it('context width in words', () => {
        const text = 'one two three four five six seven ASCM eight nine ten eleven twelve thirteen';
        const hit = kwic(text, 'ASCM', { width: 2 })[0];
        expect(hit.before.trim()).toBe('six seven');
        expect(hit.after.trim()).toBe('eight nine');
        const wide = kwic(text, 'ASCM')[0];
        expect(wide.before.trim()).toBe('two three four five six seven');
        expect(wide.after.trim()).toBe('eight nine ten eleven twelve thirteen');
    });

    it('case-insensitive by default', () => {
        const text = 'ascm and ASCM and Ascm';
        expect(kwic(text, 'ASCM')).toHaveLength(3);
        expect(kwic(text, 'ASCM', { caseSensitive: true })).toHaveLength(1);
    });

    it('multi-word term', () => {
        const text = 'The joint fires plan is a joint fires plan.';
        const hits = kwic(text, 'joint fires plan');
        expect(hits).toHaveLength(2);
        expect(hits[0].match).toBe('joint fires plan');
    });

    it('hits in position order', () => {
        const text = ['first PLA line', 'second line', 'third PLA line and PLA again'].join('\n');
        const hits = kwic(text, 'PLA');
        expect(hits.map(h => [h.line, h.col])).toEqual([[0, 6], [2, 6], [2, 19]]);
    });
});
