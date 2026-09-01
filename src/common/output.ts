import * as vscode from 'vscode';

const SEPARATOR = '-'.repeat(80);

export class Output {

    private static outputChannel: vscode.OutputChannel | undefined;

    public static debug(value: unknown) {
        this.log(value, false);
    }

    public static log(value: unknown, showLog = true) {
        if (!this.outputChannel) {
            this.outputChannel = vscode.window.createOutputChannel('Lore Writer');
        }
        if (showLog) this.outputChannel.show(true);
        this.outputChannel.appendLine(`${value}`);
        this.outputChannel.appendLine(SEPARATOR);
    }
}
