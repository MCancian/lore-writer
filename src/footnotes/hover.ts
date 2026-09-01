import * as vscode from 'vscode';
import { definitionForKey, keyAtLine, refAt, refsForKey } from './model';
import { parseFootnotes } from './parse';

/**
 * Footnote hover for the source text editor only; a webview custom editor never
 * shows native hovers (D3).
 */
export class FootnoteHoverProvider implements vscode.HoverProvider {

    provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
        const parsed = parseFootnotes(document.getText());
        const ref = refAt(parsed, position.line, position.character);

        if (ref) {
            const def = definitionForKey(parsed, ref.key);
            return hover(def ? def.body : `No definition for [^${ref.key}]`);
        }

        // On a definition instead: say how many refs point at it.
        const key = keyAtLine(parsed, position.line);
        if (!key || !definitionForKey(parsed, key)) return undefined;
        const count = refsForKey(parsed, key).length;
        return hover(count === 1
            ? `[^${key}] — 1 reference`
            : `[^${key}] — ${count} references`);
    }
}

function hover(text: string): vscode.Hover {
    const md = new vscode.MarkdownString(text);
    md.isTrusted = false;
    return new vscode.Hover(md);
}

export function registerFootnoteHover(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.languages.registerHoverProvider('markdown', new FootnoteHoverProvider()),
    );
}
