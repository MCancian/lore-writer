import { defineConfig } from 'vitest/config';

// Checks that require `node build.mjs` to have run. Driven by run_all_tests.sh.
export default defineConfig({
    test: {
        include: ['test/build-output.test.ts'],
        environment: 'node',
    },
});
