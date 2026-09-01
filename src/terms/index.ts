import * as vscode from 'vscode';
import { registerOccurrences } from './occurrences';
import { registerSpellcheck } from './spellcheck';

/** All Phase 5 wiring: KWIC occurrences and the `lore-terms` spellcheck. */
export function registerTerms(context: vscode.ExtensionContext) {
    registerOccurrences(context);
    registerSpellcheck(context);
}
