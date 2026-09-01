import * as vscode from 'vscode';

/** The markdown document of the most recently focused Vditor panel. */
export class Holder {
    public static activeDocument: vscode.TextDocument | null = null;
}
