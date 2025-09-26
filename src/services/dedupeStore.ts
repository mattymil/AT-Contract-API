import { DynamoDBClient, GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';

export class DedupeStore {
  private tableName: string;
  private ddb: DynamoDBClient;

  constructor(tableName?: string) {
    if (!tableName) throw new Error('DEDUPETable not configured');
    this.tableName = tableName;
    this.ddb = new DynamoDBClient({});
  }

  async exists(key: string): Promise<boolean> {
    const res = await this.ddb.send(
      new GetItemCommand({ TableName: this.tableName, Key: marshall({ dedupeKey: key }) }),
    );
    return !!res.Item;
  }

  async put(key: string, ttlEpochSeconds: number): Promise<void> {
    const item = {
      dedupeKey: key,
      ttl: ttlEpochSeconds,
      createdAt: new Date().toISOString(),
    } as const;
    await this.ddb.send(
      new PutItemCommand({
        TableName: this.tableName,
        Item: marshall(item),
        ConditionExpression: 'attribute_not_exists(dedupeKey)',
      }),
    );
  }
}
