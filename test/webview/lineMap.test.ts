import { describe, expect, it } from 'vitest';
import { mapLines } from '../../webview/lineMap.js';

const text = (value: string) => ({ kind: 'text', text: value });

describe('mapLines', () => {
    it('numbers blocks by source line, skipping blank lines and markup', () => {
        const source = '# Head\n\nPara[^1] *one* [link](http://a.b/c)\nwrapped\n\n\n- [ ] a\n  1. b\n> q\n';
        const items = ['Head', 'Para one link', 'wrapped', 'a', 'b', 'q'].map(text);
        expect(mapLines(source, items)).toEqual([1, 3, 4, 7, 8, 9]);
    });

    it('counts CRLF line endings once', () => {
        expect(mapLines('a\r\n\r\nb', [text('a'), text('b')])).toEqual([1, 3]);
    });

    it('numbers repeated text in document order', () => {
        expect(mapLines('- a\n- a\n\na', [text('a'), text('a'), text('a')])).toEqual([1, 2, 4]);
    });

    it('starts frontmatter, code and math at the opening fence', () => {
        const source = '---\ntitle: x\n---\n\n```js\n# a\n\n[^1]: b\n```\n\n$$\nx\n$$\n\nend';
        const code = (value: string) => ({ kind: 'code', text: value });
        const fence = () => ({ kind: 'fence', text: '' });
        expect(mapLines(source, [fence(), code('title: x'), fence(), code('# a'), code('[^1]: b'), fence(), code('x'), text('end')]))
            .toEqual([1, 2, 5, 6, 8, 11, 12, 15]);
    });

    it('starts an indented code block at its first line', () => {
        expect(mapLines('a\n\n    code\n\nb', [text('a'), { kind: 'fence', text: '' }, { kind: 'code', text: 'code' }, text('b')]))
            .toEqual([1, 3, 3, 5]);
    });

    it('skips table delimiter rows and setext underlines', () => {
        const source = 'Title\n---\n\n| a | b |\n|---|:-:|\n| 1 | 2 |\n\n---\n\nend';
        expect(mapLines(source, [text('Title'), text('ab'), text('12'), { kind: 'hr', text: '' }, text('end')]))
            .toEqual([1, 4, 6, 8, 10]);
    });

    it('finds footnote definitions by label wherever they are rendered', () => {
        const source = 'a[^2]\n\n[^1]: One.\n\n    more\n\nb[^1]\n\n[^2]: Two.\n';
        const items = [
            text('a'), text('b'),
            { kind: 'text', text: 'Two.', note: 0, label: '^2' },
            { kind: 'text', text: 'One.', note: 1, label: '^1' },
            { kind: 'text', text: 'more', note: 1, label: '^1' },
        ];
        expect(mapLines(source, items)).toEqual([1, 7, 9, 3, 5]);
    });

    it('finds unlabelled footnotes, as Preview renders them, by their text', () => {
        const items = [text('a'), { kind: 'text', text: 'Two.', note: 0 }, { kind: 'text', text: 'One.', note: 1 }];
        expect(mapLines('a[^y][^x]\n\n[^x]: One.\n[^y]: Two.', items)).toEqual([1, 4, 3]);
    });

    it('finds link reference definitions by label', () => {
        expect(mapLines('a\n\n[r]: http://x.y\n\nb', [text('a'), { kind: 'ref', text: '[r]: http://x.y' }, text('b')]))
            .toEqual([1, 3, 5]);
    });

    it('keeps later numbers right past text that does not match', () => {
        // An edited paragraph, an image, and source that renders nothing.
        const source = 'one two\n\n![alt](a.png)\n\n<!-- hidden -->\n\nend';
        expect(mapLines(source, [text('one twoXYZ!'), text(''), text('end')])).toEqual([1, 3, 7]);
    });

    it('leaves a block without a source line unnumbered', () => {
        expect(mapLines('a\nb', [text('a'), text('not in the file'), text('b')])).toEqual([1, null, 2]);
        expect(mapLines('', [text('a')])).toEqual([null]);
    });
});
