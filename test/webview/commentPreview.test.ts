import { describe, expect, it } from 'vitest';
import { commentBody } from '../../webview/commentPreview.js';

describe('WYSIWYG comment preview', () => {
    it('retains the heading, bullets, line breaks and indentation of a standalone comment', () => {
        const body = 'Recommended additions · Paragraph 1\n- First\n  - Detail\n- Second';
        expect(commentBody('<!-- ' + body + '\n-->')).toBe(body);
    });

    it('accepts short and empty comments and leaves markup literal', () => {
        expect(commentBody('  <!--review-->  ')).toBe('review');
        expect(commentBody('<!---->')).toBe('');
        expect(commentBody('<!-- <b>**Note**</b> &amp; -->')).toBe('<b>**Note**</b> &amp;');
    });

    it('leaves other HTML, mixed content and incomplete comments to Vditor', () => {
        for (const source of [
            '<div>text</div>', '<!-- incomplete', '<!-- note -->tail',
            '<!-- note --><b>text</b><!-- again -->', '`<!-- code -->`',
        ]) expect(commentBody(source)).toBeNull();
    });
});
