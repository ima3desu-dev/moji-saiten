import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['test/**/*.test.ts'],
    testTimeout: 60000,
    setupFiles: ['test/setup.ts'],
    // 1つのテストが大きな画像とフォントを使うので、同時に動かす数を抑える(メモリ不足を防ぐ)
    maxWorkers: 2,
    minWorkers: 1,
  },
});
