import * as vscode from 'vscode';
import { LoreClient } from '../lore/client';
import { registerBibliography } from './bibliography';
import { registerCoverage } from './coverage';
import { insertCitation } from './insert';

/** Phase 3 citation commands plus Phase 4 coverage and bibliography. */
export function registerCitations(context: vscode.ExtensionContext, client: LoreClient) {
    context.subscriptions.push(
        vscode.commands.registerCommand('loreWriter.insertCitation', () => insertCitation(client)),
    );
    registerCoverage(context, client);
    registerBibliography(context, client);
}
