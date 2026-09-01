import { describe, it, expect } from 'vitest';
import { normalizeTags, parseTagInput, tagDiff } from '../../src/lore/tags';

describe('tagDiff', () => {

    it('adds what is chosen and not current', () => {
        expect(tagDiff(['mine'], ['mine', 'naval'])).toEqual({ add: ['naval'], remove: [] });
    });

    it('removes what is current and not chosen', () => {
        expect(tagDiff(['mine', 'naval'], ['mine'])).toEqual({ add: [], remove: ['naval'] });
    });

    it('is empty when the sets match, whatever the order', () => {
        expect(tagDiff(['a', 'b'], ['b', 'a'])).toEqual({ add: [], remove: [] });
    });

    it('keeps the chosen order for additions and the current order for removals', () => {
        expect(tagDiff(['x', 'y', 'z'], ['z', 'q', 'p'])).toEqual({ add: ['q', 'p'], remove: ['x', 'y'] });
    });

    it('ignores blanks and duplicates on both sides', () => {
        expect(tagDiff(['a', 'a', ' '], ['a', 'b', 'b', ''])).toEqual({ add: ['b'], remove: [] });
    });
});

describe('parseTagInput', () => {

    it('splits on commas and trims', () => {
        expect(parseTagInput(' mine , naval ,, remote-sensing ')).toEqual(['mine', 'naval', 'remote-sensing']);
    });

    it('is empty for an empty string', () => {
        expect(parseTagInput('   ')).toEqual([]);
    });

    it('dedupes while keeping first occurrence', () => {
        expect(parseTagInput('a, b, a')).toEqual(['a', 'b']);
    });
});

describe('normalizeTags', () => {

    it('trims, drops blanks and dedupes', () => {
        expect(normalizeTags([' a ', '', 'b', 'a'])).toEqual(['a', 'b']);
    });
});
