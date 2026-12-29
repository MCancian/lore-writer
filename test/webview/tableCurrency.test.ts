import { describe, expect, it, vi } from 'vitest';
import { protectTableCurrency } from '../../webview/tableCurrency.js';

function parser() {
    const render = vi.fn((input: string) => input);
    const lute = { Md2VditorDOM: render, SpinVditorDOM: render, Md2HTML: render };
    protectTableCurrency(lute);
    return { lute, render };
}

describe('table currency', () => {
    it('hides prices from the parser across adjacent and nonadjacent cells only during rendering', () => {
        const { lute, render } = parser();
        const md = [
            '| Area | Basic | Intermediate | Advanced |',
            '| --- | --- | --- | --- |',
            '| AI | **$1,000** Rent | **$8,000** Add | **$16,000** Train |',
            '| Expert | **$0** Consult | **TBD** Retain | **$15,000** Review |',
        ].join('\n');
        expect(lute.Md2VditorDOM(md)).toBe(md);
        expect(render.mock.calls[0][0]).not.toContain('$');
    });

    it('protects prices in preview, including rows without outer pipes', () => {
        const { lute, render } = parser();
        const md = 'First | Second\n--- | ---\n$10 | $20';
        expect(lute.Md2HTML(md)).toBe(md);
        expect(render.mock.calls[0][0]).not.toContain('$');
    });

    it('protects edited table cells when Vditor reparses HTML', () => {
        const { lute, render } = parser();
        const html = '<p>$2x$</p><table><tr><td><strong>$5</strong></td><td>$20</td></tr></table>';
        expect(lute.SpinVditorDOM(html)).toBe(html);
        expect(render.mock.calls[0][0].match(/\$/g)).toHaveLength(2);
    });

    it('ignores pipes in math outside Markdown tables', () => {
        const { lute, render } = parser();
        const md = 'Evaluate $2|x|$ here.\n\n| A | B |\n|---|---|\n| $1 | $2 |';
        lute.Md2VditorDOM(md);
        expect(render.mock.calls[0][0]).toContain('$2|x|$');
    });

    it('preserves literal escapes, numeric formulas, existing private characters and ordinary prose', () => {
        const { lute, render } = parser();
        const prefix = 'Pay $50.\n\n| A | B | C | D | E | F |\n|---|---|---|---|---|---|\n| \uE000 | \\$5 | $2x+1$ | $x$ | ';
        const md = prefix + '$12.50 | $0 |';
        expect(lute.Md2VditorDOM(md)).toBe(md);
        const masked = render.mock.calls[0][0];
        expect(masked.startsWith(prefix)).toBe(true);
        expect(masked.slice(prefix.length)).not.toContain('$');
    });
});
