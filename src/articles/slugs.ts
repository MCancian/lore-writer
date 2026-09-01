/**
 * Slug uniqueness across article roots. lore's scanner defaults a missing
 * `slug` to the filename stem and keeps the *first* article per slug
 * (`lore/src/lore/articles/scan.py:scan_roots`), so two `notes.md` in two roots
 * silently collide. The extension always writes an explicit, unique slug.
 * Pure — the taken set comes from `lore articles list`.
 */

export interface ArticleRow {
    slug: string;
    path?: string;
}

/** `base`, else `base-2`, `base-3`, … */
export function uniqueSlug(base: string, taken: Set<string>): string {
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
        const candidate = `${base}-${n}`;
        if (!taken.has(candidate)) return candidate;
    }
}

/**
 * Fallback when `lore articles list` cannot run: a stable 6-character hash of
 * the file's absolute path. Collision-resistant enough for a curated corpus and
 * deterministic, so re-registering the same file keeps the same slug.
 */
export function hashedSlug(base: string, absolutePath: string): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < absolutePath.length; i++) {
        hash ^= absolutePath.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return `${base}-${hash.toString(36).padStart(6, '0').slice(-6)}`;
}

/**
 * Parse `lore articles list`. The CLI prints a rich box table
 * (`lore/src/lore/cli/articles.py:articles_list`) with columns
 * `slug | title | tags | hash | indexed`; long cells wrap onto continuation
 * rows whose slug cell is blank. "No articles registered." means empty.
 */
export function parseArticlesList(stdout: string): ArticleRow[] {
    const lines = stdout.split(/\r?\n/);
    const header = lines.find(line => line.includes('┃'));
    const columns = header ? cells(header, '┃').map(c => c.toLowerCase()) : [];
    const slugAt = Math.max(0, columns.indexOf('slug'));
    const pathAt = columns.indexOf('path');

    const rows: ArticleRow[] = [];
    for (const line of lines) {
        if (!line.includes('│')) continue;
        const values = cells(line, '│');
        const slug = values[slugAt];
        if (!slug || slug === 'slug') continue; // separator or wrapped continuation row
        const row: ArticleRow = { slug };
        const path = pathAt >= 0 ? values[pathAt] : undefined;
        if (path) row.path = path;
        rows.push(row);
    }
    return rows;
}

function cells(line: string, delimiter: string): string[] {
    const parts = line.split(delimiter);
    return parts.slice(1, parts.length - 1).map(cell => cell.trim());
}
