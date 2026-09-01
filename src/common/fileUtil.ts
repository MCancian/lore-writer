import { parse } from 'path';
import * as vscode from 'vscode';
import { Global } from './global';

/** Expand `loreWriter.pasterImgPath` for a document uri. */
export function adjustImgPath(uri: vscode.Uri) {
    const imgPath = Global.getConfig<string>('pasterImgPath', 'image/${fileName}/${now}.png')
        .replace('${fileName}', parse(uri.fsPath).name.replace(/\s/g, ''))
        .replace('${now}', `${Date.now()}`);
    return {
        relPath: imgPath.replace(/\$\{workspaceDir\}\/?/, ''),
        fullPath: imgPath.replace('${workspaceDir}', getWorkspacePath(uri)),
    };
}

/** The workspace folder containing `uri`, or the first folder, or ''. */
export function getWorkspacePath(uri: vscode.Uri): string {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) return '';
    if (folders.length > 1) {
        for (const folder of folders) {
            if (uri.fsPath.includes(folder.uri.fsPath)) return folder.uri.fsPath;
        }
    }
    return folders[0]?.uri?.fsPath ?? '';
}
