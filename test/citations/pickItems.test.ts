import { describe, it, expect } from 'vitest';
import { SEARCH_ITEM, resolvePickItems, searchPickItems } from '../../src/citations/pickItems';
import { ResolveCitationResult, SearchHit } from '../../src/lore/types';

function resolved(partial: Partial<ResolveCitationResult>): ResolveCitationResult {
    return {
        present: true,
        citekey: null,
        confidence: 'medium',
        candidate: null,
        alternatives: [],
        ...partial,
    };
}

describe('resolvePickItems', () => {

    it('candidate first then alternatives', () => {
        const items = resolvePickItems(resolved({
            candidate: { citekey: 'best', title: 'Best' },
            alternatives: [{ citekey: 'alt1' }, { citekey: 'alt2' }],
        }), 'query');
        expect(items.map(i => i.citekey)).toEqual(['best', 'alt1', 'alt2', SEARCH_ITEM]);
    });

    it('dedupes citekeys', () => {
        const items = resolvePickItems(resolved({
            candidate: { citekey: 'same', title: 'Best' },
            alternatives: [{ citekey: 'same' }, { citekey: 'other' }, { citekey: 'other' }],
        }), 'query');
        expect(items.map(i => i.citekey)).toEqual(['same', 'other', SEARCH_ITEM]);
    });

    it('search fallback item last', () => {
        const items = resolvePickItems(resolved({}), 'naval radar');
        expect(items).toHaveLength(1);
        const fallback = items[items.length - 1];
        expect(fallback.citekey).toBe(SEARCH_ITEM);
        expect(fallback.label).toContain('$(search)');
        expect(fallback.label).toContain('naval radar');
        expect(fallback.alwaysShow).toBe(true);
    });

    it('labels show year and creator last names', () => {
        const [item] = resolvePickItems(resolved({
            candidate: {
                citekey: 'k1',
                title: 'Warships',
                year: 2019,
                creators: [{ last: 'Smith', first: 'A' }, { last: 'Jones' }],
            },
        }), 'q');
        expect(item.label).toBe('k1');
        expect(item.description).toBe('2019 · Smith, Jones');
        expect(item.detail).toBe('Warships');
    });

    it('omits the separator when only a year or only creators are known', () => {
        const items = resolvePickItems(resolved({
            candidate: { citekey: 'y', year: '2001' },
            alternatives: [{ citekey: 'c', creators: [{ last: 'Doe' }] }, { citekey: 'n' }],
        }), 'q');
        expect(items[0].description).toBe('2001');
        expect(items[1].description).toBe('Doe');
        expect(items[2].description).toBe('');
    });
});

describe('searchPickItems', () => {

    it('labels each hit with its citekey, snippet and score', () => {
        const hits: SearchHit[] = [
            { citekey: 'a', snippet: 'some text', score: 0.8123 },
            { citekey: 'b' },
        ];
        expect(searchPickItems(hits)).toEqual([
            { citekey: 'a', label: 'a', detail: 'some text', description: '0.81' },
            { citekey: 'b', label: 'b', detail: '', description: undefined },
        ]);
    });

    it('dedupes citekeys', () => {
        const hits: SearchHit[] = [{ citekey: 'a' }, { citekey: 'a' }, { citekey: 'b' }];
        expect(searchPickItems(hits).map(i => i.citekey)).toEqual(['a', 'b']);
    });
});
