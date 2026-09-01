import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { LIBRARY_ROOT_HINT, resolveLibraryRoot } from '../../src/lore/libraryRoot';

let base: string;
let library: string;
let other: string;
let home: string;

beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), 'lore-writer-root-'));
    library = join(base, 'library');
    other = join(base, 'other');
    home = join(base, 'home');
    for (const dir of [library, other, home]) mkdirSync(dir, { recursive: true });
    writeFileSync(join(library, 'config.toml'), '[articles]\n');
    writeFileSync(join(other, 'config.toml'), '[articles]\n');
    mkdirSync(join(base, 'lib'), { recursive: true });
    writeFileSync(join(base, 'lib', 'config.toml'), '[articles]\n');
});

afterAll(() => rmSync(base, { recursive: true, force: true }));

function pointer(dir: string, target: string): string {
    const config = join(dir, '.config');
    mkdirSync(join(config, 'lore'), { recursive: true });
    writeFileSync(join(config, 'lore', 'root'), `${target}\n`);
    return config;
}

describe('resolveLibraryRoot', () => {

    it('prefers the loreWriter.libraryRoot setting', () => {
        const result = resolveLibraryRoot({ setting: library, env: other, home });
        expect(result).toEqual({ root: library });
    });

    it('expands ~ in the setting', () => {
        const result = resolveLibraryRoot({ setting: '~/lib', home: base });
        expect(result).toEqual({ root: join(base, 'lib') });
    });

    it('falls back to ZLIB_ROOT', () => {
        expect(resolveLibraryRoot({ setting: '  ', env: other, home })).toEqual({ root: other });
    });

    it('falls back to ~/.config/lore/root', () => {
        const h = join(base, 'h1');
        pointer(h, library);
        expect(resolveLibraryRoot({ home: h })).toEqual({ root: library });
    });

    it('honours XDG_CONFIG_HOME over ~/.config', () => {
        const h = join(base, 'h2');
        pointer(h, other);
        const xdg = join(base, 'xdg');
        mkdirSync(join(xdg, 'lore'), { recursive: true });
        writeFileSync(join(xdg, 'lore', 'root'), library);
        expect(resolveLibraryRoot({ home: h, xdgConfigHome: xdg })).toEqual({ root: library });
    });

    it('skips a candidate with no config.toml and keeps looking', () => {
        const h = join(base, 'h3');
        pointer(h, library);
        expect(resolveLibraryRoot({ setting: join(base, 'nope'), home: h })).toEqual({ root: library });
    });

    it('errors with the settings hint when nothing resolves', () => {
        const result = resolveLibraryRoot({ home: join(base, 'empty') });
        expect(result).toEqual({ error: LIBRARY_ROOT_HINT });
        expect(LIBRARY_ROOT_HINT).toContain('loreWriter.libraryRoot');
    });

    it('errors when the pointer file names a directory without config.toml', () => {
        const h = join(base, 'h4');
        pointer(h, join(base, 'missing'));
        expect(resolveLibraryRoot({ home: h })).toEqual({ error: LIBRARY_ROOT_HINT });
    });
});
