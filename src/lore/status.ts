import * as vscode from 'vscode';
import { LoreState } from './client';

const SPAWN_HINT = 'Spawns `lore serve` (stdio MCP).';

/** `$(book) lore` on the right; reflects the client's connection state. */
export class LoreStatus {
    private readonly item: vscode.StatusBarItem;
    private last: LoreState = { kind: 'idle' };

    constructor(command: string) {
        this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
        this.item.command = command;
        this.render({ kind: 'idle' });
        this.item.show();
    }

    get state(): LoreState { return this.last; }

    render(state: LoreState) {
        this.last = state;
        const root = vscode.workspace.getConfiguration('loreWriter').get<string>('libraryRoot', '');
        const rootLine = root ? `\nZLIB_ROOT: ${root}` : '\nLibrary root: lore’s own discovery.';
        this.item.backgroundColor = undefined;
        switch (state.kind) {
            case 'idle':
                this.item.text = '$(book) lore';
                this.item.tooltip = `lore: not connected. ${SPAWN_HINT}${rootLine}`;
                break;
            case 'connecting':
                this.item.text = '$(sync~spin) lore';
                this.item.tooltip = `lore: connecting. ${SPAWN_HINT}${rootLine}`;
                break;
            case 'connected':
                this.item.text = '$(book) lore';
                this.item.tooltip = `lore: connected. ${SPAWN_HINT}${rootLine}`;
                break;
            case 'error':
                this.item.text = '$(book) lore';
                this.item.tooltip = `lore: error — ${state.message}${rootLine}`;
                this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
                break;
        }
    }

    dispose() { this.item.dispose(); }
}

export function describeState(state: LoreState): string {
    switch (state.kind) {
        case 'idle': return 'lore is not connected. It starts on the first citation command.';
        case 'connecting': return 'lore is connecting…';
        case 'connected': return 'lore is connected.';
        case 'error': return `lore failed: ${state.message}`;
    }
}
