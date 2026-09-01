import { describe, it, expect } from 'vitest';
import { mergeFrontmatterTags } from '../../src/articles/tagsLine';

describe('mergeFrontmatterTags', () => {

    it('adds an inline list when there is no tags key', () => {
        const text = '---\ntitle: Draft\nslug: draft\n---\n\nBody\n';
        const result = mergeFrontmatterTags(text, ['mine']);
        expect(result.changed).toBe(true);
        expect(result.tags).toEqual(['mine']);
        expect(result.text).toBe('---\ntitle: Draft\nslug: draft\ntags: [mine]\n---\n\nBody\n');
    });

    it('adds a frontmatter block when the file has none', () => {
        const result = mergeFrontmatterTags('# Heading\n\nBody\n', ['mine', 'naval']);
        expect(result.changed).toBe(true);
        expect(result.tags).toEqual(['mine', 'naval']);
        expect(result.text).toBe('---\ntags: [mine, naval]\n---\n\n# Heading\n\nBody\n');
    });

    it('extends an inline list', () => {
        const text = '---\ntags: [naval, radar]\ntitle: Draft\n---\nBody\n';
        const result = mergeFrontmatterTags(text, ['mine', 'naval']);
        expect(result.changed).toBe(true);
        expect(result.tags).toEqual(['naval', 'radar', 'mine']);
        expect(result.text).toBe('---\ntags: [naval, radar, mine]\ntitle: Draft\n---\nBody\n');
    });

    it('extends an empty inline list', () => {
        const result = mergeFrontmatterTags('---\ntags: []\n---\n', ['mine']);
        expect(result.text).toBe('---\ntags: [mine]\n---\n');
        expect(result.tags).toEqual(['mine']);
    });

    it('extends a block list', () => {
        const text = '---\ntitle: Draft\ntags:\n  - naval\n  - radar\nslug: d\n---\nBody\n';
        const result = mergeFrontmatterTags(text, ['mine']);
        expect(result.changed).toBe(true);
        expect(result.tags).toEqual(['naval', 'radar', 'mine']);
        expect(result.text).toBe('---\ntitle: Draft\ntags:\n  - naval\n  - radar\n  - mine\nslug: d\n---\nBody\n');
    });

    it('turns a single string into a list', () => {
        const text = '---\ntags: naval\n---\nBody\n';
        const result = mergeFrontmatterTags(text, ['mine']);
        expect(result.tags).toEqual(['naval', 'mine']);
        expect(result.text).toBe('---\ntags: [naval, mine]\n---\nBody\n');
    });

    it('never removes and never touches other keys', () => {
        const text = '---\ntitle: Draft\npublished: abc2020thing\ntags: [naval]\nweird: {a: 1}\n---\nBody\n';
        const result = mergeFrontmatterTags(text, ['mine']);
        expect(result.text).toContain('published: abc2020thing');
        expect(result.text).toContain('weird: {a: 1}');
        expect(result.tags).toEqual(['naval', 'mine']);
    });

    it('idempotent', () => {
        const forms = [
            '---\ntitle: D\n---\nBody\n',
            '---\ntags: [naval]\n---\nBody\n',
            '---\ntags:\n  - naval\n---\nBody\n',
            '---\ntags: naval\n---\nBody\n',
            '# No frontmatter\n',
        ];
        for (const text of forms) {
            const once = mergeFrontmatterTags(text, ['mine']);
            const twice = mergeFrontmatterTags(once.text, ['mine']);
            expect(twice.changed, text).toBe(false);
            expect(twice.text, text).toBe(once.text);
            expect(twice.tags, text).toEqual(once.tags);
        }
    });

    it('reports no change when every tag is already there', () => {
        const text = '---\ntags: [mine, naval]\n---\n';
        const result = mergeFrontmatterTags(text, ['naval', 'mine']);
        expect(result.changed).toBe(false);
        expect(result.text).toBe(text);
        expect(result.tags).toEqual(['mine', 'naval']);
    });

    it('keeps CRLF line endings', () => {
        const text = '---\r\ntitle: D\r\n---\r\nBody\r\n';
        const result = mergeFrontmatterTags(text, ['mine']);
        expect(result.text).toBe('---\r\ntitle: D\r\ntags: [mine]\r\n---\r\nBody\r\n');
    });

    it('quotes a tag that would be ambiguous YAML', () => {
        const result = mergeFrontmatterTags('---\ntitle: D\n---\n', ['a: b']);
        expect(result.text).toContain('tags: ["a: b"]');
    });

    it('is a no-op for an empty tag list', () => {
        const text = '---\ntitle: D\n---\n';
        expect(mergeFrontmatterTags(text, [])).toEqual({ text, changed: false, tags: [] });
    });
});
