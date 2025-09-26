import { getLogger } from '../services/logger';
import { loadConfig } from '../services/config';
import { DedupeStore } from '../services/dedupeStore';
import { AutotaskClient } from '../services/autotaskClient';
import { RenewalService } from '../services/renewalService';

export const handler = async (event: any = {}) => {
  const log = getLogger();
  log.info({ event }, 'start run');

  const cfg = await loadConfig();

  const client = new AutotaskClient({
    baseUrl: cfg.autotaskBaseUrl,
    apiUser: cfg.secrets.apiUser,
    apiSecret: cfg.secrets.apiSecret,
    integrationCode: cfg.secrets.integrationCode,
  });

  const dedupeTable = process.env.DEDUPE_TABLE;
  const dedupe = new DedupeStore(dedupeTable);

  const service = new RenewalService({
    autotaskClient: client,
    dedupeStore: dedupe,
    cfg,
    concurrency: 5,
  });

  await service.run();

  log.info('completed run');
  return { ok: true };
};
