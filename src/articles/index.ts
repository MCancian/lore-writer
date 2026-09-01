import * as vscode from 'vscode';
import { disposeLoreChannel } from './cli';
import { registerDraft, scanArticles } from './register';

/** Phase 6: registering drafts as lore articles. */
export function registerArticles(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.commands.registerCommand('loreWriter.registerDraft', () => registerDraft()),
        vscode.commands.registerCommand('loreWriter.scanArticles', () => scanArticles()),
        { dispose: () => disposeLoreChannel() },
    );
}
