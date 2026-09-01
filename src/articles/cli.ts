/**
 * The `lore` CLI, run as a child process with `ZLIB_ROOT` set.
 *
 * This is the only place the extension shells out to `lore` rather than
 * talking MCP (`docs/lore-contract.md` § CLI use): `articles scan` and
 * `articles list` have no MCP tool, and `lore serve` needs the `mcp` extra
 * that the CLI does not.
 */
import { execFile } from 'child_process';
import * as vscode from 'vscode';
import { LORE_COMMAND } from '../lore/stdio';

export interface CliResult {
    ok: boolean;
    stdout: string;
    stderr: string;
    /** Set when the process could not be spawned or exited non-zero. */
    error?: string;
}

const CHANNEL_NAME = 'lore';
const TIMEOUT_MS = 180_000;

let channel: vscode.OutputChannel | undefined;

/** The shared "lore" Output Channel; created on first use, disposed with the extension. */
export function loreChannel(): vscode.OutputChannel {
    if (!channel) channel = vscode.window.createOutputChannel(CHANNEL_NAME);
    return channel;
}

export function disposeLoreChannel() {
    channel?.dispose();
    channel = undefined;
}

/** Run `lore <args>` against `libraryRoot` and tee stdout/stderr to the channel. */
export function runLore(args: string[], libraryRoot: string, cwd?: string): Promise<CliResult> {
    const out = loreChannel();
    out.appendLine(`$ ZLIB_ROOT=${libraryRoot} ${LORE_COMMAND} ${args.join(' ')}`);
    return new Promise(resolve => {
        execFile(
            LORE_COMMAND, args,
            {
                cwd,
                env: { ...process.env, ZLIB_ROOT: libraryRoot, NO_COLOR: '1', TERM: 'dumb', COLUMNS: '200' },
                timeout: TIMEOUT_MS,
                maxBuffer: 8 * 1024 * 1024,
            },
            (error, stdout, stderr) => {
                if (stdout) out.append(stdout.endsWith('\n') ? stdout : `${stdout}\n`);
                if (stderr) out.append(stderr.endsWith('\n') ? stderr : `${stderr}\n`);
                if (error) out.appendLine(`(exit: ${error.message})`);
                resolve({
                    ok: !error,
                    stdout,
                    stderr,
                    error: error ? describe(error) : undefined,
                });
            },
        );
    });
}

function describe(error: { code?: string | number | null; message: string }): string {
    if (error.code === 'ENOENT') return `\`${LORE_COMMAND}\` is not on PATH.`;
    return error.message.split('\n')[0];
}
