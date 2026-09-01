import { EventEmitter } from 'events';
import * as vscode from 'vscode';
import { Output } from './output';

/** Message bus between the extension and a webview panel. */
export class Handler {

    constructor(public panel: vscode.WebviewPanel, private eventEmitter: EventEmitter) { }

    on(event: string, callback: (content: any) => any | Promise<any>): this {
        if (event !== 'init') {
            // Only one listener per event; re-registering replaces the previous one.
            const listens = this.eventEmitter.listeners(event);
            if (listens.length >= 1) {
                this.eventEmitter.removeListener(event, listens[0] as (...args: any[]) => void);
            }
        }
        this.eventEmitter.on(event, async (content: any) => {
            try {
                await callback(content);
            } catch (error: any) {
                Output.debug(error);
                vscode.window.showErrorMessage(error?.message ?? `${error}`);
            }
        });
        return this;
    }

    emit(event: string, content?: any): this {
        this.panel.webview.postMessage({ type: event, content });
        return this;
    }

    public static bind(panel: vscode.WebviewPanel, uri: vscode.Uri): Handler {
        const eventEmitter = new EventEmitter();

        const fileWatcher = vscode.workspace.createFileSystemWatcher(uri.fsPath);
        fileWatcher.onDidChange(e => eventEmitter.emit('fileChange', e));

        const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument(e => {
            if (e.document.uri.toString() === uri.toString() && e.contentChanges.length > 0) {
                eventEmitter.emit('externalUpdate', e);
            }
        });
        panel.onDidDispose(() => {
            fileWatcher.dispose();
            changeDocumentSubscription.dispose();
            eventEmitter.emit('dispose');
        });

        panel.webview.onDidReceiveMessage(message => eventEmitter.emit(message.type, message.content));
        return new Handler(panel, eventEmitter);
    }
}
