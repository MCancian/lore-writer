/**
 * Live check against a real `lore serve`. Skipped unless LORE_INTEGRATION=1.
 * `run_all_tests.sh` runs it as the `lore-integration` job when `lore` and the
 * library directory both exist.
 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { readdirSync } from 'fs';
import { join } from 'path';
import { LoreClient } from '../../src/lore/client';
import { connectStdio } from '../../src/lore/stdio';
import { parseArticlesList } from '../../src/articles/slugs';
import { CiteResult, GetItemResult } from '../../src/lore/types';

const LIBRARY = process.env.ZLIB_ROOT || '/var/home/qyfs/Projects/lore-library';
const enabled = process.env.LORE_INTEGRATION === '1';

function firstCitekey(): string {
    const items = readdirSync(join(LIBRARY, 'items'), { withFileTypes: true })
        .filter(e => e.isDirectory())
        .map(e => e.name)
        .sort();
    if (items.length === 0) throw new Error(`no items under ${LIBRARY}/items`);
    return items[0];
}

describe.skipIf(!enabled)('LoreClient against the real lore serve', () => {

    it('get_item and cite round-trip on a real citekey', async () => {
        const citekey = firstCitekey();
        const client = new LoreClient({ connect: () => connectStdio({ libraryRoot: LIBRARY }) });
        try {
            const item = await client.call<GetItemResult>('get_item', { citekey });
            expect(Object.keys(item).length).toBeGreaterThan(0);

            const cited = await client.call<CiteResult>('cite', { ref: citekey, style: 'chicago-note' });
            // eslint-disable-next-line no-console
            console.log(`lore cite(${citekey}) -> ${cited.citation}`);
            expect(cited.citation.startsWith(`@${citekey} `)).toBe(true);
        } finally {
            await client.dispose();
        }
    }, 180_000);

    it('cite chicago-bib returns an entry with no @citekey token', async () => {
        const citekey = firstCitekey();
        const client = new LoreClient({ connect: () => connectStdio({ libraryRoot: LIBRARY }) });
        try {
            const cited = await client.call<CiteResult>('cite', { ref: citekey, style: 'chicago-bib' });
            expect(cited.citation.length).toBeGreaterThan(0);
            expect(cited.citation.startsWith('@')).toBe(false);
        } finally {
            await client.dispose();
        }
    }, 180_000);

    it('list_tags returns an array of tag names', async () => {
        const client = new LoreClient({ connect: () => connectStdio({ libraryRoot: LIBRARY }) });
        try {
            const tags = await client.call<string[]>('list_tags');
            expect(Array.isArray(tags)).toBe(true);
            // eslint-disable-next-line no-console
            console.log(`lore list_tags -> ${tags.length} tags, first: ${tags.slice(0, 3).join(' | ')}`);
            for (const tag of tags) expect(typeof tag).toBe('string');
        } finally {
            await client.dispose();
        }
    }, 180_000);
});

/**
 * The `lore` CLI needs only the library, not the `mcp` extra, so this runs
 * wherever `lore` is installed. Phase 6 parses `articles list` for slug
 * uniqueness; this pins the parser to the real rich-table output.
 */
describe.skipIf(!enabled)('lore articles list', () => {

    it('parseArticlesList reads the real CLI output', () => {
        const stdout = execFileSync('lore', ['articles', 'list'], {
            encoding: 'utf8',
            env: { ...process.env, ZLIB_ROOT: LIBRARY, NO_COLOR: '1', TERM: 'dumb', COLUMNS: '200' },
        });
        // eslint-disable-next-line no-console
        console.log(`lore articles list ->\n${stdout}`);
        const rows = parseArticlesList(stdout);
        expect(Array.isArray(rows)).toBe(true);
        for (const row of rows) {
            expect(row.slug).toMatch(/^\S+$/);
            expect(stdout).toContain(row.slug);
        }
        // Nothing registered yet in this library => no rows, and no header noise.
        if (/No articles registered/.test(stdout)) expect(rows).toEqual([]);
        else expect(rows.map(r => r.slug)).not.toContain('slug');
    }, 60_000);
});
