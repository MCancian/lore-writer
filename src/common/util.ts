import * as vscode from 'vscode';

export class Util {
    /** Rewrite relative src/href attributes in webview HTML to webview uris. */
    public static buildPath(data: string, webview: vscode.Webview, contextPath: string): string {
        const base = webview.asWebviewUri(vscode.Uri.file(contextPath));
        return data.replace(/((src|href)=("|')?)(\/\/)/gi, '$1http://')
            .replace(/((src|href)=("|'))((?!(http|#)).+?["'])/gi, `$1${base}/$4`);
    }
}
