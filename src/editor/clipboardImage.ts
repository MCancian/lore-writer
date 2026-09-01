import { spawn } from 'child_process';
import { fileTypeFromFile } from 'file-type';
import { copyFileSync, existsSync, lstatSync, mkdirSync, renameSync } from 'fs';
import { dirname, extname, isAbsolute, join, parse } from 'path';
import * as vscode from 'vscode';
import { adjustImgPath } from '../common/fileUtil';
import { Holder } from './holder';

/**
 * Paste handler for markdown. Text on the clipboard falls through to the normal
 * paste; an image is written next to the document and linked.
 */
export async function loadClipboardImage(context: vscode.ExtensionContext) {
    const document = vscode.window.activeTextEditor?.document || Holder.activeDocument;

    if (await vscode.env.clipboard.readText()) {
        vscode.commands.executeCommand('editor.action.clipboardPasteAction');
        return;
    }
    if (!document || document.isUntitled || document.isClosed) return;

    const uri = document.uri;
    const { fullPath } = adjustImgPath(uri);
    let { relPath } = adjustImgPath(uri);
    const imagePath = isAbsolute(fullPath)
        ? fullPath
        : `${dirname(uri.fsPath)}/${relPath}`.replace(/\\/g, '/');
    createImgDir(imagePath);

    saveClipboardImageToFileAndGetPath(context, imagePath, async savedImagePath => {
        if (!savedImagePath) return;
        if (savedImagePath === 'no image') {
            vscode.window.showErrorMessage('There is not an image in the clipboard.');
            return;
        }
        copyFromPath(savedImagePath, imagePath);
        const editor = vscode.window.activeTextEditor;
        const imgName = parse(relPath).name;
        relPath = await imgExtGuide(imagePath, relPath);
        if (editor) {
            editor.edit(edit => {
                const current = editor.selection;
                const markup = `![${imgName}](${relPath})`;
                if (current.isEmpty) {
                    edit.insert(current.start, markup);
                } else {
                    edit.replace(current, markup);
                }
            });
        } else {
            vscode.env.clipboard.writeText(`![${imgName}](${relPath})`);
            vscode.commands.executeCommand('editor.action.clipboardPasteAction');
        }
    });
}

/** Rename the saved file to match its sniffed type and return the fixed rel path. */
export async function imgExtGuide(absPath: string, relPath: string): Promise<string> {
    const oldExt = extname(absPath);
    const { ext = 'png' } = (await fileTypeFromFile(absPath)) ?? {};
    if (oldExt !== `.${ext}`) {
        relPath = relPath.replace(oldExt, `.${ext}`);
        renameSync(absPath, absPath.replace(oldExt, `.${ext}`));
    }
    return relPath;
}

/** When the clipboard holds a file rather than a bitmap, copy that file. */
function copyFromPath(savedImagePath: string, targetPath: string) {
    if (!savedImagePath.startsWith('copied:')) return;
    const copiedFile = savedImagePath.replace('copied:', '');
    if (lstatSync(copiedFile).isDirectory()) {
        vscode.window.showErrorMessage('Not support paste directory.');
    } else {
        copyFileSync(copiedFile, targetPath);
    }
}

function createImgDir(imagePath: string) {
    const dir = dirname(imagePath);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

function saveClipboardImageToFileAndGetPath(
    context: vscode.ExtensionContext,
    imagePath: string,
    cb: (value: string) => void,
) {
    if (!imagePath) return;
    const scripts = join(context.extensionPath, 'out', 'resources', 'clipboard');

    if (process.platform === 'win32') {
        const powershell = spawn('powershell', [
            '-noprofile', '-noninteractive', '-nologo', '-sta',
            '-executionpolicy', 'unrestricted', '-windowstyle', 'hidden',
            '-file', join(scripts, 'pc.ps1'), imagePath,
        ]);
        powershell.stdout.on('data', data => cb(data.toString().trim()));
        return;
    }

    if (process.platform === 'darwin') {
        const ascript = spawn('osascript', [join(scripts, 'mac.applescript'), imagePath]);
        ascript.stdout.on('data', data => cb(data.toString().trim()));
        return;
    }

    const ascript = spawn('sh', [join(scripts, 'linux.sh'), imagePath]);
    ascript.stdout.on('data', data => {
        const result = data.toString().trim();
        if (result === 'no xclip') {
            vscode.window.showInformationMessage('You need to install the xclip command first.');
            return;
        }
        cb(result);
    });
}
