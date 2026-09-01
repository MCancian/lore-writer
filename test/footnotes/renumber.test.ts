import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { renumberFootnotes, type RenumberDocument, type TextEditLike } from '../../src/footnotes/renumber';

function buildDocument(content: string): RenumberDocument {
    const lines = content.split('\n');
    return {
        lineCount: lines.length,
        lineAt: (i: number) => ({ text: lines[i] }),
        eol: '\n',
    };
}

/**
 * Apply the edits renumberFootnotes emits back to the source string.
 * Edits are line-scoped replacements, deletes (newText='') or end-of-doc inserts.
 */
function applyEdits(content: string, edits: TextEditLike[]): string {
    const lines = content.split('\n');

    const dels = edits
        .filter(e => e.newText === '')
        .sort((a, b) => b.range.start.line - a.range.start.line);

    const reps = edits
        .filter(e => e.newText !== '' &&
            !(e.range.start.line === e.range.end.line &&
                e.range.start.character === e.range.end.character))
        .sort((a, b) => b.range.start.line - a.range.start.line);

    const ins = edits.filter(e =>
        e.newText !== '' &&
        e.range.start.line === e.range.end.line &&
        e.range.start.character === e.range.end.character);

    for (const e of dels) {
        lines.splice(e.range.start.line, e.range.end.line - e.range.start.line + 1);
    }
    for (const e of reps) {
        lines[e.range.start.line] = e.newText;
    }
    for (const e of ins) {
        lines[e.range.start.line] += e.newText;
    }

    return lines.join('\n');
}

function renumber(content: string): string {
    return applyEdits(content, renumberFootnotes(buildDocument(content)));
}

function expectNoDuplicateKeys(result: string) {
    const seen = new Set<string>();
    for (const m of result.matchAll(/^\[\^([^\]]+)\]:/gm)) {
        expect(seen.has(m[1]), `duplicate definition key [^${m[1]}]`).toBe(false);
        seen.add(m[1]);
    }
}

function expectAllBodyRefsHaveDef(result: string) {
    const defined = new Set<string>();
    for (const m of result.matchAll(/^\[\^([^\]]+)\]:/gm)) defined.add(m[1]);

    let inCodeBlock = false;
    for (const line of result.split('\n')) {
        if (/^ {0,3}(```|~~~)/.test(line)) {
            inCodeBlock = !inCodeBlock;
            continue;
        }
        if (inCodeBlock) continue;              // fenced refs are left alone by design
        if (/^\[\^[^\]]+\]:/.test(line)) continue; // definition lines
        for (const m of line.matchAll(/\[\^([^\]]+)\]/g)) {
            expect(defined.has(m[1]), `body ref [^${m[1]}] has no definition`).toBe(true);
        }
    }
}

describe('renumber', () => {

    it('renumbers out-of-order keys to sequential body-appearance order', () => {
        const result = renumber([
            'See here[^b] and here[^a].',
            '',
            '[^a]: Alpha note.',
            '[^b]: Beta note.',
        ].join('\n'));

        expect(result).toContain('[^1]: Beta note.');
        expect(result).toContain('[^2]: Alpha note.');
        expectNoDuplicateKeys(result);
        expectAllBodyRefsHaveDef(result);
    });

    it('emits a single definition when the same key is cited twice', () => {
        const result = renumber([
            'First[^x] and second[^x].',
            '',
            '[^x]: The note.',
        ].join('\n'));

        expectNoDuplicateKeys(result);
        expectAllBodyRefsHaveDef(result);
        expect([...result.matchAll(/^\[\^[^\]]+\]:/gm)]).toHaveLength(1);

        const bodyNums = [...result.matchAll(/\[\^(\d+)\]/g)].map(m => m[1]);
        expect(bodyNums[0]).toBe(bodyNums[1]);
    });

    it('rewrites cross-references inside definition bodies', () => {
        const result = renumber([
            'See[^a] and[^b].',
            '',
            '[^a]: See also [^b].',
            '[^b]: The other note.',
        ].join('\n'));

        expectNoDuplicateKeys(result);
        expectAllBodyRefsHaveDef(result);

        const bNum = result.match(/^\[\^(\d+)\]: The other note\./m)?.[1];
        expect(bNum).toBeTruthy();
        const aDefLine = result.match(/^\[\^(\d+)\]: See also \[\^(\d+)\]\./m);
        expect(aDefLine).toBeTruthy();
        expect(aDefLine![2]).toBe(bNum);
    });

    it('preserves multi-line definitions intact', () => {
        const result = renumber([
            'Cite[^1].',
            '',
            '[^1]: Line one.',
            '       Line two.',
            '       Line three.',
        ].join('\n'));

        expectNoDuplicateKeys(result);
        expect(result).toContain('Line two.');
        expect(result).toContain('Line three.');
    });

    it('preserves orphan definitions with their original label', () => {
        const result = renumber([
            'Cite[^a].',
            '',
            '[^a]: Used note.',
            '[^z]: Orphan — no body ref.',
        ].join('\n'));

        expectNoDuplicateKeys(result);
        expect(result).toContain('[^z]: Orphan');
    });

    it('ignores footnote-like syntax inside fenced code blocks', () => {
        const result = renumber([
            'Real[^1].',
            '',
            '```',
            '[^fake] inside fence — not a ref.',
            '```',
            '',
            '[^1]: Real note.',
        ].join('\n'));

        expect(result).toContain('[^fake]');
        expectNoDuplicateKeys(result);
        expectAllBodyRefsHaveDef(result);
    });

    it('produces no edits for a document with no footnotes', () => {
        const edits = renumberFootnotes(buildDocument('Just plain text.\n\nNo footnotes.'));
        expect(edits).toHaveLength(0);
    });

    // Phase 1 target: the parser must skip inline code spans and reject non-key
    // characters. ARCHITECTURE.md §1 row 5. design-mangled.md is the original
    // that a save mangled: `[^\]]+` became `[^2]` and two empty definitions were
    // appended.
    it.skip('leaves inline-code [^1] alone', () => {
        const fixture = readFileSync(join(__dirname, '../fixtures/design-mangled.md'), 'utf8');
        expect(renumber(fixture)).toBe(fixture);
    });
});
