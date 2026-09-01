import { describe, it, expect } from 'vitest';
// Plain ES module shipped to the webview; no vscode, no DOM.
import { applyDefinition, nextValueAfterMarker } from '../../webview/footnoteInsert.js';

describe('applyDefinition', () => {

    it('appends at the end after a blank line when the offset is null', () => {
        expect(applyDefinition('Body.[^1]\n', '[^1]: @k Note.', null))
            .toBe('Body.[^1]\n\n[^1]: @k Note.\n');
    });

    it('keeps a single blank line when the value already ends in one', () => {
        expect(applyDefinition('Body.[^1]\n\n', '[^1]: @k Note.', null))
            .toBe('Body.[^1]\n\n[^1]: @k Note.\n');
    });

    it('adds both newlines when the value has no trailing newline', () => {
        expect(applyDefinition('Body.[^1]', '[^1]: @k Note.', null))
            .toBe('Body.[^1]\n\n[^1]: @k Note.\n');
    });

    it('writes the line alone into an empty value', () => {
        expect(applyDefinition('', '[^1]: @k Note.', null)).toBe('[^1]: @k Note.\n');
    });

    it('inserts at a given offset as its own line', () => {
        const value = 'Body.[^1]\n\n[^1]: one\nTail\n';
        expect(applyDefinition(value, '[^2]: two', 21))
            .toBe('Body.[^1]\n\n[^1]: one\n[^2]: two\nTail\n');
    });

    it('clamps an offset past the end', () => {
        expect(applyDefinition('a\n', '[^1]: x', 999)).toBe('a\n[^1]: x\n');
    });

    it('uses CRLF when the value does', () => {
        expect(applyDefinition('Body.[^1]\r\n', '[^1]: n', null))
            .toBe('Body.[^1]\r\n\r\n[^1]: n\r\n');
    });
});

describe('nextValueAfterMarker', () => {

    it('inserts the marker at the caret offset', () => {
        expect(nextValueAfterMarker('A claim.\n', '[^1]', 8)).toBe('A claim.[^1]\n');
    });

    it('appends at the end when the caret offset is null', () => {
        expect(nextValueAfterMarker('A claim.', '[^1]', null)).toBe('A claim.[^1]');
    });

    it('clamps a caret offset outside the value', () => {
        expect(nextValueAfterMarker('ab', '[^1]', -5)).toBe('[^1]ab');
        expect(nextValueAfterMarker('ab', '[^1]', 99)).toBe('ab[^1]');
    });
});
