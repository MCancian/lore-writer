/**
 * Live check against a real `lore serve`. Skipped unless LORE_INTEGRATION=1.
 * `run_all_tests.sh` runs it as the `lore-integration` job when `lore` and the
 * library directory both exist.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync } from 'fs';
import { join } from 'path';
import { LoreClient } from '../../src/lore/client';
import { connectStdio } from '../../src/lore/stdio';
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
});
