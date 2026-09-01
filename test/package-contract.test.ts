import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** Registrations live in `extension.ts` and in the per-feature `register*` modules. */
function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return entry.name.endsWith('.ts') ? [path] : [];
    });
}

const extensionSource = sourceFiles(join(root, 'src')).map(f => readFileSync(f, 'utf8')).join('\n');

const declared: string[] = pkg.contributes.commands.map((c: { command: string }) => c.command);

function registeredIds(source: string, fn: string): string[] {
    const re = new RegExp(`${fn}\\(\\s*['"\`]([^'"\`]+)['"\`]`, 'g');
    return [...source.matchAll(re)].map(m => m[1]);
}

describe('package.json / extension.ts contract', () => {

    it('registers every declared command', () => {
        const registered = registeredIds(extensionSource, 'registerCommand');
        for (const id of declared) expect(registered, `contributes.commands ${id}`).toContain(id);
    });

    it('declares every registered command', () => {
        const registered = registeredIds(extensionSource, 'registerCommand');
        for (const id of registered) expect(declared, `registerCommand ${id}`).toContain(id);
    });

    it('binds keys only to declared commands', () => {
        for (const kb of pkg.contributes.keybindings) expect(declared).toContain(kb.command);
    });

    it('puts only declared commands in menus', () => {
        for (const items of Object.values(pkg.contributes.menus) as { command: string }[][]) {
            for (const item of items) expect(declared).toContain(item.command);
        }
    });

    it('registers every custom editor viewType', () => {
        const registered = registeredIds(extensionSource, 'registerCustomEditorProvider');
        for (const editor of pkg.contributes.customEditors) {
            expect(registered, `customEditors ${editor.viewType}`).toContain(editor.viewType);
        }
    });

    it('registers no viewType that package.json does not declare', () => {
        const viewTypes = pkg.contributes.customEditors.map((e: { viewType: string }) => e.viewType);
        for (const id of registeredIds(extensionSource, 'registerCustomEditorProvider')) {
            expect(viewTypes).toContain(id);
        }
    });
});
