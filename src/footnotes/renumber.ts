/**
 * Footnote renumbering. Pure: no `vscode` import, so it is unit-testable.
 *
 * Ported unchanged from vscode-office `src/service/markdownService.ts`.
 * Phase 1 replaces the ad-hoc regexes with the shared parser in `parse.ts`;
 * until then this keeps the fork's behaviour byte for byte.
 */

export interface RenumberLine {
    text: string;
}

/** The slice of `vscode.TextDocument` this module needs. */
export interface RenumberDocument {
    lineCount: number;
    lineAt(index: number): RenumberLine;
    eol: '\n' | '\r\n';
}

export interface Position {
    line: number;
    character: number;
}

export interface Range {
    start: Position;
    end: Position;
}

/** Shape-compatible with `vscode.TextEdit`; `extension.ts` converts. */
export interface TextEditLike {
    range: Range;
    newText: string;
}

interface FootnoteDef {
    newId: number;
    startLine: number;
    endLine: number;
    lines: string[];
}

const FENCE = /^ {0,3}(```|~~~)/;
const DEF_LINE = /^\[\^([^\]]+)\]:(.*)/;
const DEF_PREFIX = /^\[\^([^\]]+)\]:/;
const REF = /\[\^([^\]]+)\]/g;

function lineRange(doc: RenumberDocument, line: number): Range {
    const length = doc.lineAt(line).text.length;
    return { start: { line, character: 0 }, end: { line, character: length } };
}

function replace(range: Range, newText: string): TextEditLike {
    return { range, newText };
}

export function renumberFootnotes(document: RenumberDocument): TextEditLike[] {
    let counter = 1;
    // Maps each footnote key to a single sequential number, assigned on first body
    // appearance. One number per key (not per occurrence) means the definition is
    // emitted once, so a key cited twice cannot produce duplicate definitions.
    const idMap = new Map<string, number>();
    let inCodeBlock = false;

    // First pass: collect references in order of first appearance.
    for (let i = 0; i < document.lineCount; i++) {
        const lineText = document.lineAt(i).text;

        if (FENCE.test(lineText)) {
            inCodeBlock = !inCodeBlock;
            continue;
        }
        if (inCodeBlock) continue;
        if (DEF_PREFIX.test(lineText)) continue; // definition lines are pass 2

        for (const match of lineText.matchAll(REF)) {
            const id = match[1];
            if (!idMap.has(id)) idMap.set(id, counter++);
        }
    }

    const edits: TextEditLike[] = [];
    if (idMap.size === 0) return edits;

    const definitions: FootnoteDef[] = [];
    let currentDefs: FootnoteDef[] = [];
    inCodeBlock = false;

    for (let i = 0; i < document.lineCount; i++) {
        const lineText = document.lineAt(i).text;

        if (FENCE.test(lineText)) {
            inCodeBlock = !inCodeBlock;
            currentDefs = [];
            continue;
        }
        if (inCodeBlock) {
            currentDefs = [];
            continue;
        }

        const defMatch = lineText.match(DEF_LINE);

        if (defMatch) {
            const id = defMatch[1];
            // A definition with no body reference keeps its original label and
            // sorts after every referenced definition.
            const hasRef = idMap.has(id);
            currentDefs = [];

            const newId = hasRef ? idMap.get(id)! : counter++;
            const replacedRest = defMatch[2].replace(REF, (match, key) =>
                idMap.has(key) ? `[^${idMap.get(key)!}]` : match);
            // Markdown requires a space after the colon.
            const restWithSpace = replacedRest.startsWith(' ') ? replacedRest : ` ${replacedRest}`;
            const label = hasRef ? `${newId}` : id;

            const def: FootnoteDef = {
                newId,
                startLine: i,
                endLine: i,
                lines: [`[^${label}]:${restWithSpace}`],
            };
            definitions.push(def);
            currentDefs.push(def);
            continue;
        }

        const isContinuation = currentDefs.length > 0 &&
            (lineText.trim() === '' || /^[ \t]/.test(lineText));

        // Rewrite every reference in body lines; all occurrences of a key map to
        // the same number.
        let hasReplaced = false;
        const replacedLine = lineText.replace(REF, (match, key) => {
            if (idMap.has(key)) {
                hasReplaced = true;
                return `[^${idMap.get(key)!}]`;
            }
            return match;
        });

        if (isContinuation) {
            for (const def of currentDefs) {
                def.endLine = i;
                def.lines.push(replacedLine);
            }
        } else {
            currentDefs = [];
            if (hasReplaced) edits.push(replace(lineRange(document, i), replacedLine));
        }
    }

    // Delete the original definition blocks.
    const deletedRanges = new Set<string>();
    for (const def of definitions) {
        if (def.startLine < 0) continue;
        const rangeKey = `${def.startLine}-${def.endLine}`;
        if (deletedRanges.has(rangeKey)) continue;
        deletedRanges.add(rangeKey);
        edits.push({
            range: {
                start: { line: def.startLine, character: 0 },
                // End of the last line including its break.
                end: { line: def.endLine, character: document.lineAt(def.endLine).text.length + 1 },
            },
            newText: '',
        });
    }

    // Create empty definitions for references that have none.
    const definedIds = new Set(definitions.map(d => d.newId));
    for (const newId of idMap.values()) {
        if (!definedIds.has(newId)) {
            definitions.push({ newId, startLine: -1, endLine: -1, lines: [`[^${newId}]: `] });
        }
    }

    definitions.sort((a, b) => a.newId - b.newId);

    const eol = document.eol;
    let sortedText: string = eol; // one blank line before the footnote block
    for (const def of definitions) {
        while (def.lines.length > 1 && def.lines[def.lines.length - 1].trim() === '') {
            def.lines.pop();
        }
        sortedText += def.lines.join(eol) + eol + eol;
    }
    sortedText = sortedText.substring(0, sortedText.length - eol.length);

    const lastLine = document.lineCount - 1;
    const endOfDoc: Position = { line: lastLine, character: document.lineAt(lastLine).text.length };
    edits.push({ range: { start: endOfDoc, end: endOfDoc }, newText: sortedText });

    return edits;
}
