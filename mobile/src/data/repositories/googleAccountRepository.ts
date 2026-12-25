import { getDatabase } from '@/data/db/database';
import type { Shop } from '@/domain/records';

export async function getShopForGoogleAccount(
  accountId: string,
): Promise<Shop | null> {
  const db = await getDatabase();

  return db.getFirstAsync<Shop>(
    `SELECT s.*
     FROM shops s
     INNER JOIN google_accounts a ON a.shop_id = s.id
     WHERE a.account_id = ?`,
    accountId,
  );
}
