import * as vscode from 'vscode';

const prefix = 'loreWriter';

export class Global {
    /** Read a `loreWriter.*` setting. */
    public static getConfig<T>(key: string, defaultValue?: T): T {
        return vscode.workspace.getConfiguration(prefix).get<T>(key, defaultValue as T);
    }

    /** Write a `loreWriter.*` setting globally; writing the default clears it. */
    public static async updateConfig(name: string, value: unknown) {
        const config = vscode.workspace.getConfiguration(prefix);
        const meta = config.inspect(name);
        const newValue = meta?.defaultValue === value ? undefined : value;
        await config.update(name, newValue, true);
    }
}
