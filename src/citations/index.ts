import * as vscode from 'vscode';
import { LoreClient } from '../lore/client';
import { insertCitation } from './insert';

/** Phase 3 citation commands. Phase 4 adds coverage and bibliography here. */
export function registerCitations(context: vscode.ExtensionContext, client: LoreClient) {
    context.subscriptions.push(
        vscode.commands.registerCommand('loreWriter.insertCitation', () => insertCitation(client)),
    );
}
