import pLimit from 'p-limit';
import { getLogger } from './logger';
import { endOfDayIso, addDays, dueDateFromEndDate } from '../utils/date';
import type { AutotaskClient } from './autotaskClient';
import type { AppConfig } from './config';

export class RenewalService {
  private client: AutotaskClient;
  private dedupe: { exists: (key: string) => Promise<boolean>; put: (key: string, ttl: number) => Promise<void> };
  private cfg: AppConfig;
  private concurrency: number;

  constructor(opts: { autotaskClient: AutotaskClient; dedupeStore: any; cfg: AppConfig; concurrency?: number }) {
    this.client = opts.autotaskClient;
    this.dedupe = opts.dedupeStore;
    this.cfg = opts.cfg;
    this.concurrency = opts.concurrency ?? 5;
  }

  async run(): Promise<void> {
    const log = getLogger();
    const now = new Date();
    const cutoff = endOfDayIso(addDays(now, this.cfg.renewalDaysAhead));

    log.info({ cutoff }, 'querying contracts expiring before cutoff');
    const contracts = await this.client.queryContractsExpiringBefore(cutoff);

    let created = 0;
    let skipped = 0;
    let duplicated = 0;
    let failed = 0;

    const limit = pLimit(this.concurrency);
    await Promise.all(
      contracts.map(contract =>
        limit(async () => {
          const endDate = (contract as any).EndDate ?? '';
          const key = `${contract.Id}:${String(endDate).slice(0, 10)}`;
          try {
            if (await this.dedupe.exists(key)) {
              duplicated += 1;
              log.info({ contractId: contract.Id, dedupeKey: key }, 'duplicate key exists');
              return;
            }

            const existing = await this.client.findExistingRenewalTicket(contract.Id, this.cfg.ticketStatusId);
            if (existing) {
              skipped += 1;
              log.info({ contractId: contract.Id, ticketId: existing.id }, 'existing renewal ticket found');
              return;
            }

            // Due date: 7 days before contract EndDate at 09:00 in configured time zone
            const dueDateIso = dueDateFromEndDate(String(endDate), 7, 9, this.cfg.timeZone);
            const ticketConfig = {
              ticketQueueId: this.cfg.ticketQueueId,
              ticketStatusId: this.cfg.ticketStatusId,
              ticketPriorityId: this.cfg.ticketPriorityId,
              ticketIssueTypeId: this.cfg.ticketIssueTypeId,
              ticketSubIssueTypeId: this.cfg.ticketSubIssueTypeId,
              ticketSourceId: this.cfg.ticketSourceId,
              dueDateIso,
              assignedResourceId: this.cfg.assignedResourceId,
            };

            const createdTicket = await this.client.createRenewalTicket(contract as any, ticketConfig);
            const ttl = Math.floor(now.getTime() / 1000) + this.cfg.dedupeTtlDays * 86400;
            await this.dedupe.put(key, ttl);

            created += 1;
            log.info({ contractId: contract.Id, ticketId: createdTicket.id, dedupeKey: key }, 'created renewal ticket');
          } catch (err: any) {
            failed += 1;
            log.error({ err: String(err), contractId: contract.Id, dedupeKey: key }, 'failed to process contract');
          }
        }),
      ),
    );

    log.info({ total: contracts.length, created, skipped, duplicated, failed }, 'run summary');
  }
}
