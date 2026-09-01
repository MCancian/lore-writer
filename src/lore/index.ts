import * as vscode from 'vscode';
import { registerCitations } from '../citations';
import { LoreClient } from './client';
import { LoreStatus, describeState } from './status';
import { connectStdio } from './stdio';
import { tagItem, tagItemMine } from './tagItem';

const STATUS_COMMAND = 'loreWriter.loreStatus';
const INSTALL_DOCS = 'https://github.com/mcancian/lore-writer#prerequisites';

/** Phase 3 wiring: the lore MCP client, its status bar item, and the citation commands. */
export function registerLore(context: vscode.ExtensionContext) {
    const status = new LoreStatus(STATUS_COMMAND);

    const client = new LoreClient({
        connect: () => connectStdio({
            libraryRoot: vscode.workspace.getConfiguration('loreWriter').get<string>('libraryRoot', ''),
            cwd: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
        }),
        onState: state => status.render(state),
    });

    context.subscriptions.push(
        status,
        { dispose: () => { void client.dispose(); } },
        vscode.commands.registerCommand('loreWriter.loreStatus', () => showStatus(client)),
        vscode.commands.registerCommand('loreWriter.tagItem', () => tagItem(client)),
        vscode.commands.registerCommand('loreWriter.tagItemMine', () => tagItemMine(client)),
    );
    registerCitations(context, client);
}

async function showStatus(client: LoreClient) {
    const state = client.state;
    const actions = state.kind === 'error' ? ['Reconnect', 'Install lore'] : ['Reconnect'];
    const show = state.kind === 'error' ? vscode.window.showErrorMessage : vscode.window.showInformationMessage;
    const pick = await show(describeState(state), ...actions);
    if (pick === 'Reconnect') {
        await client.reconnect();
        await client.call('get_item', { citekey: '__lore_writer_ping__' }).catch(() => undefined);
        vscode.window.showInformationMessage(describeState(client.state));
    } else if (pick === 'Install lore') {
        vscode.env.openExternal(vscode.Uri.parse(INSTALL_DOCS));
    }
}
