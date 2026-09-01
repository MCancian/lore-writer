import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { join } from 'path';

// Requires `node build.mjs` to have run. run_all_tests.sh orders this after the build job.
const out = join(__dirname, '../out');

describe('build output', () => {
    it('emits the bundle and copies the static trees', () => {
        expect(existsSync(join(out, 'extension.js'))).toBe(true);
        expect(existsSync(join(out, 'webview/index.html'))).toBe(true);
        expect(existsSync(join(out, 'webview/footnoteInsert.js'))).toBe(true);
        expect(existsSync(join(out, 'resources/template'))).toBe(true);
    });
});
