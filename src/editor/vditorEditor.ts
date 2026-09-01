import { readFileSync, writeFileSync } from 'fs';
import { platform } from 'os';
import { basename, isAbsolute, join, parse, resolve } from 'path';
import * as vscode from 'vscode';
import { adjustImgPath, getWorkspacePath } from '../common/fileUtil';
import { Global } from '../common/global';
import { Handler } from '../common/handler';
import { Util } from '../common/util';
import { exportMarkdown } from '../export/exportMarkdown';
import { imgExtGuide } from './clipboardImage';
import { Holder } from './holder';

export interface OpenPanel {
    panel: vscode.WebviewPanel;
    handler: Handler;
    document: vscode.TextDocument;
}

/** WYSIWYG markdown editing in a Vditor webview. See docs/webview.md. */
export class VditorEditorProvider implements vscode.CustomTextEditorProvider {

    /** Live panels by document uri; both viewTypes share one provider instance. */
    private static panels = new Map<string, OpenPanel>();
    private static activePanel: string | undefined;

    private activePanelChanged = new vscode.EventEmitter<void>();
    /** Fires when a Vditor panel gains or loses focus, or one is disposed. */
    readonly onDidChangeActivePanel = this.activePanelChanged.event;

    private extensionPath: string;
    private countStatus: vscode.StatusBarItem;
    private state: vscode.Memento;

    constructor(private context: vscode.ExtensionContext) {
        this.extensionPath = context.extensionPath;
        this.countStatus = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
        this.state = context.globalState;
    }

    /** Windows drive roots, so images on any drive resolve in the webview. */
    private getFolders(): vscode.Uri[] {
        const data: vscode.Uri[] = [];
        for (let i = 65; i <= 90; i++) {
            data.push(vscode.Uri.file(`${String.fromCharCode(i)}:/`));
        }
        return data;
    }

