/**
 * YAML frontmatter for lore's article contract (`docs/lore-contract.md`,
 * lore `docs/technical/articles.md` § Contract): `title` required, `slug` and
 * `tags` optional. Pure — line-based, no YAML dependency, because the only job
 * is adding missing scalar keys without touching anything already there.
 */

export interface FrontmatterKeys {
    title: string;
    slug: string;
    tags?: string[];
}

export interface ExistingKeys {
    title?: string;
    slug?: string;
    tags?: string[];
}

export interface EnsureResult {
    text: string;
    changed: boolean;
    existing: ExistingKeys;
}

const FENCE = /^\s*(```|~~~)/;
const KEY = /^([A-Za-z0-9_.-]+):[ \t]*(.*)$/;

/** The document's title: first `# ` heading outside code fences, else the filename stem. */
export function deriveTitle(text: string, filename: string): string {
    let fenced = false;
    for (const line of text.split(/\r?\n/)) {
        if (FENCE.test(line)) { fenced = !fenced; continue; }
        if (fenced) continue;
        const heading = /^#[ \t]+(.*)$/.exec(line);
        if (heading) {
            const title = heading[1].replace(/[ \t]+#*[ \t]*$/, '').trim();
            if (title) return title;
        }
    }
    return stem(filename).replace(/[-_]+/g, ' ').trim() || 'Draft';
}

/** lowercase ASCII letters, digits and single hyphens; at most 60 characters. */
export function deriveSlug(title: string): string {
    const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60)
        .replace(/-+$/, '');
    return slug || 'draft';
}

/**
 * Add `title`, `slug` and `tags` if absent. Existing lines are never rewritten
 * or reordered; new keys go at the end of the block, so unknown keys survive
 * byte-for-byte.
 */
export function ensureFrontmatter(text: string, keys: FrontmatterKeys): EnsureResult {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const block = findBlock(text);

    if (!block) {
        const header = [
            '---',
            `title: ${scalar(keys.title)}`,
            `slug: ${scalar(keys.slug)}`,
            `tags: ${tagList(keys.tags)}`,
            '---',
            '',
            '',
        ].join(eol);
        return { text: header + text, changed: true, existing: {} };
    }

    const existing = readKeys(block.lines);
    const additions: string[] = [];
    if (existing.title === undefined) additions.push(`title: ${scalar(keys.title)}`);
    if (existing.slug === undefined) additions.push(`slug: ${scalar(keys.slug)}`);
    if (existing.tags === undefined) additions.push(`tags: ${tagList(keys.tags)}`);
    if (additions.length === 0) return { text, changed: false, existing };

    const before = text.slice(0, block.closeAt);
    const after = text.slice(block.closeAt);
    return { text: before + additions.join(eol) + eol + after, changed: true, existing };
}

interface Block {
    /** Body lines between the delimiters. */
    lines: string[];
    /** Offset of the closing `---` line's first character. */
    closeAt: number;
}

/** The leading `---` … `---` block, or undefined when there is none. */
function findBlock(text: string): Block | undefined {
    if (!/^---[ \t]*\r?\n/.test(text)) return undefined;
    const lines: string[] = [];
    let offset = text.indexOf('\n') + 1;
    while (offset < text.length) {
        const next = text.indexOf('\n', offset);
        const end = next === -1 ? text.length : next;
        const line = text.slice(offset, end).replace(/\r$/, '');
        if (/^---[ \t]*$/.test(line) || /^\.\.\.[ \t]*$/.test(line)) {
            return { lines, closeAt: offset };
        }
        lines.push(line);
        if (next === -1) break;
        offset = next + 1;
    }
    return undefined; // unterminated: treat the file as having no frontmatter
}

/** The `title`, `slug` and `tags` keys of the document's frontmatter, or `{}` without one. */
export function readFrontmatter(text: string): ExistingKeys {
    const block = findBlock(text);
    return block ? readKeys(block.lines) : {};
}

/** A YAML block scalar (`|` or `>`): the following indented lines, collapsed to one line. */
function blockScalar(lines: string[], from: number): string {
    const parts: string[] = [];
    for (let i = from; i < lines.length && /^[ \t]+\S/.test(lines[i]); i++) {
        parts.push(lines[i].trim().replace(/\\$/, ''));
    }
    return parts.join(' ').trim();
}

function readKeys(lines: string[]): ExistingKeys {
    const existing: ExistingKeys = {};
    for (let i = 0; i < lines.length; i++) {
        const match = KEY.exec(lines[i]);
        if (!match) continue; // indented (nested) or not a key line
        const [, key, raw] = match;
        const trimmed = raw.trim();
        const value = /^[|>][+-]?$/.test(trimmed) ? blockScalar(lines, i + 1) : unquote(trimmed);
        if (key === 'title' && existing.title === undefined) existing.title = value;
        else if (key === 'slug' && existing.slug === undefined) existing.slug = value;
        else if (key === 'tags' && existing.tags === undefined) existing.tags = readTags(value);
    }
    return existing;
}

function readTags(value: string): string[] {
    const inner = /^\[(.*)\]$/.exec(value);
    const body = inner ? inner[1] : value;
    return body.split(',').map(t => unquote(t.trim())).filter(t => t !== '');
}

function unquote(value: string): string {
    const match = /^"(.*)"$/.exec(value) ?? /^'(.*)'$/.exec(value);
    return match ? match[1] : value;
}

/** Double-quote only when a bare scalar would be ambiguous YAML. */
function scalar(value: string): string {
    if (/[:#]/.test(value) || value !== value.trim() || value === '') {
        return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
    return value;
}

function tagList(tags?: string[]): string {
    return tags && tags.length > 0 ? `[${tags.map(scalar).join(', ')}]` : '[]';
}

function stem(filename: string): string {
    const base = filename.replace(/^.*[\\/]/, '');
    return base.replace(/\.[^.]+$/, '');
}
