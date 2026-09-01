import { describe, it, expect } from 'vitest';
import { canonicalTerms, findNearMisses } from '../../src/terms/dictionary';

describe('dictionary', () => {

    it('seeds the three design.md terms', () => {
        expect(canonicalTerms()).toEqual(expect.arrayContaining(['ASCM', 'JFPS', 'PLA']));
    });

    it('exact canonical never flagged', () => {
        expect(findNearMisses('The ASCM and the JFPS and the PLA.')).toEqual([]);
    });

    it('case variant flagged', () => {
        const hits = findNearMisses('the ascm hit');
        expect(hits).toHaveLength(1);
        expect(hits[0]).toMatchObject({ line: 0, col: 4, found: 'ascm', suggest: 'ASCM' });
    });

    it('distance-1 typo flagged for terms >= 4 chars', () => {
        const hits = findNearMisses('an ASCN launcher');
        expect(hits).toHaveLength(1);
        expect(hits[0]).toMatchObject({ found: 'ASCN', suggest: 'ASCM' });
    });

    it('short terms need exact case match only', () => {
        // PLA is 3 chars: no distance-1 fuzzing, so PLAN/PLZ stay clean.
        expect(findNearMisses('a PLZ and a plan')).toEqual([]);
        expect(findNearMisses('the Pla navy').map(h => h.suggest)).toEqual(['PLA']);
    });

    it('listed variant flagged', () => {
        const hits = findNearMisses('two ASCMs fired');
        expect(hits).toHaveLength(1);
        expect(hits[0]).toMatchObject({ found: 'ASCMs', suggest: 'ASCM' });
    });

    it('skips code', () => {
        const text = [
            'prose `ascm` inline',
            '```',
            'ascm in a fence',
            '```',
            'and ascm here',
        ].join('\n');
        const hits = findNearMisses(text);
        expect(hits).toHaveLength(1);
        expect(hits[0].line).toBe(4);
    });

    it('ordinary English words are never flagged', () => {
        expect(findNearMisses('The plan was fine and the play was long.')).toEqual([]);
    });
});
