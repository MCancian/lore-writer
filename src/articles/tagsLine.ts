/**
 * Merge tags into a draft's YAML frontmatter `tags:` key. Pure and line-based,
 * like `frontmatter.ts`: lore's grammar allows a string, an inline list or a
 * block list (`lore/docs/technical/articles.md`), and every other key — including
 * the `published: <citekey>` pointer — must survive byte-for-byte.
 *
 * Only ever adds. Existing tags keep their order and their written form.
 */

export interface MergeTagsResult {
    text: string;
    changed: boolean;
    /** The tag list after the merge, in file order then additions. */
    tags: string[];
}

const KEY = /^tags:[ \t]*(.*)$/;
const BLOCK_ITEM = /^[ \t]+-[ \t]*(.*)$/;

export function mergeFrontmatterTags(text: string, tags: string[]): MergeTagsResult {
    const wanted = dedupe(tags);
    const eol = text.includes('\r\n') ? '\r\n' : '\n';

    if (!/^---[ \t]*\r?\n/.test(text)) {
        if (wanted.length === 0) return { text, changed: false, tags: [] };
        const header = ['---', `tags: ${inline(wanted)}`, '---', '', ''].join(eol);
        return { text: header + text, changed: true, tags: wanted };
    }

    const lines = text.split(/\r?\n/);
    const close = closingIndex(lines);
    if (close === -1) return { text, changed: false, tags: [] }; // unterminated: leave it alone

    const at = lines.findIndex((line, i) => i > 0 && i < close && KEY.test(line));
    if (at === -1) {
        const existing: string[] = [];
        const merged = dedupe([...existing, ...wanted]);
        if (wanted.length === 0) return { text, changed: false, tags: [] };
        lines.splice(close, 0, `tags: ${inline(merged)}`);
        return { text: lines.join(eol), changed: true, tags: merged };
    }

    const value = KEY.exec(lines[at])![1].trim();
    const block = value === '' ? readBlock(lines, at + 1, close) : undefined;
    const existing = block ? block.items : readScalar(value);
    const merged = dedupe([...existing, ...wanted]);
    if (merged.length === existing.length) return { text, changed: false, tags: existing };

    if (block && block.end > at + 1) {
        // Block list: append items in the same indentation as the last one.
        const added = merged.slice(existing.length).map(t => `${block.indent}- ${scalar(t)}`);
        lines.splice(block.end, 0, ...added);
    } else {
        lines[at] = `tags: ${inline(merged)}`;
    }
    return { text: lines.join(eol), changed: true, tags: merged };
}

/** Index of the closing `---`/`...` line, or -1. */
function closingIndex(lines: string[]): number {
    for (let i = 1; i < lines.length; i++) {
        if (/^(---|\.\.\.)[ \t]*$/.test(lines[i])) return i;
    }
    return -1;
}

interface Block {
    items: string[];
    /** Index just past the last `- item` line. */
    end: number;
    indent: string;
}

function readBlock(lines: string[], from: number, close: number): Block {
    const items: string[] = [];
    let indent = '  ';
    let end = from;
    for (let i = from; i < close; i++) {
        const match = BLOCK_ITEM.exec(lines[i]);
        if (!match) break;
        indent = /^([ \t]+)/.exec(lines[i])![1];
        const item = unquote(match[1].trim());
        if (item) items.push(item);
        end = i + 1;
    }
    return { items, end, indent };
}

/** `[a, b]`, `a, b` or a single string. */
function readScalar(value: string): string[] {
    const inner = /^\[(.*)\]$/.exec(value);
    const body = inner ? inner[1] : value;
    return body.split(',').map(t => unquote(t.trim())).filter(t => t !== '');
}

function inline(tags: string[]): string {
    return `[${tags.map(scalar).join(', ')}]`;
}

function unquote(value: string): string {
    const match = /^"(.*)"$/.exec(value) ?? /^'(.*)'$/.exec(value);
    return match ? match[1] : value;
}

/** Double-quote only when a bare scalar would be ambiguous YAML. */
function scalar(value: string): string {
    if (/[:#,[\]{}]/.test(value) || value !== value.trim() || value === '') {
        return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
    return value;
}

function dedupe(tags: readonly string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of tags) {
        const tag = (raw ?? '').trim();
        if (!tag || seen.has(tag)) continue;
        seen.add(tag);
        out.push(tag);
    }
    return out;
}
