/** Reading `lore articles scan` output. Pure; the process itself lives in `cli.ts`. */

/** The trailing `N footnotes, N linked, N unlinked` summary line, if present. */
export function scanSummary(stdout: string): string | undefined {
    const lines = stdout.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '');
    for (let i = lines.length - 1; i >= 0; i--) {
        if (/^\d+ footnotes, \d+ linked, \d+ unlinked$/.test(lines[i])) return lines[i];
    }
    return undefined;
}

/**
 * `lore articles scan` exits 1 with this line when the roots array is empty
 * (`lore/src/lore/cli/articles.py:articles_scan`).
 */
export function saysNoRoots(output: string): boolean {
    return /No article roots configured/.test(output);
}
