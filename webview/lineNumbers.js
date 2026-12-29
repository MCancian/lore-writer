import { mapLines } from "./lineMap.js";

// Source line numbers in the left padding. They live in a layer beside the
// editable element: anything inside it would be saved into the Markdown.

const BLOCKS = 'p,ul,ol,li,blockquote,table,pre,div,details,hr,h1,h2,h3,h4,h5,h6';
// Text the source spells differently, or not at all.
const IGNORED = 'sup[data-type="footnotes-ref"],sup.footnotes-ref,.vditor-footnotes__goto-ref,'
    + '[data-type="math-inline"],.language-math,.katex,code[data-type="html-inline"],.vditor-copy';
const MARKED = 'h1,h2,h3,h4,h5,h6,.vditor-wysiwyg__block,[data-type="link-ref-defs-block"],[data-type="footnotes-block"]';
const MARKER_WIDTH = 32; // Vditor's "H1" markers, plus a gap
const TEXT_GAP = 8;

/** One item per source line of inline content; `at` is where its text starts. */
function inlineItems(element, out) {
    let current = { text: '', at: null };
    const flush = () => {
        if (current.at) out.push({ kind: 'text', text: current.text, at: current.at });
        current = { text: '', at: null };
    };
    const walk = parent => {
        for (const node of parent.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                let offset = 0;
                for (const part of node.data.split('\n')) {
                    if (offset > 0) flush();
                    const first = part.search(/[^\s\u200b]/);
                    if (first >= 0 && !current.at) current.at = { node, offset: offset + first };
                    current.text += part;
                    offset += part.length + 1;
                }
            } else if (node.nodeType === Node.ELEMENT_NODE && !node.matches(BLOCKS)) {
                if (node.tagName === 'BR') flush();
                else if (node.tagName === 'IMG' || node.matches(IGNORED)) current.at ??= { element: node };
                else walk(node);
            }
        }
    };
    walk(element);
    flush();
}

function codeItems(element, code, kind, out) {
    const lines = code.textContent.split('\n').filter(line => line.trim());
    if (kind === 'code') out.push({ kind: 'fence', text: '', at: { block: element } });
    lines.forEach((text, index) => {
        out.push({ kind, text, at: kind === 'html' && index === 0 ? { block: element } : null });
    });
}

function collect(parent, out = []) {
    for (const element of parent.children) {
        const type = element.getAttribute('data-type');
        if (element.matches('.vditor-wysiwyg__block')) {
            const code = element.querySelector('pre > code');
            if (code) codeItems(element, code, type === 'html-block' ? 'html' : 'code', out);
        } else if (type === 'link-ref-defs-block') {
            out.push({ kind: 'ref', text: element.textContent, at: { block: element } });
        } else if (element.matches('[data-type="footnotes-li"], .footnotes-defs-ol > li')) {
            const items = [];
            inlineItems(element, items);
            collect(element, items);
            const label = element.getAttribute('data-marker') ?? undefined;
            out.push(...items.map(item => ({ ...item, note: element, label })));
        } else if (element.matches('hr:not(.footnotes-defs-hr)')) {
            out.push({ kind: 'hr', text: '', at: { element } });
        } else if (element.matches('tr')) {
            const items = [];
            for (const cell of element.cells) inlineItems(cell, items);
            out.push({ kind: 'text', text: items.map(item => item.text).join(''), at: items[0]?.at ?? { element } });
        } else if (element.matches('pre')) {
            const code = element.querySelector(':scope > code');
            if (code) codeItems(element, code, 'code', out);
        } else if (element.matches('p,li,h1,h2,h3,h4,h5,h6')) {
            inlineItems(element, out);
            collect(element, out);
        } else if (element.matches(`${BLOCKS},thead,tbody`)) {
            collect(element, out);
        }
    }
    return out;
}

/** Vertical centre of the item's first line, in viewport pixels. */
function centreOf(at, scale) {
    if (at.block) return at.block.getBoundingClientRect().top + 12 * scale;
    let rect;
    if (at.node) {
        const range = document.createRange();
        range.setStart(at.node, at.offset);
        range.setEnd(at.node, at.offset + 1);
        rect = range.getBoundingClientRect();
    } else {
        rect = at.element.getBoundingClientRect();
        // The top of a picture, the middle of a rule or an empty row.
        if (at.element.tagName === 'IMG') return rect.top + 12 * scale;
    }
    return rect.height || rect.width ? rect.top + rect.height / 2 : null;
}

