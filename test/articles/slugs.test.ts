import { describe, it, expect } from 'vitest';
import { hashedSlug, parseArticlesList, uniqueSlug } from '../../src/articles/slugs';

describe('uniqueSlug', () => {

    it('returns the base when free', () => {
        expect(uniqueSlug('warships', new Set())).toBe('warships');
    });

    it('suffixes -2, then -3', () => {
        expect(uniqueSlug('warships', new Set(['warships']))).toBe('warships-2');
        expect(uniqueSlug('warships', new Set(['warships', 'warships-2']))).toBe('warships-3');
    });
});

describe('hashedSlug', () => {

    it('appends a stable 6-character suffix', () => {
        const a = hashedSlug('warships', '/home/u/Projects/drafts/x.md');
        expect(a).toMatch(/^warships-[0-9a-z]{6}$/);
        expect(hashedSlug('warships', '/home/u/Projects/drafts/x.md')).toBe(a);
    });

    it('differs per path', () => {
        expect(hashedSlug('w', '/a/x.md')).not.toBe(hashedSlug('w', '/b/x.md'));
    });
});

/** The real `lore articles list` output: a rich box table, slug in column 1. */
const REAL_LIST = [
    '                                    Articles                                    ',
    '┏━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━┓',
    '┃ slug           ┃ title           ┃ tags             ┃ hash         ┃ indexed ┃',
    '┡━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━┩',
    '│ second-one     │ Second Draft    │                  │ 060532ebc39b │         │',
    '│ test-draft-one │ Satellite       │ naval,           │ 379146df407a │         │',
    '│                │ Classification: │ remote-sensing   │              │         │',
    '│                │ Warships        │                  │              │         │',
    '└────────────────┴─────────────────┴──────────────────┴──────────────┴─────────┘',
].join('\n');

describe('parseArticlesList', () => {

    it('reads the slug column of the real table, skipping wrapped rows', () => {
        expect(parseArticlesList(REAL_LIST).map(a => a.slug))
            .toEqual(['second-one', 'test-draft-one']);
    });

    it('is empty when nothing is registered', () => {
        expect(parseArticlesList('No articles registered. Run `lore articles scan` first.\n'))
            .toEqual([]);
    });

    it('is empty on empty output', () => {
        expect(parseArticlesList('')).toEqual([]);
    });

    it('picks up a path column if lore ever prints one', () => {
        const withPath = [
            '┃ slug   ┃ path        ┃',
            '│ w      │ ~/d/w.md    │',
        ].join('\n');
        expect(parseArticlesList(withPath)).toEqual([{ slug: 'w', path: '~/d/w.md' }]);
    });
});
