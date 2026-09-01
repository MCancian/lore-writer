/**
 * Draft tags: the prompt shared by `loreWriter.registerDraft` and
 * `loreWriter.tagDraft`. A draft is a registered Markdown article and carries
 * the authorship tag in its frontmatter; the published PDF carries it as an
 * item tag instead (DECISIONS 2026-09-01).
 */
import * as vscode from 'vscode';
import { normalizeTags, parseTagInput } from '../lore/tags';
import { mergeFrontmatterTags } from './tagsLine';

/** `loreWriter.defaultDraftTags`, normalized. */
export function defaultDraftTags(): string[] {
    return normalizeTags(
        vscode.workspace.getConfiguration('loreWriter').get<string[]>('defaultDraftTags', ['mine']));
}

/**
 * Input box prefilled with the defaults plus whatever the file already carries.
 * Undefined when the user cancels — the caller then leaves the tags alone.
 */
export async function promptDraftTags(text: string): Promise<string[] | undefined> {
    const already = mergeFrontmatterTags(text, []).tags;
    const prefill = normalizeTags([...already, ...defaultDraftTags()]);
    const typed = await vscode.window.showInputBox({
        title: 'Draft tags',
        prompt: 'Tags (comma-separated)',
        value: prefill.join(', '),
        ignoreFocusOut: true,
    });
    return typed === undefined ? undefined : parseTagInput(typed);
}

/** Prompt, merge into the document's frontmatter, save. Returns the note for a summary. */
export async function applyDraftTags(
    document: vscode.TextDocument,
): Promise<{ note: string; tags: string[] } | undefined> {
    const text = document.getText();
    const tags = await promptDraftTags(text);
    if (tags === undefined) return undefined;

    const merged = mergeFrontmatterTags(text, tags);
    if (!merged.changed) return { note: 'tags unchanged', tags: merged.tags };

    const edit = new vscode.WorkspaceEdit();
    const whole = new vscode.Range(document.positionAt(0), document.positionAt(text.length));
    edit.replace(document.uri, whole, merged.text);
    if (!await vscode.workspace.applyEdit(edit)) {
        vscode.window.showErrorMessage('lore: could not write tags into the draft.');
        return undefined;
    }
    if (!await document.save()) {
        vscode.window.showErrorMessage('lore: could not save the draft.');
        return undefined;
    }
    return { note: `tags ${merged.tags.join(', ')}`, tags: merged.tags };
}
