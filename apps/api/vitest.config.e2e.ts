import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/setup-env.ts'],
    // Los archivos comparten una sola base de datos: se ejecutan en serie
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
