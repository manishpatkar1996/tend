import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: { include: ['tests/unit/**/*.test.ts'], globalSetup: ['tests/unit/global-setup.ts'], testTimeout: 30000, env: { MOCK_STREAM_MS: '0' } },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
});
