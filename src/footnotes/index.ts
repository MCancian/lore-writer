import * as vscode from 'vscode';
import { VditorEditorProvider } from '../editor/vditorEditor';
import { registerFootnoteHover } from './hover';
import { registerFootnoteJump } from './jump';
import { registerFootnoteTree } from './tree';

/** All Phase 2 wiring: the footnote explorer, hover, and the two jump commands. */
export function registerFootnoteUx(
    context: vscode.ExtensionContext, vditor: VditorEditorProvider,
) {
    const tree = registerFootnoteTree(context, vditor);
    registerFootnoteHover(context);
    registerFootnoteJump(context, vditor, tree);
}
