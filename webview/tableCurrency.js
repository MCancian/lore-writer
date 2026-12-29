// Lute pairs dollar signs before splitting a row at pipes. Hide currency
// only during the synchronous parse so the DOM and saved Markdown keep "$".
function markdownCells(source, mask) {
    const lines = source.split('\n');
    for (let i = 1; i < lines.length; i++) {
        // Anchor the table at its delimiter row. Prose and formulas can contain pipes too.
        if (!lines[i].includes('|') || !/^[\s|:-]+$/.test(lines[i]) || !lines[i].includes('-')) continue;
        if (!lines[i - 1].includes('|')) continue;
        lines[i - 1] = lines[i - 1].replace(/[^|]+/g, mask);
        while (lines[i + 1]?.includes('|')) {
            i++;
            lines[i] = lines[i].replace(/[^|]+/g, mask);
        }
    }
    return lines.join('\n');
}

function htmlCells(source, mask) {
    return source.replace(/<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>/gi, mask);
}

function renderCells(render, cells) {
    return (source, ...args) => {
        if (!/\$\d/.test(source)) return render(source, ...args);

        let marker = '\uE000';
        while (source.includes(marker)) marker += '\uE001';

        // Leave escaped dollars and formulas closed inside the same cell alone.
        const masked = cells(source, cell =>
            cell.replace(/(?<![\\$])\$(?=\d)(?![^$]*\$(?!\d))/g, marker));
        if (masked === source) return render(source, ...args);
        return render(masked, ...args).replaceAll(marker, '$');
    };
}

export function protectTableCurrency(lute) {
    // Opening, setValue and preview parse Markdown. Typing reparses table HTML.
    lute.Md2VditorDOM = renderCells(lute.Md2VditorDOM.bind(lute), markdownCells);
    lute.Md2HTML = renderCells(lute.Md2HTML.bind(lute), markdownCells);
    lute.SpinVditorDOM = renderCells(lute.SpinVditorDOM.bind(lute), htmlCells);
}
