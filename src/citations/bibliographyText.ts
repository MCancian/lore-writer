/**
 * The sentinel-fenced bibliography region (D4). Pure: no `vscode` import.
 *
 * Byte-for-byte the behaviour of lore's `insert_bibliography` in
 * `src/lore/cite.py`, so `lore bib --write` and this command can both maintain
 * the same block. lore adds no heading, so neither do we. `chicago-bib` output
 * carries no `@citekey` token (only `chicago-note` does), so entries go in
 * verbatim, sorted the way `lore bib` sorts its citekeys.
 */

export const BIB_START = '<!-- lore:bibliography:start (DO NOT EDIT INSIDE THIS BLOCK) -->';
export const BIB_END = '<!-- lore:bibliography:end -->';

/**
 * `text` with the bibliography region set to `entries`. Replaces the content
 * between the sentinels when both are present, otherwise appends a fenced
 * region. Prose outside the fence is never touched; running twice with the same
 * entries is a no-op.
 */
export function insertBibliography(text: string, entries: string[]): string {
    const body = [...entries].sort((a, b) => a.localeCompare(b)).join('\n');
    const block = `${BIB_START}\n${body}\n${BIB_END}`;

    const start = text.indexOf(BIB_START);
    const end = text.indexOf(BIB_END);
    if (start !== -1 && end !== -1 && end > start) {
        return text.slice(0, start) + block + text.slice(end + BIB_END.length);
    }
    const sep = text.endsWith('\n') ? '' : '\n';
    return `${text}${sep}\n${block}\n`;
}
