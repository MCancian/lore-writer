/**
 * Coverage diagnostics, pure (ARCHITECTURE §1 row 8, §5.3). No `vscode` import,
 * no MCP SDK: `coverage.ts` performs the lookups and feeds the results back in.
 *
 * Two-tier check: a linked definition (`@citekey`) is verified with `get_item`;
 * an unlinked one is offered to `resolve_citation` as free text.
 */

import { LoreConfidence } from '../lore/types';
import { ParsedFootnotes } from '../footnotes/parse';

export type LookupResult =
    /** `get_item` on a linked definition. */
    | { kind: 'item'; found: boolean }
    /** `resolve_citation` on an unlinked definition. */
    | { kind: 'resolve'; confidence: LoreConfidence; citekey: string | null };

export type CoverageCode =
    | 'unknown-citekey'
    | 'unlinked-suggested'
    | 'unlinked-notfound'
    | 'orphan-ref'
    | 'orphan-def';

export interface CoverageFinding {
    line: number;
    endLine: number;
    severity: 'warning' | 'info';
    code: CoverageCode;
    message: string;
    suggestCitekey?: string;
    /** The footnote key the finding is about. */
    key: string;
}

export interface PlannedLookup {
    key: string;
    kind: 'item' | 'resolve';
    /** The citekey for `item`, the definition body for `resolve`. */
    arg: string;
}

/** One lookup per definition; empty bodies need none. */
export function planLookups(parsed: ParsedFootnotes): PlannedLookup[] {
    const out: PlannedLookup[] = [];
    for (const def of parsed.defs) {
        if (def.citekey) {
            out.push({ key: def.key, kind: 'item', arg: def.citekey });
        } else if (def.body.trim() !== '') {
            out.push({ key: def.key, kind: 'resolve', arg: def.body });
        }
    }
    return out;
}

const SUGGESTABLE: LoreConfidence[] = ['exact', 'high'];

export function coverageFindings(
    parsed: ParsedFootnotes,
    results: Map<string, LookupResult>,
): CoverageFinding[] {
    const findings: CoverageFinding[] = [];
    const orphanDefKeys = new Set(parsed.orphanDefs.map(d => d.key));

    for (const def of parsed.defs) {
        const at = { line: def.startLine, endLine: def.endLine, key: def.key };

        if (def.body.trim() === '') {
            findings.push({ ...at, severity: 'warning', code: 'orphan-def', message: 'Empty footnote' });
        } else if (def.citekey) {
            const result = results.get(def.key);
            if (result?.kind === 'item' && !result.found) {
                findings.push({
                    ...at, severity: 'warning', code: 'unknown-citekey',
                    message: `lore has no item '@${def.citekey}'`,
                });
            }
        } else {
            const result = results.get(def.key);
            const suggest = result?.kind === 'resolve' && result.citekey
                && SUGGESTABLE.includes(result.confidence) ? result.citekey : null;
            findings.push(suggest
                ? {
                    ...at, severity: 'info', code: 'unlinked-suggested',
                    message: `Unlinked note; lore suggests @${suggest}`, suggestCitekey: suggest,
                }
                : {
                    ...at, severity: 'warning', code: 'unlinked-notfound',
                    message: 'Note is not linked to a lore item',
                });
        }

        if (orphanDefKeys.has(def.key) && def.body.trim() !== '') {
            findings.push({
                ...at, severity: 'warning', code: 'orphan-def',
                message: `[^${def.key}] is defined but never referenced`,
            });
        }
    }

    for (const ref of parsed.orphanRefs) {
        findings.push({
            line: ref.line, endLine: ref.line, key: ref.key,
            severity: 'warning', code: 'orphan-ref',
            message: `[^${ref.key}] has no definition`,
        });
    }

    return findings.sort((a, b) => a.line - b.line || a.endLine - b.endLine);
}
