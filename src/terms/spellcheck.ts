import * as vscode from 'vscode';
import { findNearMisses } from './dictionary';

const DEBOUNCE_MS = 500;
const SOURCE = 'lore-terms';

function enabled(): boolean {
    return vscode.workspace.getConfiguration('loreWriter').get('termCheck', true);
}

function isMarkdown(document: vscode.TextDocument): boolean {
    return document.languageId === 'markdown';
}

function diagnosticsFor(document: vscode.TextDocument): vscode.Diagnostic[] {
    return findNearMisses(document.getText()).map(miss => {
        const range = new vscode.Range(miss.line, miss.col, miss.line, miss.col + miss.found.length);
        const diagnostic = new vscode.Diagnostic(
            range,
            `Use ${miss.suggest} (found ${miss.found})`,
            vscode.DiagnosticSeverity.Warning,
        );
        diagnostic.source = SOURCE;
        diagnostic.code = miss.suggest;
        return diagnostic;
    });
}

/** Offers "Replace with ASCM" for each `lore-terms` diagnostic. */
const codeActions: vscode.CodeActionProvider = {
    provideCodeActions(document, _range, context) {
        const actions: vscode.CodeAction[] = [];
        for (const diagnostic of context.diagnostics) {
            if (diagnostic.source !== SOURCE || typeof diagnostic.code !== 'string') continue;
            const action = new vscode.CodeAction(
                `Replace with ${diagnostic.code}`,
                vscode.CodeActionKind.QuickFix,
            );
            action.diagnostics = [diagnostic];
            action.edit = new vscode.WorkspaceEdit();
            action.edit.replace(document.uri, diagnostic.range, diagnostic.code);
            actions.push(action);
        }
        return actions;
    },
};

export function registerSpellcheck(context: vscode.ExtensionContext) {
    const collection = vscode.languages.createDiagnosticCollection(SOURCE);
    const timers = new Map<string, NodeJS.Timeout>();

    const refresh = (document: vscode.TextDocument) => {
        if (!isMarkdown(document)) return;
        if (!enabled()) { collection.delete(document.uri); return; }
        collection.set(document.uri, diagnosticsFor(document));
    };

    const schedule = (document: vscode.TextDocument) => {
        if (!isMarkdown(document)) return;
        const key = document.uri.toString();
        clearTimeout(timers.get(key));
        timers.set(key, setTimeout(() => { timers.delete(key); refresh(document); }, DEBOUNCE_MS));
    };

    context.subscriptions.push(
        collection,
        { dispose: () => { for (const t of timers.values()) clearTimeout(t); timers.clear(); } },
        vscode.workspace.onDidOpenTextDocument(refresh),
        vscode.workspace.onDidChangeTextDocument(event => schedule(event.document)),
        vscode.workspace.onDidCloseTextDocument(document => {
            clearTimeout(timers.get(document.uri.toString()));
            timers.delete(document.uri.toString());
            collection.delete(document.uri);
        }),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (!event.affectsConfiguration('loreWriter.termCheck')) return;
            collection.clear();
            for (const document of vscode.workspace.textDocuments) refresh(document);
        }),
        vscode.languages.registerCodeActionsProvider(
            { language: 'markdown' },
            codeActions,
            { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] },
        ),
    );

    for (const document of vscode.workspace.textDocuments) refresh(document);
}
