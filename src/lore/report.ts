import * as vscode from 'vscode';
import { LoreError } from './client';

/** One wording for every failed lore call. */
export function reportLoreError(error: unknown) {
    const message = error instanceof LoreError
        ? `lore ${error.tool}: ${error.message}`
        : `lore: ${error instanceof Error ? error.message : String(error)}`;
    vscode.window.showErrorMessage(message);
}
