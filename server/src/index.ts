import { assertProductionConfig, serverEnv } from './config/env';
import { createApp } from './app';
import { loadDevStoreFile } from './repositories/storePersistence';
import { logger } from './utils/logger';

// Fail-fast production check: refuses mock auth, in-memory store, or weak secrets in production
assertProductionConfig();

const persistFilePath =
  serverEnv.STORE_MODE === 'dev-file' || serverEnv.DEV_STORE_FILE
    ? serverEnv.DEV_STORE_FILE || '.data/styliq-dev-store.json'
    : undefined;

const restoredStore = persistFilePath ? loadDevStoreFile(persistFilePath) ?? undefined : undefined;
const app = createApp(restoredStore, { persistFilePath });

app.listen(serverEnv.PORT, () => {
  logger.info('STYLIQ Express API listening', {
    port: serverEnv.PORT,
    nodeEnv: serverEnv.NODE_ENV,
    storeMode: persistFilePath ? 'dev-file' : serverEnv.DATABASE_URL ? 'postgres-configured' : 'dev-memory',
    phase6MonetizationLocked: true,
  });
});
