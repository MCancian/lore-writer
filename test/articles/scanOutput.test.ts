import { describe, it, expect } from 'vitest';
import { saysNoRoots, scanSummary } from '../../src/articles/scanOutput';

/** Captured from a real `lore articles scan` against a scratch library. */
const REAL_SCAN = [
    '                                  Articles (2)                                  ',
    '┏━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━┓',
    '┃ slug           ┃ title                       ┃ footnotes ┃ linked ┃ unlinked ┃',
    '┡━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━┩',
    '│ test-draft-one │ Satellite Classification:   │         1 │      1 │        0 │',
    '│                │ Warships                    │           │        │          │',
    '│ second-one     │ Second Draft                │         0 │      0 │        0 │',
    '└────────────────┴─────────────────────────────┴───────────┴────────┴──────────┘',
    '1 footnotes, 1 linked, 0 unlinked',
    '',
].join('\n');

describe('scanSummary', () => {

    it('finds the trailing linkage line of real scan output', () => {
        expect(scanSummary(REAL_SCAN)).toBe('1 footnotes, 1 linked, 0 unlinked');
    });

    it('is undefined when the scan failed before printing one', () => {
        expect(scanSummary('No article roots configured in [articles].roots.\n')).toBeUndefined();
    });
});

describe('saysNoRoots', () => {

    it('recognises the empty-roots exit', () => {
        expect(saysNoRoots('No article roots configured in [articles].roots.\n')).toBe(true);
    });

    it('is false for a normal scan', () => {
        expect(saysNoRoots(REAL_SCAN)).toBe(false);
    });
});
