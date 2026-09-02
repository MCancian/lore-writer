/**
 * `loreWriter.registerDraft` — make the active draft visible to lore:
 * frontmatter, a unique slug, its folder in `[articles] roots`, then a scan.
 * Curated roots, one folder per registration (DECISIONS 2026-09-01).
 */
import { readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { basename, dirname, join } from 'path';
import * as vscode from 'vscode';
import { Holder } from '../editor/holder';
import { currentLibraryRootEnv, resolveLibraryRoot } from '../lore/libraryRoot';
import { loreChannel, runLore } from './cli';
import { deriveSlug, deriveTitle, ensureFrontmatter, readFrontmatter } from './frontmatter';
import { addArticleRoot } from './rootsToml';
import { saysNoRoots, scanSummary } from './scanOutput';
import { hashedSlug, parseArticlesList, uniqueSlug } from './slugs';
import { applyDraftTags, promptDraftTags } from './tagDraft';
import { mergeFrontmatterTags } from './tagsLine';

const CONFIG = 'config.toml';

/** The active markdown document: the text editor, else the Vditor panel's document. */
function activeMarkdown(): vscode.TextDocument | undefined {
    const editor = vscode.window.activeTextEditor;
    if (editor?.document.languageId === 'markdown') return editor.document;
    const held = Holder.activeDocument;
    return held?.languageId === 'markdown' ? held : undefined;
}

/** `loreWriter.libraryRoot`, `ZLIB_ROOT`, then `~/.config/lore/root`. */
async function libraryRoot(): Promise<string | undefined> {
    const setting = vscode.workspace.getConfiguration('loreWriter').get<string>('libraryRoot', '');
    const resolved = resolveLibraryRoot(currentLibraryRootEnv(setting));
    if ('root' in resolved) return resolved.root;
    const pick = await vscode.window.showErrorMessage(resolved.error, 'Open Settings');
    if (pick === 'Open Settings') {
        vscode.commands.executeCommand('workbench.action.openSettings', 'loreWriter.libraryRoot');
    }
    return undefined;
}

export async function registerDraft() {
    const document = activeMarkdown();
    if (!document) {
        vscode.window.showWarningMessage('Open a markdown draft to register it with lore.');
        return;
    }
    if (document.uri.scheme !== 'file') {
        vscode.window.showWarningMessage('Save the draft to disk before registering it with lore.');
        return;
    }

    const root = await libraryRoot();
    if (!root) return;
    const out = loreChannel();
    const file = document.uri.fsPath;
    const folder = dirname(file);
    const home = homedir();

    // 1. Title and a slug that no registered article already uses.
    const text = document.getText();
    // An existing frontmatter title wins over the first heading (pandoc drafts open with '# Abstract').
    const title = readFrontmatter(text).title || deriveTitle(text, basename(file));
    const base = deriveSlug(title);
    const taken = await registeredSlugs(root, out);
    const slug = taken ? uniqueSlug(base, taken) : hashedSlug(base, file);
    const slugNote = taken ? '' : ' — `lore articles list` failed, so the slug is path-hashed';

    // 2. Tags, then frontmatter, as one WorkspaceEdit, only when something changes.
    const tags = (await promptDraftTags(text)) ?? [];
    const ensured = ensureFrontmatter(text, { title, slug, tags });
    const merged = mergeFrontmatterTags(ensured.text, tags);
    const changed = ensured.changed || merged.changed;
    if (changed) {
        const edit = new vscode.WorkspaceEdit();
        const whole = new vscode.Range(
            document.positionAt(0), document.positionAt(text.length));
        edit.replace(document.uri, whole, merged.text);
        if (!await vscode.workspace.applyEdit(edit)) {
            vscode.window.showErrorMessage('lore: could not write frontmatter into the draft.');
            return;
        }
        if (!await document.save()) {
            vscode.window.showErrorMessage('lore: could not save the draft.');
            return;
        }
    }
    const effectiveSlug = ensured.existing.slug ?? slug;

    // 3. The folder in [articles] roots.
    const rootsNote = addRoot(join(root, CONFIG), folder, home, out);
    if (rootsNote === undefined) return;

    // 4. Scan, and report.
    const scan = await runLore(['articles', 'scan'], root, folder);
    const summary = scan.ok
        ? scanSummary(scan.stdout) ?? 'scan complete'
        : saysNoRoots(scan.stdout + scan.stderr)
            ? 'scan found no roots'
            : `scan failed (${scan.error ?? 'see the lore output'})`;
    if (!scan.ok) out.show(true);

    vscode.window.showInformationMessage(
        `lore: ${changed ? 'frontmatter added' : 'frontmatter kept'}`
        + ` (slug ${effectiveSlug}, tags ${merged.tags.join(', ') || 'none'});`
        + ` ${rootsNote}; ${summary}${slugNote}.`);
}

/** `loreWriter.tagDraft` — the tag prompt and merge only; no roots, no scan. */
export async function tagDraft() {
    const document = activeMarkdown();
    if (!document) {
        vscode.window.showWarningMessage('Open a markdown draft to tag it.');
        return;
    }
    const applied = await applyDraftTags(document);
    if (applied) vscode.window.showInformationMessage(`lore: ${applied.note}.`);
}

/** `loreWriter.scanArticles`. */
export async function scanArticles() {
    const root = await libraryRoot();
    if (!root) return;
    const out = loreChannel();
    out.show(true);
    const scan = await runLore(['articles', 'scan'], root);
    if (!scan.ok && saysNoRoots(scan.stdout + scan.stderr)) {
        vscode.window.showWarningMessage(
            'lore: no article roots configured. Run "Register this Draft with lore" on a draft first.');
        return;
    }
    vscode.window.showInformationMessage(
        scan.ok
            ? `lore: ${scanSummary(scan.stdout) ?? 'scan complete'}.`
            : `lore: scan failed (${scan.error ?? 'see the lore output'}).`);
}

/**
 * Slugs already in the catalog, or undefined when the CLI could not run — the
 * caller then falls back to a path hash rather than risking a silent collision.
 */
async function registeredSlugs(root: string, out: vscode.OutputChannel): Promise<Set<string> | undefined> {
    const list = await runLore(['articles', 'list'], root);
    if (!list.ok) {
        out.appendLine('(could not read `lore articles list`; using a path-hashed slug)');
        return undefined;
    }
    return new Set(parseArticlesList(list.stdout).map(a => a.slug));
}

/** Edit `[articles] roots`; returns the note for the summary, or undefined on failure. */
function addRoot(
    configPath: string, folder: string, home: string, out: vscode.OutputChannel,
): string | undefined {
    let toml: string;
    try {
        toml = readFileSync(configPath, 'utf8');
    } catch (error) {
        vscode.window.showErrorMessage(`lore: cannot read ${configPath}: ${message(error)}`);
        return undefined;
    }

    const result = addArticleRoot(toml, folder, home);
    if (!result.changed) {
        const note = result.coveredBy
            ? `root already covered by "${result.coveredBy}"`
            : 'root already listed';
        out.appendLine(`${configPath}: ${note}`);
        return note;
    }

    try {
        writeFileSync(configPath, result.text, 'utf8');
    } catch (error) {
        vscode.window.showErrorMessage(`lore: cannot write ${configPath}: ${message(error)}`);
        return undefined;
    }
    out.appendLine(`${configPath}: [articles] roots += "${result.added}"`);
    return 'root added';
}

function message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
