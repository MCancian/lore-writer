import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['test/**/*.test.ts'],
        exclude: ['test/build-output.test.ts', 'node_modules/**'],
        environment: 'node',
    },
});
