import { build } from 'esbuild';
import { cpSync, existsSync, rmSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = dirname(fileURLToPath(import.meta.url));
const prod = process.argv.includes('--prod');
const out = join(root, 'out');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
    entryPoints: [join(root, 'src/extension.ts')],
    bundle: true,
    outfile: join(out, 'extension.js'),
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    external: ['vscode'],
    sourcemap: prod ? false : true,
    minify: prod,
    logLevel: 'info',
});

for (const dir of ['webview', 'resources']) {
    const from = join(root, dir);
    if (existsSync(from)) cpSync(from, join(out, dir), { recursive: true });
}
