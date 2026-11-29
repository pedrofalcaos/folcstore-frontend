import path from 'node:path';
import { defineConfig } from '@playwright/test';

// Plano de Testes E2 (TC01–TC17) contra o backend Express com a massa do base-db.json.
// A API sobe com banco temporário (equivalente ao `npm run produzirDB`) a cada execução.
// Uso: npm run test:plano   (requer ../folcstore-backend com dependências instaladas)
export const SENHA_PLANO = process.env.SEED_PASSWORD || 'senha123';

export default defineConfig({
  testDir: './tests/plano', testMatch: '**/*.plano.ts', workers: 1, fullyParallel: false, timeout: 120000,
  use: { baseURL: 'http://127.0.0.1:3200', channel: 'chrome', headless: true, trace: 'retain-on-failure', actionTimeout: 10000 },
  webServer: [
    { command: `node ../folcstore-backend/tests/iniciar-plano.mjs "${path.resolve('base-db.json')}"`, url: 'http://127.0.0.1:3203/api/health',
      timeout: 180000, reuseExistingServer: false,
      env: { PORT: '3203', HOST: '127.0.0.1', FRONTEND_URL: 'http://127.0.0.1:3200', SEED_PASSWORD: SENHA_PLANO } },
    { command: 'npm run dev -- --hostname 127.0.0.1 --port 3200', url: 'http://127.0.0.1:3200', timeout: 180000, reuseExistingServer: false,
      env: { NEXT_PUBLIC_BACKEND_URL: 'http://127.0.0.1:3203/api' } },
  ],
});
