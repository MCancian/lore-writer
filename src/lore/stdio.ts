/**
 * The real `LoreConnection`: spawns `lore serve` and talks MCP over stdio.
 * Kept apart from `client.ts` so the unit tests never load the SDK.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { LoreConnection, RawToolResult } from './client';

export interface SpawnConfig {
    /** Library root; sets `ZLIB_ROOT` when non-empty, else lore's own discovery. */
    libraryRoot?: string;
    cwd?: string;
}

export const LORE_COMMAND = 'lore';
export const LORE_ARGS = ['serve'];

function environment(libraryRoot?: string): Record<string, string> {
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
        if (value !== undefined) env[key] = value;
    }
    if (libraryRoot && libraryRoot.trim() !== '') env.ZLIB_ROOT = libraryRoot.trim();
    return env;
}

export async function connectStdio(config: SpawnConfig = {}): Promise<LoreConnection> {
    const transport = new StdioClientTransport({
        command: LORE_COMMAND,
        args: LORE_ARGS,
        env: environment(config.libraryRoot),
        cwd: config.cwd,
        stderr: 'pipe',
    });
    const client = new Client({ name: 'lore-writer', version: '0.1.0' }, { capabilities: {} });

    let onClose: (() => void) | undefined;
    transport.onclose = () => onClose?.();

    await client.connect(transport);

    return {
        async callTool(tool, args): Promise<RawToolResult> {
            return (await client.callTool({ name: tool, arguments: args })) as RawToolResult;
        },
        async close() {
            onClose = undefined;
            await client.close();
        },
        onClose(cb) { onClose = cb; },
    };
}
