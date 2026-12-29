// Maps rendered blocks to Markdown source lines. Vditor keeps no source
// positions, so both sides are reduced to letters and digits and aligned in
// document order. Pure: no DOM.

function plainKey(text) {
    return text.replace(/[^\p{L}\p{N}]/gu, '');
}

function markdownKey(line) {
    let text = line;
    for (let previous = null; previous !== text;) {
        previous = text;
        text = text.replace(/^\s*(?:>|[-*+](?:\s+|$)|\d+[.)](?:\s+|$)|#{1,6}(?:\s+|$)|\[[ xX]\]\s+)/, '');
    }
    return plainKey(text
        .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, '')
        .replace(/\[\^[^\]]+\]/g, '')
        .replace(/\](?:\([^)]*\)|\[[^\]]*\])/g, '')
        .replace(/<\/?[a-zA-Z][^>]*>/g, '')
        .replace(/&#?\w+;/g, ''));
}

const isRule = line => /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line);
const isDelimiterRow = line => /^[\s|:-]+$/.test(line) && line.includes('|') && line.includes('-');
const isUnderline = (line, above) => /^ {0,3}(?:=+|-+)\s*$/.test(line) && !!above?.trim()
    && !/^\s*(?:[-*+>|]|#{1,6}\s|\d+[.)]\s)/.test(above);

/** The source lines that can render something: { line, kind, key }. */
function scan(source) {
    const lines = source.split(/\r\n|\r|\n/);
    const body = [];
    const notes = [];
    const refs = new Map();
    let close = null; // matches the end of the open fence
    let note = null;
    lines.forEach((text, index) => {
        const line = index + 1;
        const add = (kind, key) => (note ? note.lines : body).push({ line, kind, key });
        if (close) {
            if (close.test(text)) close = null;
            else if (text.trim()) add('code', plainKey(text));
            return;
        }
        if (!text.trim()) return;
        if (note && !/^(?: {2,}|\t)/.test(text) && !lines[index - 1].trim()) note = null;

        const definition = /^ {0,3}\[(\^[^\]]+)\]:(.*)$/.exec(text);
        if (definition) {
            note = { label: definition[1], lines: [] };
            notes.push(note);
            add('text', markdownKey(definition[2]));
            return;
        }
        const ref = /^ {0,3}\[([^\]]+)\]:\s*\S/.exec(text);
        if (ref) {
            if (!refs.has(ref[1])) refs.set(ref[1], line);
            return;
        }
        const fence = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}|~{3,})(.*)$/.exec(text);
        if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
            close = new RegExp(`^[\\s>]*${fence[1][0]}{${fence[1].length},}\\s*$`);
            return add('fence', '');
        }
        if (/^\s*\$\$\s*$/.test(text)) {
            close = /\$\$\s*$/;
            return add('fence', '');
        }
        if (index === 0 && /^---\s*$/.test(text) && lines.some((l, i) => i > 0 && /^---\s*$/.test(l))) {
            close = /^---\s*$/;
            return add('fence', '');
        }
        if (isDelimiterRow(text) || isUnderline(text, lines[index - 1]) || /^[\s>]+$/.test(text)) return;
        if (isRule(text)) return add('hr', '');
        add('text', markdownKey(text));
    });
    return { body, notes, refs };
}

function itemKey({ kind, text }) {
    return kind === 'html' ? markdownKey(text) : plainKey(text);
}

// Code can be indented rather than fenced, so its lines may scan as text.
const slot = (kind, key) => kind === 'fence' || kind === 'hr' ? `<${kind}>` : key;

function similar(a, b) {
    const longest = Math.max(a.length, b.length);
    const shortest = Math.min(a.length, b.length);
    let start = 0;
    while (start < shortest && a[start] === b[start]) start++;
    let end = 0;
    while (end < shortest - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    return longest > 0 && (start + end) / longest >= 0.5;
}

/** Aligns items with lines in order; assign(item, line) is called per match. */
function align(items, lines, assign) {
    const wanted = items.map(item => slot(item.kind, itemKey(item)));
    const found = lines.map(line => slot(line.kind, line.key));
    const positions = new Map();
    found.forEach((key, j) => {
        if (!positions.has(key)) positions.set(key, []);
        positions.get(key).push(j);
    });

    // Between two exact matches: pair what is left if the counts agree,
    // otherwise only what still looks alike (the paragraph being typed in).
    const fill = (i, iEnd, j, jEnd) => {
        const paired = iEnd - i === jEnd - j;
        for (; i < iEnd; i++) {
            for (let k = j; k < jEnd; k++) {
                const alike = wanted[i] === found[k] || similar(wanted[i], found[k]);
                if (!alike && !(paired && k === j)) continue;
                if (paired && k !== j) break;
                assign(items[i], lines[k].line);
                j = k + 1;
                break;
            }
        }
    };

    let i = 0;
    let j = 0;
    while (i < items.length && j < lines.length) {
        if (wanted[i] === found[j]) {
            assign(items[i++], lines[j++].line);
            continue;
        }
        // Resume at the nearest exact match, counting skips on both sides.
        let best = null;
        for (let di = 0; i + di < items.length && (!best || di < best.cost); di++) {
            if (!wanted[i + di]) continue;
            const next = positions.get(wanted[i + di])?.find(position => position >= j);
            if (next === undefined) continue;
            const cost = di + next - j;
            if (!best || cost < best.cost) best = { cost, i: i + di, j: next };
        }
        const end = best ?? { i: items.length, j: lines.length };
        fill(i, end.i, j, end.j);
        ({ i, j } = end);
    }
}

/**
 * 1-based source line of each rendered item, or null when it has none.
 * item: { kind: 'text' | 'html' | 'code' | 'fence' | 'hr' | 'ref', text, note?, label? }.
 * Items of one footnote definition share `note`; `label` is "^1" when known.
 */
export function mapLines(source, items) {
    const { body, notes, refs } = scan(source);
    const result = new Map();
    const assign = (item, line) => result.set(item, line);

    align(items.filter(item => item.note === undefined && item.kind !== 'ref'), body, assign);

    for (const item of items) {
        if (item.kind !== 'ref') continue;
        const label = /^\s*\[([^\]]+)\]:/.exec(item.text)?.[1];
        if (refs.has(label)) assign(item, refs.get(label));
    }

    const groups = new Map();
    for (const item of items) {
        if (item.note === undefined) continue;
        if (!groups.has(item.note)) groups.set(item.note, []);
        groups.get(item.note).push(item);
    }
    const unused = new Set(notes);
    for (const group of groups.values()) {
        const candidates = [...unused];
        const key = itemKey(group[0]);
        const note = group[0].label !== undefined
            ? candidates.find(({ label }) => label === group[0].label)
            : candidates.find(({ lines }) => lines[0].key === key)
                ?? candidates.find(({ lines }) => similar(lines[0].key, key));
        if (!note) continue;
        unused.delete(note);
        align(group, note.lines, assign);
    }

    return items.map((item, index) => {
        const next = items[index + 1];
        if (!result.has(item) && item.kind === 'fence' && next?.kind === 'code') return result.get(next) ?? null;
        return result.get(item) ?? null;
    });
}
