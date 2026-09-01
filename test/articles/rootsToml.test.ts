import { describe, it, expect } from 'vitest';
import { addArticleRoot, listArticleRoots } from '../../src/articles/rootsToml';

const HOME = '/home/u';

describe('listArticleRoots', () => {

    it('reads a single-line array', () => {
        expect(listArticleRoots('[articles]\nroots = ["~/A", "/b/c"]\n')).toEqual(['~/A', '/b/c']);
    });

    it('reads a multi-line array', () => {
        const toml = '[articles]\nroots = [\n  "~/A",\n  "/b/c",\n]\n';
        expect(listArticleRoots(toml)).toEqual(['~/A', '/b/c']);
    });

    it('is empty with no [articles] table', () => {
        expect(listArticleRoots('[ocr]\nbackend = "chandra"\n')).toEqual([]);
    });

    it('ignores a roots key in another table', () => {
        expect(listArticleRoots('[other]\nroots = ["/x"]\n\n[articles]\n')).toEqual([]);
    });
});

describe('addArticleRoot › creating the table', () => {

    it('appends an [articles] table when there is none', () => {
        const toml = '[ocr]\nbackend = "chandra"\n';
        const out = addArticleRoot(toml, '/home/u/Writing/papers', HOME);
        expect(out.changed).toBe(true);
        expect(out.text).toBe('[ocr]\nbackend = "chandra"\n\n[articles]\nroots = ["~/Writing/papers"]\n');
    });

    it('adds the roots key to an existing empty table', () => {
        const toml = '[articles]\n\n[verify]\nenabled = false\n';
        const out = addArticleRoot(toml, '/home/u/Writing', HOME);
        expect(out.changed).toBe(true);
        expect(out.text).toBe('[articles]\nroots = ["~/Writing"]\n\n[verify]\nenabled = false\n');
    });

    it('adds the key after commented-out guidance without disturbing it', () => {
        const toml = '[articles]\n# External article roots.\n# roots = ["~/Writing"]\n';
        const out = addArticleRoot(toml, '/srv/drafts', HOME);
        expect(out.text).toBe(
            '[articles]\n# External article roots.\n# roots = ["~/Writing"]\nroots = ["/srv/drafts"]\n');
    });
});

describe('addArticleRoot › extending an array', () => {

    it('appends to a single-line array', () => {
        const out = addArticleRoot('[articles]\nroots = ["~/A"]\n', '/home/u/B', HOME);
        expect(out.changed).toBe(true);
        expect(out.text).toBe('[articles]\nroots = ["~/A", "~/B"]\n');
    });

    it('fills an empty single-line array', () => {
        const out = addArticleRoot('[articles]\nroots = []\n', '/home/u/B', HOME);
        expect(out.text).toBe('[articles]\nroots = ["~/B"]\n');
    });

    it('appends to a multi-line array keeping the style and indent', () => {
        const toml = '[articles]\nroots = [\n    "~/A",\n    "/srv/x",\n]\n\n[verify]\n';
        const out = addArticleRoot(toml, '/home/u/B', HOME);
        expect(out.text).toBe(
            '[articles]\nroots = [\n    "~/A",\n    "/srv/x",\n    "~/B",\n]\n\n[verify]\n');
    });

    it('adds the missing trailing comma when appending multi-line', () => {
        const toml = '[articles]\nroots = [\n  "~/A"\n]\n';
        const out = addArticleRoot(toml, '/srv/x', HOME);
        expect(out.text).toBe('[articles]\nroots = [\n  "~/A",\n  "/srv/x",\n]\n');
    });

    it('leaves every other table byte-identical', () => {
        const toml = '[ocr]\ngpus = [0]\n\n[articles]\nroots = ["~/A"]\n\n[llm]\nmodel = "x"\n';
        const out = addArticleRoot(toml, '/home/u/B', HOME);
        expect(out.text.startsWith('[ocr]\ngpus = [0]\n\n')).toBe(true);
        expect(out.text.endsWith('\n\n[llm]\nmodel = "x"\n')).toBe(true);
    });
});

describe('addArticleRoot › already covered', () => {

    it('is unchanged when the exact folder is listed', () => {
        const toml = '[articles]\nroots = ["~/Writing"]\n';
        const out = addArticleRoot(toml, '/home/u/Writing', HOME);
        expect(out.changed).toBe(false);
        expect(out.text).toBe(toml);
        expect(out.coveredBy).toBe('~/Writing');
    });

    it('is unchanged when the folder sits under an existing root', () => {
        const toml = '[articles]\nroots = ["~/Writing"]\n';
        const out = addArticleRoot(toml, '/home/u/Writing/papers/naval', HOME);
        expect(out.changed).toBe(false);
        expect(out.coveredBy).toBe('~/Writing');
    });

    it('compares after expanding ~ on both sides', () => {
        const toml = '[articles]\nroots = ["/home/u/Writing"]\n';
        expect(addArticleRoot(toml, '/home/u/Writing/x', HOME).changed).toBe(false);
    });

    it('does not treat a partial segment as a prefix', () => {
        const toml = '[articles]\nroots = ["~/Writing"]\n';
        const out = addArticleRoot(toml, '/home/u/Writing-old', HOME);
        expect(out.changed).toBe(true);
        expect(out.coveredBy).toBeUndefined();
        expect(out.text).toContain('"~/Writing", "~/Writing-old"');
    });

    it('adds a parent even when a child root is already listed', () => {
        const toml = '[articles]\nroots = ["~/Writing/papers"]\n';
        expect(addArticleRoot(toml, '/home/u/Writing', HOME).changed).toBe(true);
    });

    it('ignores a trailing slash on either side', () => {
        const toml = '[articles]\nroots = ["~/Writing/"]\n';
        expect(addArticleRoot(toml, '/home/u/Writing', HOME).changed).toBe(false);
    });
});

describe('addArticleRoot › path display', () => {

    it('reports the entry it wrote', () => {
        expect(addArticleRoot('[articles]\nroots = []\n', '/home/u/B', HOME).added).toBe('~/B');
        expect(addArticleRoot('[ocr]\n', '/srv/x', HOME).added).toBe('/srv/x');
        expect(addArticleRoot('[articles]\nroots = ["~/B"]\n', '/home/u/B', HOME).added)
            .toBeUndefined();
    });

    it('keeps a folder outside home absolute', () => {
        const out = addArticleRoot('[articles]\nroots = []\n', '/srv/shared/drafts', HOME);
        expect(out.text).toContain('"/srv/shared/drafts"');
    });

    it('does not shorten a sibling of home', () => {
        const out = addArticleRoot('[articles]\nroots = []\n', '/home/u2/x', HOME);
        expect(out.text).toContain('"/home/u2/x"');
    });
});
