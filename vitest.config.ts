import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [
        'src/**/generated/**',
        'src/composition.ts',
        'src/config.ts',
        'src/entrypoints/main.ts',
        'src/entrypoints/chat.ts',
        'src/entrypoints/serve.ts',
        'src/entrypoints/notes-pdf.ts',
        'src/web/client.ts',
      ],
      thresholds: {
        perFile: true,
        lines: 100,
        branches: 100,
        functions: 100,
        statements: 100,
      },
    },
  },
});
