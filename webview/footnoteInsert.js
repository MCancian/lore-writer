/**
 * Pure string arithmetic for the webview half of `loreWriter.insertCitation`
 * (Phase 3b, docs/webview.md `insertFootnote`).
 *
 * No DOM, no Vditor, no `handler` — importable by Vitest. The footnote grammar
 * itself stays on the extension side (D2); this file only places text.
 */

/** `\r\n` when the value uses it anywhere, else `\n`. */
function eolOf(value) {
    return value.includes('\r\n') ? '\r\n' : '\n';
}

function clamp(offset, max) {
    if (typeof offset !== 'number' || Number.isNaN(offset)) return null;
    return Math.max(0, Math.min(max, Math.round(offset)));
}

/**
 * Put `definition` into `value` as its own line.
 *
 * `offset` is a character offset in `value` at the start of the line the
 * definition should take. When it is null or not a number the definition goes
 * to the end of the value, preceded by exactly one blank line.
 */
export function applyDefinition(value, definition, offset) {
    const eol = eolOf(value);
    const at = clamp(offset, value.length);

    if (at !== null) {
        return value.slice(0, at) + definition + eol + value.slice(at);
    }

    let prefix = eol + eol;
    if (value === '') prefix = '';
    else if (value.endsWith(eol + eol)) prefix = '';
    else if (value.endsWith(eol)) prefix = eol;
    return value + prefix + definition + eol;
}

/**
 * `value` with `marker` inserted at `caretOffset` (end of value when null).
 * Fallback for when Vditor cannot insert at the caret itself.
 */
export function nextValueAfterMarker(value, marker, caretOffset) {
    const at = clamp(caretOffset, value.length);
    if (at === null) return value + marker;
    return value.slice(0, at) + marker + value.slice(at);
}