    resolveCustomTextEditor(
        document: vscode.TextDocument,
        webviewPanel: vscode.WebviewPanel,
    ): void | Thenable<void> {
        const uri = document.uri;
        webviewPanel.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.file('/'), ...this.getFolders()],
        };
        const handler = Handler.bind(webviewPanel, uri);
        const key = uri.toString();
        VditorEditorProvider.panels.set(key, { panel: webviewPanel, handler, document });
        // A freshly resolved panel is usually already active, and no view-state
        // event fires for that initial state; record it now or the sidebar and
        // the `loreWriter.hasMarkdown` context never see the first Vditor editor.
        if (webviewPanel.active) VditorEditorProvider.activePanel = key;
        this.updateMarkdownContext();
        webviewPanel.onDidDispose(() => {
            VditorEditorProvider.panels.delete(key);
            if (VditorEditorProvider.activePanel === key) VditorEditorProvider.activePanel = undefined;
            this.updateMarkdownContext();
        });
        this.handleMarkdown(document, handler, vscode.Uri.joinPath(uri, '..'));
    }

    /** The open Vditor panel showing `uri`, if any. */
    panelFor(uri: vscode.Uri): OpenPanel | undefined {
        return VditorEditorProvider.panels.get(uri.toString());
    }

    /** Document behind the active Vditor panel, if one is active. */
    activeDocumentUri(): vscode.Uri | undefined {
        const key = VditorEditorProvider.activePanel;
        return key ? VditorEditorProvider.panels.get(key)?.document.uri : undefined;
    }

    /** The focused Vditor panel, if one is active. For commands with no `TextEditor`. */
    static activeOpenPanel(): OpenPanel | undefined {
        const key = VditorEditorProvider.activePanel;
        return key ? VditorEditorProvider.panels.get(key) : undefined;
    }

    /** Ask the webview to scroll to a footnote definition. Returns false if no panel. */
    scrollToFootnote(uri: vscode.Uri, key: string): boolean {
        const open = this.panelFor(uri);
        if (!open) return false;
        open.handler.emit('scrollToFootnote', { key });
        open.panel.reveal();
        return true;
    }

    /** `loreWriter.hasMarkdown`: a markdown text editor or a Vditor panel is active. */
    updateMarkdownContext() {
        const inText = vscode.window.activeTextEditor?.document.languageId === 'markdown';
        vscode.commands.executeCommand(
            'setContext', 'loreWriter.hasMarkdown', inText || !!this.activeDocumentUri());
        this.activePanelChanged.fire();
    }

    private handleMarkdown(document: vscode.TextDocument, handler: Handler, folderPath: vscode.Uri) {

        const uri = document.uri;
        const webview = handler.panel.webview;

        let content = document.getText();
        const contextPath = join(this.extensionPath, 'out', 'webview');
        const rootPath = webview.asWebviewUri(vscode.Uri.file(join(contextPath, 'vendor'))).toString();

        Holder.activeDocument = document;
        handler.panel.onDidChangeViewState(e => {
            const key = uri.toString();
            if (e.webviewPanel.active) {
                VditorEditorProvider.activePanel = key;
            } else if (VditorEditorProvider.activePanel === key) {
                VditorEditorProvider.activePanel = undefined;
            }
            this.updateMarkdownContext();
            Holder.activeDocument = e.webviewPanel.visible ? document : Holder.activeDocument;
            if (e.webviewPanel.visible) {
                this.updateCount(content);
                this.countStatus.show();
            } else {
                this.countStatus.hide();
            }
        });

        let lastManualSaveTime: number | undefined;
        const config = vscode.workspace.getConfiguration('loreWriter');
        handler.on('init', () => {
            handler.emit('open', {
                title: basename(uri.fsPath),
                config,
                scrollTop: this.state.get(`scrollTop_${uri.fsPath}`, 0),
                language: vscode.env.language,
                rootPath, content,
            });
            this.updateCount(content);
            this.countStatus.show();
        }).on('externalUpdate', e => {
            if (lastManualSaveTime && Date.now() - lastManualSaveTime < 800) return;
            const updatedText = e.document.getText()?.replace(/\r/g, '');
            if (content === updatedText) return;
            content = updatedText;
            this.updateCount(content);
            handler.emit('update', updatedText);
        }).on('command', (command: string) => {
            vscode.commands.executeCommand(command);
        }).on('openLink', (link: string) => {
            const resReg = /https:\/\/file.*\.net/i;
            if (link.match(resReg)) {
                vscode.commands.executeCommand('vscode.open', vscode.Uri.parse(link.replace(resReg, '')));
            } else {
                vscode.env.openExternal(vscode.Uri.parse(link));
            }
        }).on('scroll', ({ scrollTop }: { scrollTop: number }) => {
            this.state.update(`scrollTop_${uri.fsPath}`, scrollTop);
        }).on('img', async (img: string) => {
            const { relPath, fullPath } = adjustImgPath(uri);
            const imagePath = isAbsolute(fullPath)
                ? fullPath
                : `${resolve(uri.fsPath, '..')}/${relPath}`.replace(/\\/g, '/');
            writeFileSync(imagePath, Buffer.from(img, 'binary'));
            const fileName = parse(relPath).name;
            const adjustRelPath = await imgExtGuide(imagePath, relPath);
            vscode.env.clipboard.writeText(`![${fileName}](${adjustRelPath})`);
            vscode.commands.executeCommand('editor.action.clipboardPasteAction');
        }).on('quickOpen', () => {
            vscode.commands.executeCommand('workbench.action.quickOpen');
        }).on('editInVSCode', (full: boolean) => {
            const side = full ? vscode.ViewColumn.Active : vscode.ViewColumn.Beside;
            vscode.commands.executeCommand('vscode.openWith', uri, 'default', side);
        }).on('save', (newContent: string) => {
            if (lastManualSaveTime && Date.now() - lastManualSaveTime < 800) return;
            content = newContent;
            this.updateTextDocument(document, newContent);
            this.updateCount(content);
        }).on('doSave', async (newContent: string) => {
            lastManualSaveTime = Date.now();
            await this.updateTextDocument(document, newContent);
            content = newContent;
            this.updateCount(content);
            vscode.commands.executeCommand('workbench.action.files.save');
        }).on('export', (option: { type?: 'pdf' | 'html' | 'docx' } | undefined) => {
            vscode.commands.executeCommand('workbench.action.files.save');
            exportMarkdown(uri, option ?? {});
        }).on('theme', async (theme: vscode.QuickPickItem | undefined) => {
            if (!theme) {
                const picked = await vscode.window.showQuickPick(this.themeItems(), {
                    placeHolder: 'Select Editor Theme',
                });
                if (!picked) return;
                theme = picked;
            }
            handler.emit('theme', theme.label);
            Global.updateConfig('editorTheme', theme.label);
        }).on('saveOutline', (enable: boolean) => {
            config.update('openOutline', enable, true);
        }).on('developerTool', () => {
            vscode.commands.executeCommand('workbench.action.toggleDevTools');
        });

        const baseUrl = webview.asWebviewUri(folderPath).toString()
            .replace(/\?.+$/, '')
            .replace('https://git', 'https://file');
        webview.html = Util.buildPath(
            readFileSync(join(contextPath, 'index.html'), 'utf8')
                .replace('{{rootPath}}', rootPath)
                .replace('{{baseUrl}}', baseUrl)
                .replace('{{configs}}', JSON.stringify({ platform: platform() })),
            webview, contextPath);
    }

    private themeItems(): vscode.QuickPickItem[] {
        const themes = [
            'Auto', '|',
            'Light', 'Solarized', 'Warm Light', 'Dim Light', '|',
            'One Dark', 'Github Dark',
            'Nord', 'Monokai', 'Dracula',
        ];
        const editorTheme = Global.getConfig<string>('editorTheme', 'Light');
        return themes.map(theme => theme === '|'
            ? { label: '|', kind: vscode.QuickPickItemKind.Separator }
            : { label: theme, description: theme === editorTheme ? 'Current' : undefined });
    }

    private updateCount(content: string) {
        this.countStatus.text = `Line ${content.split(/\r\n|\r|\n/).length}    Count ${content.length}`;
    }

    private updateTextDocument(document: vscode.TextDocument, content: string) {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), content);
        return vscode.workspace.applyEdit(edit);
    }
}
