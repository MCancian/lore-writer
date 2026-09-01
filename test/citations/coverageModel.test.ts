import { describe, it, expect } from 'vitest';
import { parseFootnotes } from '../../src/footnotes/parse';
import { planLookups, coverageFindings, LookupResult } from '../../src/citations/coverageModel';

const doc = (lines: string[]) => parseFootnotes(lines.join('\n'));

describe('planLookups', () => {

    it('asks get_item for a linked definition', () => {
        const parsed = doc(['Text[^a]', '', '[^a]: @smith2020 Smith, *Title*.']);
        expect(planLookups(parsed)).toEqual([{ key: 'a', kind: 'item', arg: 'smith2020' }]);
    });

    it('asks resolve_citation for an unlinked definition', () => {
        const parsed = doc(['Text[^a]', '', '[^a]: Smith, *Title*, 2020.']);
        expect(planLookups(parsed)).toEqual([
            { key: 'a', kind: 'resolve', arg: 'Smith, *Title*, 2020.' },
        ]);
    });

    it('asks nothing for an empty definition', () => {
        const parsed = doc(['Text[^a]', '', '[^a]:']);
        expect(planLookups(parsed)).toEqual([]);
    });

    it('plans one lookup per definition', () => {
        const parsed = doc(['A[^a] B[^b]', '', '[^a]: @x One.', '[^b]: Two.']);
        expect(planLookups(parsed).map(p => p.key)).toEqual(['a', 'b']);
    });
});

describe('coverageFindings', () => {

    it('warns unknown-citekey when lore has no item', () => {
        const parsed = doc(['T[^a]', '', '[^a]: @ghost2020 Ghost.']);
        const results = new Map<string, LookupResult>([['a', { kind: 'item', found: false }]]);
        const found = coverageFindings(parsed, results);
        expect(found).toHaveLength(1);
        expect(found[0].code).toBe('unknown-citekey');
        expect(found[0].severity).toBe('warning');
        expect(found[0].message).toBe("lore has no item '@ghost2020'");
    });

    it('is silent when a linked citekey exists', () => {
        const parsed = doc(['T[^a]', '', '[^a]: @real2020 Real.']);
        const results = new Map<string, LookupResult>([['a', { kind: 'item', found: true }]]);
        expect(coverageFindings(parsed, results)).toEqual([]);
    });

    it('suggests a citekey for an unlinked note resolved with high confidence', () => {
        const parsed = doc(['T[^a]', '', '[^a]: Smith, Title, 2020.']);
        const results = new Map<string, LookupResult>([
            ['a', { kind: 'resolve', confidence: 'high', citekey: 'smith2020' }],
        ]);
        const found = coverageFindings(parsed, results);
        expect(found).toHaveLength(1);
        expect(found[0].code).toBe('unlinked-suggested');
        expect(found[0].severity).toBe('info');
        expect(found[0].suggestCitekey).toBe('smith2020');
        expect(found[0].message).toBe('Unlinked note; lore suggests @smith2020');
    });

    it('suggests a citekey on exact confidence too', () => {
        const parsed = doc(['T[^a]', '', '[^a]: Smith, Title, 2020.']);
        const results = new Map<string, LookupResult>([
            ['a', { kind: 'resolve', confidence: 'exact', citekey: 'smith2020' }],
        ]);
        expect(coverageFindings(parsed, results)[0].code).toBe('unlinked-suggested');
    });

    it('warns unlinked-notfound on medium confidence', () => {
        const parsed = doc(['T[^a]', '', '[^a]: Vague note.']);
        const results = new Map<string, LookupResult>([
            ['a', { kind: 'resolve', confidence: 'medium', citekey: 'maybe2020' }],
        ]);
        const found = coverageFindings(parsed, results);
        expect(found[0].code).toBe('unlinked-notfound');
        expect(found[0].severity).toBe('warning');
        expect(found[0].message).toBe('Note is not linked to a lore item');
    });

    it('warns unlinked-notfound when high confidence carries no citekey', () => {
        const parsed = doc(['T[^a]', '', '[^a]: Vague note.']);
        const results = new Map<string, LookupResult>([
            ['a', { kind: 'resolve', confidence: 'high', citekey: null }],
        ]);
        expect(coverageFindings(parsed, results)[0].code).toBe('unlinked-notfound');
    });

    it('warns unlinked-notfound when a lookup is missing entirely', () => {
        const parsed = doc(['T[^a]', '', '[^a]: Vague note.']);
        expect(coverageFindings(parsed, new Map())[0].code).toBe('unlinked-notfound');
    });

    it('warns orphan-ref for a reference with no definition', () => {
        const parsed = doc(['Text[^gone] more.']);
        const found = coverageFindings(parsed, new Map());
        expect(found).toHaveLength(1);
        expect(found[0].code).toBe('orphan-ref');
        expect(found[0].message).toBe('[^gone] has no definition');
        expect(found[0].line).toBe(0);
    });

    it('warns orphan-def for a definition never referenced', () => {
        const parsed = doc(['Prose.', '', '[^a]: @x Unused.']);
        const results = new Map<string, LookupResult>([['a', { kind: 'item', found: true }]]);
        const found = coverageFindings(parsed, results);
        expect(found).toHaveLength(1);
        expect(found[0].code).toBe('orphan-def');
        expect(found[0].message).toBe('[^a] is defined but never referenced');
    });

    it('warns Empty footnote for an empty definition body', () => {
        const parsed = doc(['T[^a]', '', '[^a]:']);
        const found = coverageFindings(parsed, new Map());
        expect(found).toHaveLength(1);
        expect(found[0].code).toBe('orphan-def');
        expect(found[0].severity).toBe('warning');
        expect(found[0].message).toBe('Empty footnote');
    });

    it('sorts findings by line', () => {
        const parsed = doc([
            'A[^a] B[^b] C[^gone]',
            '',
            '[^a]: @ghost Ghost.',
            '[^b]: Unlinked.',
        ]);
        const results = new Map<string, LookupResult>([
            ['a', { kind: 'item', found: false }],
            ['b', { kind: 'resolve', confidence: 'none', citekey: null }],
        ]);
        expect(coverageFindings(parsed, results).map(f => f.line)).toEqual([0, 2, 3]);
    });

    it('reports the definition line range for a definition finding', () => {
        const parsed = doc(['T[^a]', '', '[^a]: Unlinked note', '    continued here.']);
        const found = coverageFindings(parsed, new Map());
        expect(found[0].line).toBe(2);
        expect(found[0].endLine).toBe(3);
        expect(found[0].key).toBe('a');
    });
});
