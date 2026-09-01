import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { renumberFootnotes, type RenumberDocument, type TextEditLike } from '../../src/footnotes/renumber';
import { parseFootnotes } from '../../src/footnotes/parse';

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
 * Phase 1: at most one edit, a whole-line-range replacement (see DECISIONS).
 */
function applyEdits(content: string, edits: TextEditLike[]): string {
    const lines = content.split('\n');
    for (const e of [...edits].sort((a, b) => b.range.start.line - a.range.start.line)) {
        lines.splice(
            e.range.start.line,
            e.range.end.line - e.range.start.line + 1,
            ...e.newText.split('\n'));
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
    const p = parseFootnotes(result);
    expect(p.orphanRefs.map(r => r.key)).toEqual([]);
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

    it('leaves inline-code [^1] alone', () => {
        // design-mangled.md is design.md after a save by the fork's parser: the
        // regex text `[^\]]+` became `[^2]` and two empty definitions were
        // appended. Every `[^n]` in it sits inside a code span, so nothing in the
        // body may change. The two stray definitions are unreferenced, so they
        // stay with their original keys; the only edit is the blank line the
        // canonical definition block needs in front of it.
        const fixture = readFileSync(join(__dirname, '../fixtures/design-mangled.md'), 'utf8');
        const result = renumber(fixture);
        const body = (t: string) => t.split('\n').slice(0, 132).join('\n');
        expect(body(result)).toBe(body(fixture));
        expect(result.split('\n').slice(132)).toEqual(['', '[^1]: ', '', '[^2]: ', '']);
    });

    it('makes no edit to the unmangled original', () => {
        // ARCHITECTURE.md §7 Phase 1 acceptance: saving a copy of the original
        // design.md changes nothing.
        const fixture = readFileSync(join(__dirname, '../fixtures/design-original.md'), 'utf8');
        expect(renumberFootnotes(buildDocument(fixture))).toHaveLength(0);
    });

    it('preserves @citekey body byte-for-byte', () => {
        const result = renumber([
            'Cite[^b] then[^a].',
            '',
            '[^a]: @smith2020 Smith, *Title* (Press, 2020), 12–14.',
            '[^b]: @article:some-slug Free text.',
        ].join('\n'));
        expect(result).toContain('[^1]: @article:some-slug Free text.');
        expect(result).toContain('[^2]: @smith2020 Smith, *Title* (Press, 2020), 12–14.');
    });

    it('idempotent on canonical text', () => {
        const canonical = [
            'One[^1] and two[^2].',
            '',
            '[^1]: First.',
            '',
            '[^2]: Second.',
            '',
        ].join('\n');
        expect(renumberFootnotes(buildDocument(canonical))).toHaveLength(0);
        expect(renumber(canonical)).toBe(canonical);
    });

    it('unreferenced definitions kept with original key', () => {
        const result = renumber([
            'Cite[^a].',
            '',
            '[^zz]: Orphan one.',
            '[^a]: Used.',
            '[^y]: Orphan two.',
        ].join('\n'));
        const defKeys = [...result.matchAll(/^\[\^([^\]]+)\]:/gm)].map(m => m[1]);
        expect(defKeys).toEqual(['1', 'zz', 'y']);
    });

    it('keeps multi-line continuation lines', () => {
        const result = renumber([
            'Cite[^a].',
            '',
            '[^a]: Line one.',
            '    Line two.',
            '',
            '    Line three.',
        ].join('\n'));
        expect(result.split('\n').slice(-4)).toEqual([
            '[^1]: Line one.', '    Line two.', '', '    Line three.',
        ]);
    });

    it('appends an empty definition for a dangling ref', () => {
        expect(renumber('Dangling[^x] ref.')).toBe('Dangling[^1] ref.\n\n[^1]: ');
    });

    it('does not renumber refs inside fenced blocks', () => {
        const result = renumber([
            '```',
            '[^99] fenced',
            '```',
            'Real[^a].',
            '',
            '[^a]: Note.',
        ].join('\n'));
        expect(result).toContain('[^99] fenced');
        expect(result).toContain('[^1]: Note.');
    });
});

describe('renumber › pairing', () => {
    for (const name of ['design-mangled.md', 'design-original.md']) {
        it(`${name}: refs and defs pair 1:1, defs at the end in ref order`, () => {
            const src = readFileSync(join(__dirname, '../fixtures', name), 'utf8');
            const out = renumber(src);
            const p = parseFootnotes(out);
            expect(p.orphanRefs).toHaveLength(0);

            const order: string[] = [];
            for (const r of p.refs) if (!order.includes(r.key)) order.push(r.key);
            expect(p.defs.map(d => d.key).slice(0, order.length)).toEqual(order);

            if (p.defs.length > 0) {
                const first = p.defs[0].startLine;
                for (const d of p.defs) expect(d.startLine).toBeGreaterThanOrEqual(first);
                const last = p.defs[p.defs.length - 1].endLine;
                expect(out.split('\n').slice(last + 1).every(l => l.trim() === '')).toBe(true);
            }
        });
    }
});
