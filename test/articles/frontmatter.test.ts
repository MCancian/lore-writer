import { describe, it, expect } from 'vitest';
import { deriveSlug, deriveTitle, ensureFrontmatter, readFrontmatter } from '../../src/articles/frontmatter';

describe('deriveTitle', () => {

    it('takes the first ATX heading', () => {
        expect(deriveTitle('intro\n\n#  Warship Recognition \n\n# Later\n', 'x.md'))
            .toBe('Warship Recognition');
    });

    it('falls back to the filename stem with separators as spaces', () => {
        expect(deriveTitle('no heading here\n', 'plan_0019-articles.md'))
            .toBe('plan 0019 articles');
    });

    it('ignores a heading inside a fenced code block', () => {
        expect(deriveTitle('```\n# Not A Title\n```\n', 'real-name.md')).toBe('real name');
    });
});

describe('deriveSlug', () => {

    it('lowercases and hyphenates', () => {
        expect(deriveSlug('Satellite Classification of Warships'))
            .toBe('satellite-classification-of-warships');
    });

    it('drops non-ASCII and collapses runs', () => {
        expect(deriveSlug('  PLA’s  ASCM/JFPS: notes!! ')).toBe('pla-s-ascm-jfps-notes');
    });

    it('caps at 60 characters without a trailing hyphen', () => {
        const slug = deriveSlug('word '.repeat(40));
        expect(slug.length).toBeLessThanOrEqual(60);
        expect(slug.endsWith('-')).toBe(false);
    });

    it('never returns an empty slug', () => {
        expect(deriveSlug('。。。')).toBe('draft');
    });
});

describe('ensureFrontmatter › no block', () => {

    it('prepends title, slug and empty tags', () => {
        const result = ensureFrontmatter('# Hi\n\nBody\n', { title: 'Hi', slug: 'hi' });
        expect(result.changed).toBe(true);
        expect(result.existing).toEqual({});
        expect(result.text).toBe('---\ntitle: Hi\nslug: hi\ntags: []\n---\n\n# Hi\n\nBody\n');
    });

    it('quotes a title containing a colon', () => {
        const result = ensureFrontmatter('body', { title: 'A: B', slug: 'a-b' });
        expect(result.text).toContain('title: "A: B"\n');
    });

    it('quotes a title containing a hash or edge spaces', () => {
        expect(ensureFrontmatter('b', { title: 'C # D', slug: 's' }).text).toContain('title: "C # D"');
        expect(ensureFrontmatter('b', { title: ' E ', slug: 's' }).text).toContain('title: " E "');
    });

    it('writes a provided tag list', () => {
        const result = ensureFrontmatter('b', { title: 'T', slug: 's', tags: ['naval', 'pla'] });
        expect(result.text).toContain('tags: [naval, pla]\n');
    });

    it('does not treat a --- rule further down as frontmatter', () => {
        const result = ensureFrontmatter('para\n\n---\n\nmore\n', { title: 'T', slug: 's' });
        expect(result.text.startsWith('---\ntitle: T\n')).toBe(true);
        expect(result.existing).toEqual({});
    });
});

describe('ensureFrontmatter › existing block', () => {
    const doc = [
        '---',
        'title: Kept Title',
        'author: someone',
        'weird:   [ a , b ]',
        '---',
        '',
        'Body\n',
    ].join('\n');

    it('adds only the missing keys and preserves everything else byte for byte', () => {
        const result = ensureFrontmatter(doc, { title: 'Ignored', slug: 'new-slug' });
        expect(result.changed).toBe(true);
        expect(result.existing).toEqual({ title: 'Kept Title' });
        expect(result.text).toBe([
            '---',
            'title: Kept Title',
            'author: someone',
            'weird:   [ a , b ]',
            'slug: new-slug',
            'tags: []',
            '---',
            '',
            'Body\n',
        ].join('\n'));
    });

    it('is a no-op when title, slug and tags are all present', () => {
        const full = '---\ntitle: T\nslug: s\ntags: [x]\n---\nBody\n';
        const result = ensureFrontmatter(full, { title: 'Other', slug: 'other' });
        expect(result.changed).toBe(false);
        expect(result.text).toBe(full);
        expect(result.existing).toEqual({ title: 'T', slug: 's', tags: ['x'] });
    });

    it('reads quoted existing values without the quotes', () => {
        const q = '---\ntitle: "A: B"\nslug: \'a-b\'\ntags: naval, pla\n---\nx\n';
        expect(ensureFrontmatter(q, { title: 'z', slug: 'z' }).existing)
            .toEqual({ title: 'A: B', slug: 'a-b', tags: ['naval', 'pla'] });
    });

    it('keeps CRLF line endings', () => {
        const crlf = '---\r\ntitle: T\r\n---\r\nBody\r\n';
        const result = ensureFrontmatter(crlf, { title: 'T', slug: 's' });
        expect(result.text).toBe('---\r\ntitle: T\r\nslug: s\r\ntags: []\r\n---\r\nBody\r\n');
    });

    it('ignores indented keys inside a nested mapping', () => {
        const nested = '---\nmeta:\n  slug: inner\ntitle: T\n---\nx\n';
        const result = ensureFrontmatter(nested, { title: 'T', slug: 'outer' });
        expect(result.existing.slug).toBeUndefined();
        expect(result.text).toBe('---\nmeta:\n  slug: inner\ntitle: T\nslug: outer\ntags: []\n---\nx\n');
    });

    it('handles an unterminated block by prepending instead of corrupting it', () => {
        const broken = '---\ntitle: T\nno close\n';
        const result = ensureFrontmatter(broken, { title: 'T', slug: 's' });
        expect(result.text.startsWith('---\ntitle: T\nslug: s\ntags: []\n---\n\n---\n')).toBe(true);
    });
});

describe('readFrontmatter › block scalars and precedence', () => {
    it('collapses a block-scalar title to one line and drops pandoc line-break backslashes', () => {
        const doc = '---\ntitle: |\n  My Commander, My Sheikh:\\\n  Measuring Institutions\nauthor: "M"\n---\n# Section\n';
        expect(readFrontmatter(doc).title).toBe('My Commander, My Sheikh: Measuring Institutions');
    });

    it('collapses a folded (>) title the same way', () => {
        const doc = '---\ntitle: >\n  Long\n  Title\n---\n';
        expect(readFrontmatter(doc).title).toBe('Long Title');
    });

    it('returns {} when there is no frontmatter', () => {
        expect(readFrontmatter('# Heading\n')).toEqual({});
    });

    it('ensureFrontmatter reports the collapsed block title as existing', () => {
        const doc = '---\ntitle: |\n  A\n  B\n---\n';
        const result = ensureFrontmatter(doc, { title: 'ignored', slug: 's' });
        expect(result.existing.title).toBe('A B');
        expect(result.text).toBe('---\ntitle: |\n  A\n  B\nslug: s\ntags: []\n---\n');
    });
});
