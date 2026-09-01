import chromeFinder from 'chrome-finder';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import * as vscode from 'vscode';
import { Global } from '../common/global';
import { Output } from '../common/output';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { convertMd } = require('./markdown-pdf');

export type ExportType = 'pdf' | 'html' | 'docx';

export interface ExportOption {
    type?: ExportType;
    withoutOutline?: boolean;
}

const KNOWN_BROWSERS = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge Beta\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge Dev\\Application\\msedge.exe',
    join(homedir(), 'AppData\\Local\\Microsoft\\Edge SxS\\Application\\msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/usr/bin/microsoft-edge',
];

export function getChromiumPath(): string {
    const configured = Global.getConfig<string>('chromiumPath', '');
    for (const candidate of [configured, ...KNOWN_BROWSERS]) {
        if (candidate && existsSync(candidate)) return candidate;
    }
    try {
        return chromeFinder();
    } catch {
        const msg = 'No chromium found, export failed.';
        vscode.window.showErrorMessage(msg);
        throw new Error(msg);
    }
}

export function getExportConfig(option: ExportOption) {
    const { type = 'pdf', withoutOutline = false } = option;
    return {
        type,
        styles: [],
        withoutOutline,
        executablePath: getChromiumPath(),
        // Set true to convert `\n` in paragraphs into `<br>`.
        breaks: false,
        printBackground: true,
        format: 'A4',
        margin: { top: Global.getConfig<number>('pdfMarginTop', 25) },
    };
}

/** Export a markdown file to pdf, html or docx alongside the source. */
export async function exportMarkdown(uri: vscode.Uri, option: ExportOption = {}) {
    const { type = 'pdf' } = option;
    try {
        if (type !== 'html') { // html is fast enough that a notice is noise
            vscode.window.showInformationMessage(`Starting export markdown to ${type}.`);
        }
        await convertMd({ markdownFilePath: uri.fsPath, config: getExportConfig(option) });
        vscode.window.showInformationMessage(`Export markdown to ${type} success!`);
    } catch (error) {
        Output.log(error);
    }
}
