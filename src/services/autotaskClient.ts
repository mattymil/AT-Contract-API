import got, { Got } from 'got';
import { getLogger } from './logger';

export interface AutotaskClientOptions {
  baseUrl: string;
  apiUser: string;
  apiSecret: string;
  integrationCode: string;
}

export interface ContractItem {
  Id: number | string;
  ContractName?: string;
  EndDate?: string;
  [key: string]: unknown;
}

export class AutotaskClient {
  private baseUrl: string;
  private apiUser: string;
  private apiSecret: string;
  private integrationCode: string;
  private http: Got;

  constructor(options: AutotaskClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.apiUser = options.apiUser;
    this.apiSecret = options.apiSecret;
    this.integrationCode = options.integrationCode;
    this.http = got.extend({
      prefixUrl: this.baseUrl,
      timeout: { request: 15000 },
      retry: {
        limit: 3,
        methods: ['GET', 'POST', 'PUT'],
        statusCodes: [408, 429, 500, 502, 503, 504],
      },
      hooks: {
        beforeRequest: [options => {
          options.headers['Content-Type'] = 'application/json';
          options.headers['User-Agent'] = 'AT-Contract-API';
          options.headers['ApiIntegrationCode'] = this.integrationCode;
          options.headers['UserName'] = this.apiUser;
          options.headers['Secret'] = this.apiSecret;
        }],
      },
    });
    getLogger().info({ baseUrl: this.baseUrl }, 'Autotask client initialized');
  }

  async queryContractsExpiringBefore(isoDate: string): Promise<ContractItem[]> {
    const body = {
      filter: [
        { field: 'EndDate', op: 'lessThanOrEquals', value: isoDate },
        { field: 'Status', op: 'notequal', value: 'Terminated' },
      ],
    };
    // Endpoint and field names may vary; adjust per Autotask API docs
    const res: any = await this.http.post('v1.0/Contracts/query', { json: body }).json();
    return res.items || [];
  }

  async findExistingRenewalTicket(contractId: number | string): Promise<any | null> {
    const body = {
      filter: [
        { field: 'Status', op: 'notequal', value: 'Complete' },
        { field: 'Title', op: 'contains', value: 'Renew Contract - ' },
        { field: 'UserDefinedFields', op: 'contains', value: `ContractID:${contractId}` },
      ],
    };
    const res: any = await this.http.post('v1.0/Tickets/query', { json: body }).json();
    const items = res.items || [];
    return items.length > 0 ? items[0] : null;
  }

  async createRenewalTicket(contract: ContractItem, ticketConfig: any): Promise<any> {
    const title = `Renew Contract - ${contract.ContractName ?? contract.Id} (ContractID:${contract.Id})`;
    const body = {
      Title: title,
      QueueID: ticketConfig.ticketQueueId,
      Status: ticketConfig.ticketStatusId,
      Priority: ticketConfig.ticketPriorityId,
      IssueType: ticketConfig.ticketIssueTypeId,
      SubIssueType: ticketConfig.ticketSubIssueTypeId,
      Source: ticketConfig.ticketSourceId,
      DueDateTime: ticketConfig.dueDateIso,
      UserDefinedFields: [
        { Name: 'ContractID', Value: String(contract.Id) },
        { Name: 'ContractEndDate', Value: String(contract.EndDate) },
      ],
      Description: `Auto-created renewal reminder.\n\nContract: ${contract.ContractName ?? 'Unknown'}\nContract ID: ${contract.Id}\nExpiration: ${contract.EndDate}\n\nPlease review terms and contact the client to discuss renewal options.`,
    };
    const res: any = await this.http.post('v1.0/Tickets', { json: body }).json();
    return res;
  }
}
