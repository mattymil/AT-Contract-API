import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { config as dotenvConfig } from 'dotenv';
import { z } from 'zod';

const ConfigSchema = z.object({
  renewalDaysAhead: z.number().int().positive().default(90),
  autotaskBaseUrl: z.string().url(),
  ticketQueueId: z.number().int(),
  ticketStatusId: z.number().int(),
  ticketPriorityId: z.number().int(),
  ticketIssueTypeId: z.number().int(),
  ticketSubIssueTypeId: z.number().int(),
  ticketSourceId: z.number().int(),
  assignedResourceId: z.number().int().optional(),
  timeZone: z.string().default('America/New_York'),
  dedupeTtlDays: z.number().int().positive().default(365),
  secrets: z.object({
    apiUser: z.string(),
    apiSecret: z.string(),
    integrationCode: z.string(),
  }),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

export async function loadConfig(): Promise<AppConfig> {
  const stage = process.env.STAGE || 'dev';
  if (stage === 'dev') {
    dotenvConfig();
    const cfg = {
      renewalDaysAhead: Number(process.env.RENEWAL_DAYS_AHEAD || '90'),
      autotaskBaseUrl: String(process.env.AUTOTASK_BASE_URL),
      ticketQueueId: Number(process.env.TICKET_QUEUE_ID),
      ticketStatusId: Number(process.env.TICKET_STATUS_ID),
      ticketPriorityId: Number(process.env.TICKET_PRIORITY_ID),
      ticketIssueTypeId: Number(process.env.TICKET_ISSUETYPE_ID),
      ticketSubIssueTypeId: Number(process.env.TICKET_SUBISSUETYPE_ID),
      ticketSourceId: Number(process.env.TICKET_SOURCE_ID),
      assignedResourceId: process.env.ASSIGNED_RESOURCE_ID ? Number(process.env.ASSIGNED_RESOURCE_ID) : undefined,
      timeZone: String(process.env.TIME_ZONE || 'America/New_York'),
      dedupeTtlDays: Number(process.env.DEDUPE_TTL_DAYS || '365'),
      secrets: {
        apiUser: String(process.env.AUTOTASK_API_USER),
        apiSecret: String(process.env.AUTOTASK_API_SECRET),
        integrationCode: String(process.env.AUTOTASK_INTEGRATION_CODE),
      },
    };
    return ConfigSchema.parse(cfg);
  }

  const ssm = new SSMClient({});
  const secrets = new SecretsManagerClient({});
  const path = process.env.CONFIG_SSM_PATH;
  const secretName = process.env.AUTOTASK_SECRET_NAME;

  if (!path || !secretName) {
    throw new Error('Missing CONFIG_SSM_PATH or AUTOTASK_SECRET_NAME');
  }

  const p = await ssm.send(new GetParameterCommand({ Name: path, WithDecryption: true }));
  const ssmCfg = JSON.parse(p.Parameter?.Value || '{}');

  const s = await secrets.send(new GetSecretValueCommand({ SecretId: secretName }));
  const secretObj = s.SecretString ? JSON.parse(s.SecretString) : {};

  const merged = { ...ssmCfg, secrets: secretObj };
  return ConfigSchema.parse(merged);
}
