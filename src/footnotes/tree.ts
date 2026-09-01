import * as vscode from 'vscode';
import { VditorEditorProvider } from '../editor/vditorEditor';
import { FootnoteItem, footnoteTreeItems } from './model';
import { parseFootnotes } from './parse';

const REFRESH_DEBOUNCE_MS = 300;

/** Sidebar list of the current markdown document's footnotes (view `loreWriter.footnotes`). */
export class FootnoteTreeProvider implements vscode.TreeDataProvider<FootnoteItem> {

    private changed = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this.changed.event;

    private timer: NodeJS.Timeout | undefined;

    constructor(private vditor: VditorEditorProvider) { }

    /** Markdown document behind the active text editor, else behind the active Vditor panel. */
    currentDocument(): vscode.TextDocument | undefined {
        const active = vscode.window.activeTextEditor?.document;
        if (active?.languageId === 'markdown') return active;
        const uri = this.vditor.activeDocumentUri();
        if (!uri) return undefined;
        return vscode.workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
    }

    refresh() {
        this.changed.fire();
    }

    /** Coalesce bursts of edits into one refresh. */
    refreshSoon() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.refresh(), REFRESH_DEBOUNCE_MS);
    }

    getChildren(element?: FootnoteItem): FootnoteItem[] {
        if (element) return [];
        const document = this.currentDocument();
        return document ? footnoteTreeItems(parseFootnotes(document.getText())) : [];
    }

    getTreeItem(element: FootnoteItem): vscode.TreeItem {
        const item = new vscode.TreeItem(
            `[^${element.key}]  ${element.label}`, vscode.TreeItemCollapsibleState.None);
        item.tooltip = element.isOrphan ? `No definition for [^${element.key}]` : element.label;
        item.contextValue = element.isOrphan ? 'orphanRef' : 'footnote';
        item.iconPath = new vscode.ThemeIcon(element.isOrphan ? 'warning' : 'note');
        const uri = this.currentDocument()?.uri;
        if (uri) {
            item.command = {
                command: 'loreWriter.jumpToFootnote',
                title: 'Go to footnote',
                arguments: [uri, element.line],
            };
        }
        return item;
    }
}

export function registerFootnoteTree(
    context: vscode.ExtensionContext, vditor: VditorEditorProvider,
): FootnoteTreeProvider {
    const provider = new FootnoteTreeProvider(vditor);
    context.subscriptions.push(
        vscode.window.registerTreeDataProvider('loreWriter.footnotes', provider),
        vditor.onDidChangeActivePanel(() => provider.refresh()),
        vscode.window.onDidChangeActiveTextEditor(() => {
            vditor.updateMarkdownContext();
            provider.refresh();
        }),
        vscode.workspace.onDidChangeTextDocument(event => {
            if (event.document === provider.currentDocument()) provider.refreshSoon();
        }),
        vscode.commands.registerCommand('loreWriter.refreshFootnotes', () => provider.refresh()),
    );
    vditor.updateMarkdownContext();
    return provider;
}
