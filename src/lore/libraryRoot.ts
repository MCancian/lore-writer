/**
 * Where the lore library lives, for the paths that shell out to the `lore` CLI
 * (`src/articles/`). `stdio.ts` only needs the `loreWriter.libraryRoot` setting
 * because `lore serve` does its own discovery; a CLI call has to name the root
 * up front so `ZLIB_ROOT` is right, and it must be able to read `config.toml`.
 *
 * Order: the setting, then `ZLIB_ROOT`, then the user-level pointer file
 * `$XDG_CONFIG_HOME/lore/root` (default `~/.config/lore/root`) — the same
 * pointer lore reads in `config.py:default_root_file`. A candidate counts only
 * when it holds a `config.toml`.
 *
 * Imports `fs`/`os` only: no `vscode`, so Vitest can reach it.
 */
import { existsSync, readFileSync, statSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export const LIBRARY_ROOT_HINT = 'Set loreWriter.libraryRoot to your lore library folder.';

export interface LibraryRootEnv {
    /** `loreWriter.libraryRoot`. */
    setting?: string;
    /** `process.env.ZLIB_ROOT`. */
    env?: string;
    home?: string;
    xdgConfigHome?: string;
}

export type LibraryRoot = { root: string } | { error: string };

export function resolveLibraryRoot(env: LibraryRootEnv = {}): LibraryRoot {
    const home = env.home ?? homedir();
    for (const candidate of [env.setting, env.env, pointerTarget(env, home)]) {
        const root = usable(candidate, home);
        if (root) return { root };
    }
    return { error: LIBRARY_ROOT_HINT };
}

/** Reads the environment lore itself reads, for callers with no explicit values. */
export function currentLibraryRootEnv(setting?: string): LibraryRootEnv {
    return {
        setting,
        env: process.env.ZLIB_ROOT,
        home: homedir(),
        xdgConfigHome: process.env.XDG_CONFIG_HOME,
    };
}

function pointerTarget(env: LibraryRootEnv, home: string): string | undefined {
    const config = env.xdgConfigHome?.trim() || join(home, '.config');
    const pointer = join(expand(config, home), 'lore', 'root');
    if (!isFile(pointer)) return undefined;
    const target = readFileSync(pointer, 'utf8').trim();
    return target === '' ? undefined : target;
}

function usable(candidate: string | undefined, home: string): string | undefined {
    if (!candidate || candidate.trim() === '') return undefined;
    const root = expand(candidate.trim(), home);
    return isFile(join(root, 'config.toml')) ? root : undefined;
}

function expand(path: string, home: string): string {
    if (path === '~') return home;
    return path.startsWith('~/') ? join(home, path.slice(2)) : path;
}

function isFile(path: string): boolean {
    return existsSync(path) && statSync(path).isFile();
}
