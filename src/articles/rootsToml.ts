/**
 * The `[articles] roots` array in a lore library's `config.toml`.
 *
 * Curated, one folder at a time (DECISIONS 2026-09-01): lore's scanner walks
 * each root with a bare `rglob("*.md")` and has no ignore list, so a broad root
 * would descend into `node_modules`, `.git` and cloud mounts.
 *
 * Pure and deliberately line-based: every byte outside the roots array must
 * survive untouched, which a TOML round-trip would not guarantee.
 */

export interface AddRootResult {
    text: string;
    changed: boolean;
    /** Set when an existing root already covers the folder; then `changed` is false. */
    coveredBy?: string;
    /** The root string written into the array, `~`-shortened. Set when `changed`. */
    added?: string;
}

const TABLE = /^\s*\[([^\]]+)\]\s*$/;
const ROOTS = /^(\s*)roots\s*=\s*(.*)$/;

/** The raw strings in `[articles] roots`, `~` unexpanded. */
export function listArticleRoots(tomlText: string): string[] {
    const lines = tomlText.split('\n');
    const at = findRoots(lines);
    if (!at) return [];
    return at.body.match(/"([^"]*)"|'([^']*)'/g)?.map(q => q.slice(1, -1)) ?? [];
}

/** Add `folder` to `[articles] roots`, creating the key or the table as needed. */
export function addArticleRoot(tomlText: string, folder: string, home: string): AddRootResult {
    const target = normalise(expand(folder, home));
    for (const root of listArticleRoots(tomlText)) {
        const existing = normalise(expand(root, home));
        if (target === existing || target.startsWith(`${existing}/`)) {
            return { text: tomlText, changed: false, coveredBy: root };
        }
    }

    const display = shorten(target, normalise(home));
    const entry = `"${display}"`;
    const lines = tomlText.split('\n');
    const at = findRoots(lines);

    if (at) return { text: extend(lines, at, entry), changed: true, added: display };

    const table = lines.findIndex(line => TABLE.exec(line)?.[1] === 'articles');
    if (table >= 0) {
        lines.splice(tableEnd(lines, table), 0, `roots = [${entry}]`);
        return { text: lines.join('\n'), changed: true, added: display };
    }

    const tail = tomlText.endsWith('\n') ? '' : '\n';
    return { text: `${tomlText}${tail}\n[articles]\nroots = [${entry}]\n`, changed: true, added: display };
}

interface RootsAt {
    /** Index of the `roots = …` line. */
    line: number;
    /** Index of the line holding the array's closing `]`. */
    close: number;
    indent: string;
    /** The array text, joined across lines. */
    body: string;
}

function findRoots(lines: string[]): RootsAt | undefined {
    let inArticles = false;
    for (let i = 0; i < lines.length; i++) {
        const table = TABLE.exec(lines[i]);
        if (table) { inArticles = table[1] === 'articles'; continue; }
        if (!inArticles || /^\s*#/.test(lines[i])) continue;
        const match = ROOTS.exec(lines[i]);
        if (!match) continue;
        let close = i;
        let body = match[2];
        while (!body.includes(']') && close + 1 < lines.length) {
            close++;
            body += `\n${lines[close]}`;
        }
        return { line: i, close, indent: match[1], body };
    }
    return undefined;
}

/** Index of the first line after the `[articles]` table's own lines. */
function tableEnd(lines: string[], table: number): number {
    let end = table + 1;
    let last = end;
    while (end < lines.length && !TABLE.test(lines[end])) {
        if (lines[end].trim() !== '') last = end + 1;
        end++;
    }
    return last;
}

/** Append `entry`, preserving single-line or multi-line style. */
function extend(lines: string[], at: RootsAt, entry: string): string {
    if (at.close === at.line) {
        const single = lines[at.line];
        const open = single.indexOf('[');
        const close = single.lastIndexOf(']');
        const inner = single.slice(open + 1, close);
        const joined = inner.trim() === '' ? entry : `${inner.replace(/,\s*$/, '')}, ${entry}`;
        lines[at.line] = `${single.slice(0, open + 1)}${joined}${single.slice(close)}`;
        return lines.join('\n');
    }

    // Multi-line: the last element line is the last non-empty line before `]`.
    let last = at.close - 1;
    while (last > at.line && lines[last].trim() === '') last--;
    const elementIndent = /^(\s*)/.exec(lines[last])?.[1] ?? `${at.indent}    `;
    if (last > at.line && !lines[last].trimEnd().endsWith(',')) lines[last] = `${lines[last].trimEnd()},`;
    lines.splice(at.close, 0, `${elementIndent}${entry},`);
    return lines.join('\n');
}

function expand(path: string, home: string): string {
    if (path === '~') return home;
    if (path.startsWith('~/')) return `${home.replace(/\/+$/, '')}/${path.slice(2)}`;
    return path;
}

function normalise(path: string): string {
    return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

function shorten(absolute: string, home: string): string {
    return absolute === home || absolute.startsWith(`${home}/`)
        ? `~${absolute.slice(home.length)}`
        : absolute;
}
