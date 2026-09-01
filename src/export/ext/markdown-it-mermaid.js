/**
 * Emit ```mermaid fences as <div class="mermaid">, which the mermaid CDN script
 * injected by markdown-pdf.js renders in the browser/puppeteer page.
 *
 * Replaces the `markdown-it-mermaid` package: that pulls in d3 and the full
 * mermaid browser bundle (~10 MB), which cannot be required in the extension
 * host because it touches `window` at module load.
 */
module.exports = function markdownItMermaid(md) {
    const fence = md.renderer.rules.fence;
    md.renderer.rules.fence = function (tokens, idx, options, env, self) {
        const token = tokens[idx];
        if ((token.info || '').trim().toLowerCase() === 'mermaid') {
            return `<div class="mermaid">${md.utils.escapeHtml(token.content)}</div>`;
        }
        return fence(tokens, idx, options, env, self);
    };
};
