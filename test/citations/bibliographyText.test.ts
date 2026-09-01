import { describe, it, expect } from 'vitest';
import { insertBibliography, BIB_START, BIB_END } from '../../src/citations/bibliographyText';

const A = 'Adams, John. *Alpha*. Press, 2001.';
const B = 'Brown, Mary. *Beta*. Press, 2002.';

describe('insertBibliography', () => {

    it('matches lore cite.py sentinels', () => {
        expect(BIB_START).toBe('<!-- lore:bibliography:start (DO NOT EDIT INSIDE THIS BLOCK) -->');
        expect(BIB_END).toBe('<!-- lore:bibliography:end -->');
    });

    it('appends fence when absent', () => {
        expect(insertBibliography('Prose.\n', [A, B]))
            .toBe(`Prose.\n\n${BIB_START}\n${A}\n${B}\n${BIB_END}\n`);
    });

    it('appends fence when absent and text has no trailing newline', () => {
        expect(insertBibliography('Prose.', [A]))
            .toBe(`Prose.\n\n${BIB_START}\n${A}\n${BIB_END}\n`);
    });

    it('replaces only inside fence', () => {
        const before = `Prose.\n\n${BIB_START}\nStale entry.\n${BIB_END}\n\nAfter.\n`;
        expect(insertBibliography(before, [A]))
            .toBe(`Prose.\n\n${BIB_START}\n${A}\n${BIB_END}\n\nAfter.\n`);
    });

    it('leaves prose outside fence untouched', () => {
        const before = `Head [^1]\n\n${BIB_START}\nold\n${BIB_END}\n\nTail paragraph.\n`;
        const after = insertBibliography(before, [B]);
        expect(after.startsWith('Head [^1]\n\n')).toBe(true);
        expect(after.endsWith('\n\nTail paragraph.\n')).toBe(true);
    });

    it('is idempotent', () => {
        const once = insertBibliography('Prose.\n', [B, A]);
        expect(insertBibliography(once, [B, A])).toBe(once);
    });

    it('emits entries sorted', () => {
        expect(insertBibliography('Prose.\n', [B, A]))
            .toBe(`Prose.\n\n${BIB_START}\n${A}\n${B}\n${BIB_END}\n`);
    });

    it('adds no heading of its own', () => {
        expect(insertBibliography('Prose.\n', [A])).not.toContain('## Bibliography');
    });

    it('writes an empty region for no entries', () => {
        expect(insertBibliography('Prose.\n', []))
            .toBe(`Prose.\n\n${BIB_START}\n\n${BIB_END}\n`);
    });
});
