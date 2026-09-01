import * as vscode from 'vscode';
import { Holder } from '../editor/holder';
import { parseFootnotes } from '../footnotes/parse';
import { LoreClient, LoreError } from '../lore/client';
import { GetItemResult, ResolveCitationResult } from '../lore/types';
import { CoverageFinding, LookupResult, coverageFindings, planLookups } from './coverageModel';

const SOURCE = 'lore';
const FIX_KIND = vscode.CodeActionKind.QuickFix;

/** `loreWriter.checkCoverage` and `loreWriter.clearCoverage` (ARCHITECTURE §5.3). */
export function registerCoverage(context: vscode.ExtensionContext, client: LoreClient) {
    const diagnostics = vscode.languages.createDiagnosticCollection(SOURCE);

    context.subscriptions.push(
        diagnostics,
        vscode.commands.registerCommand('loreWriter.checkCoverage', () => checkCoverage(client, diagnostics)),
        vscode.commands.registerCommand('loreWriter.clearCoverage', () => diagnostics.clear()),
        vscode.workspace.onDidCloseTextDocument(document => diagnostics.delete(document.uri)),
        vscode.languages.registerCodeActionsProvider(
            { language: 'markdown' }, new LinkCitekeyActions(),
            { providedCodeActionKinds: [FIX_KIND] }),
    );
}

/**
 * The active markdown document: the text editor, else the document behind the
 * active Vditor panel (`Holder.activeDocument`).
 */
function activeMarkdown(): vscode.TextDocument | undefined {
    const editor = vscode.window.activeTextEditor;
    if (editor?.document.languageId === 'markdown') return editor.document;
    const held = Holder.activeDocument;
    return held?.languageId === 'markdown' ? held : undefined;
}

async function checkCoverage(client: LoreClient, diagnostics: vscode.DiagnosticCollection) {
    const document = activeMarkdown();
    if (!document) {
        vscode.window.showWarningMessage('Open a markdown file to check citation coverage.');
        return;
    }

    const parsed = parseFootnotes(document.getText());
    const plan = planLookups(parsed);
    const results = new Map<string, LookupResult>();

    const cancelled = await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: 'Checking citation coverage with lore',
            cancellable: true,
        },
        async (progress, token) => {
            for (let i = 0; i < plan.length; i++) {
                if (token.isCancellationRequested) return true;
                const step = plan[i];
                progress.report({ message: `${i + 1} / ${plan.length}`, increment: 100 / plan.length });
                try {
                    results.set(step.key, await lookup(client, step.kind, step.arg));
                } catch (error) {
                    if (error instanceof LoreError) {
                        // A per-item failure is a finding, not an abort: leave the
                        // key unresolved so the model reports it as not found.
                        continue;
                    }
                    throw error;
                }
            }
            return token.isCancellationRequested;
        },
    ).then(value => value, error => {
        reportLoreError(error);
        return true;
    });
    if (cancelled) return;

    const findings = coverageFindings(parsed, results);
    diagnostics.set(document.uri, findings.map(f => toDiagnostic(document, f)));
    vscode.window.showInformationMessage(
        findings.length === 0
            ? `lore: all ${parsed.defs.length} footnote(s) covered.`
            : `lore: ${findings.length} coverage issue(s) in ${parsed.defs.length} footnote(s).`);
}

async function lookup(client: LoreClient, kind: 'item' | 'resolve', arg: string): Promise<LookupResult> {
    if (kind === 'item') {
        const item = await client.call<GetItemResult>('get_item', { citekey: arg });
        return { kind: 'item', found: !!item && Object.keys(item).length > 0 };
    }
    const resolved = await client.call<ResolveCitationResult>('resolve_citation', { text: arg });
    return {
        kind: 'resolve',
        confidence: resolved.confidence ?? 'none',
        citekey: resolved.citekey ?? resolved.candidate?.citekey ?? null,
    };
}

function toDiagnostic(document: vscode.TextDocument, finding: CoverageFinding): vscode.Diagnostic {
    const end = Math.min(finding.endLine, document.lineCount - 1);
    const range = new vscode.Range(
        new vscode.Position(finding.line, 0),
        document.lineAt(end).range.end,
    );
    const severity = finding.severity === 'info'
        ? vscode.DiagnosticSeverity.Information
        : vscode.DiagnosticSeverity.Warning;
    const diagnostic = new vscode.Diagnostic(range, finding.message, severity);
    diagnostic.source = SOURCE;
    diagnostic.code = finding.code;
    return diagnostic;
}

/** "Link to @citekey" on an `unlinked-suggested` diagnostic. */
class LinkCitekeyActions implements vscode.CodeActionProvider {
    provideCodeActions(
        document: vscode.TextDocument,
        _range: vscode.Range | vscode.Selection,
        context: vscode.CodeActionContext,
    ): vscode.CodeAction[] {
        const actions: vscode.CodeAction[] = [];
        for (const diagnostic of context.diagnostics) {
            if (diagnostic.source !== SOURCE || diagnostic.code !== 'unlinked-suggested') continue;
            const citekey = /lore suggests @([A-Za-z0-9_:.-]+)/.exec(diagnostic.message)?.[1];
            if (!citekey) continue;
            const at = bodyStart(document, diagnostic.range.start.line);
            if (!at) continue;

            const action = new vscode.CodeAction(`Link to @${citekey}`, FIX_KIND);
            action.diagnostics = [diagnostic];
            action.edit = new vscode.WorkspaceEdit();
            action.edit.insert(document.uri, at, `@${citekey} `);
            actions.push(action);
        }
        return actions;
    }
}

/** Position just after `[^key]: ` on the definition's first line. */
function bodyStart(document: vscode.TextDocument, line: number): vscode.Position | undefined {
    const text = document.lineAt(line).text;
    const marker = /^ {0,3}\[\^[A-Za-z0-9_-]+\]:[ \t]*/.exec(text);
    return marker ? new vscode.Position(line, marker[0].length) : undefined;
}

function reportLoreError(error: unknown) {
    const message = error instanceof LoreError
        ? `lore ${error.tool}: ${error.message}`
        : `lore: ${error instanceof Error ? error.message : String(error)}`;
    vscode.window.showErrorMessage(message);
}