/** Top of the Vditor marker that shares the gutter with this item, if any. */
function markerTop(at, root) {
    const start = at.block ?? at.element ?? at.node.parentElement;
    const marked = start.closest(MARKED);
    if (!marked || !root.contains(marked)) return null;
    // Only the first definition sits beside the "^F" marker.
    if (marked.matches('[data-type="footnotes-block"]')
        && start.closest('li') !== marked.querySelector('li')) return null;
    return marked.getBoundingClientRect().top + parseFloat(getComputedStyle(marked).paddingTop);
}

/** Numbers the blocks of `root`, which scrolls inside (or is) `scroller`. */
function numberBlocks(root, scroller, hasMarkers, getSource) {
    const layer = document.createElement('div');
    layer.className = 'lore-line-numbers';
    layer.setAttribute('aria-hidden', 'true');
    const sheet = document.createElement('div');
    layer.append(sheet);
    scroller.closest('.vditor-content').append(layer);

    const drawn = [];
    const observed = new WeakSet();
    const resize = new ResizeObserver(() => schedule(0));
    let timer;
    let due = Infinity;

    function render() {
        due = Infinity;
        const visible = scroller.getClientRects().length > 0;
        layer.style.display = visible ? '' : 'none';
        if (!visible) return;

        // Ctrl+wheel zooms .vditor-content: measure in viewport pixels, then
        // convert to the layer's own.
        Object.assign(layer.style, { left: '0', top: '0', width: '100px', height: '100px' });
        const origin = layer.getBoundingClientRect();
        const scale = origin.width / 100 || 1;
        const frame = scroller.getBoundingClientRect();
        const rootLeft = root.getBoundingClientRect().left;
        const gutter = (rootLeft - frame.left) / scale + parseFloat(getComputedStyle(root).paddingLeft);
        const scrollTop = scroller.scrollTop;

        const items = collect(root);
        const lines = mapLines(getSource(), items);
        const digits = `${Math.max(1, ...lines)}`.length;
        const beside = hasMarkers && gutter - MARKER_WIDTH >= digits * 6 + 1;
        const seen = new Set();
        const numbers = [];
        items.forEach(({ at }, index) => {
            const line = lines[index];
            if (!at || line === null || seen.has(line)) return;
            let centre = centreOf(at, scale);
            if (centre === null) return;
            seen.add(line);
            // Too narrow for number and marker side by side: number goes below.
            const top = hasMarkers && !beside ? markerTop(at, root) : null;
            if (top !== null) centre = Math.max(centre, top + 22 * scale);
            numbers.push([`${line}`, `${((centre - frame.top) / scale + scrollTop).toFixed(1)}px`]);
        });

        Object.assign(layer.style, {
            left: `${(frame.left - origin.left) / scale}px`,
            top: `${(frame.top - origin.top) / scale}px`,
            width: `${Math.max(0, gutter - (beside ? MARKER_WIDTH : TEXT_GAP))}px`,
            height: `${frame.height / scale}px`,
        });
        draw(numbers);
        follow();
        // Images, fonts and themes move blocks without changing the DOM.
        for (const block of [scroller, root, ...root.children]) {
            if (observed.has(block)) continue;
            observed.add(block);
            resize.observe(block);
        }
    }

    // Reuses elements: replacing thousands on every edit takes about a second.
    function draw(numbers) {
        while (sheet.childElementCount > numbers.length) sheet.lastElementChild.remove();
        const added = document.createDocumentFragment();
        numbers.forEach(([line, top], index) => {
            const number = drawn[index] ??= document.createElement('span');
            if (number.textContent !== line) number.textContent = line;
            if (number.style.top !== top) number.style.top = top;
            if (!number.isConnected) added.append(number);
        });
        drawn.length = numbers.length;
        sheet.append(added);
    }

    function follow() {
        sheet.style.transform = `translateY(${-scroller.scrollTop}px)`;
    }

    function schedule(delay) {
        const at = performance.now() + delay;
        if (at >= due) return;
        clearTimeout(timer);
        due = at;
        timer = setTimeout(render, delay);
    }

    scroller.addEventListener('scroll', follow, { passive: true });
    new MutationObserver(() => schedule(100)).observe(root, {
        childList: true, characterData: true, subtree: true,
    });
    resize.observe(scroller);
    render();
    return () => schedule(0);
}

/**
 * Shows line numbers beside the WYSIWYG editor and Vditor's Preview.
 * Returns setSource(markdown), to be called whenever the document changes.
 */
export function showLineNumbers(editable, preview, source) {
    let current = source;
    const getSource = () => current;
    const refresh = [
        numberBlocks(editable, editable, true, getSource),
        numberBlocks(preview.querySelector(':scope > .vditor-reset'), preview, false, getSource),
    ];
    return markdown => {
        current = markdown;
        refresh.forEach(run => run());
    };
}
