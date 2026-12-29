// Only a complete, standalone comment. Leave ordinary and mixed HTML alone.
export function commentBody(source) {
    const text = source.trim();
    if (!text.startsWith('<!--') || text.indexOf('-->', 4) !== text.length - 3) return null;
    return text.slice(4, -3).trim();
}

// Vditor stores the Markdown in a hidden code element beside the rendered
// preview. Decorate only the latter so editing and saving still use the source.
const selector = '.vditor-wysiwyg__block[data-type="html-block"]';

function showComment(block) {
    const source = block.querySelector(':scope > pre > code');
    const preview = block.querySelector(':scope > .vditor-wysiwyg__preview');
    if (!source || !preview) return;
    const body = commentBody(source.textContent);
    preview.classList.toggle('lore-comment', body !== null);
    // Vditor expects an element inside the preview when clicked to edit.
    if (body !== null && (!preview.firstElementChild || preview.textContent !== body)) {
        const text = document.createElement('span');
        text.textContent = body;
        preview.replaceChildren(text);
    }
}

export function watchComments(root) {
    root.querySelectorAll(selector).forEach(showComment);
    // setValue, typing and undo may replace blocks or just their children.
    const observer = new MutationObserver(records => {
        const changed = new Set();
        for (const {target, addedNodes} of records) {
            const parent = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
            const block = parent?.closest(selector);
            if (block) changed.add(block);
            for (const node of addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                if (node.matches(selector)) changed.add(node);
                node.querySelectorAll(selector).forEach(candidate => changed.add(candidate));
            }
        }
        changed.forEach(showComment);
    });
    observer.observe(root, { childList: true, characterData: true, subtree: true });
}
