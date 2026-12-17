import { catalogUrlIdentity, type CatalogCard } from '@/lib/ai/catalog-card';
import { discoverCatalogSeed } from '@/lib/ai/catalog-seed';
import { query, withTransaction } from '@/lib/server/db';

type CatalogRow = { payload: CatalogCard; version: number };
export type CatalogRecord = CatalogCard & { version: number };

function record(row: CatalogRow): CatalogRecord {
  return { ...row.payload, version: row.version };
}

export async function listCatalogRecords(): Promise<CatalogRecord[]> {
  const { rows } = await query<CatalogRow>(
    'SELECT payload, version FROM discover_catalog_cards ORDER BY id',
  );
  const ids = new Set(rows.map(({ payload }) => payload.id));
  const pendingSeed = discoverCatalogSeed.filter((card) => !ids.has(card.id));
  return [...pendingSeed.map((card) => ({ ...card, version: 0 })), ...rows.map(record)];
}

export class CatalogConflict extends Error {
  constructor() {
    super('This card was edited elsewhere or its URL is already in use');
    this.name = 'CatalogConflict';
  }
}

export async function saveCatalogRecord(
  card: CatalogCard,
  expectedVersion: number,
  actorId: string,
): Promise<CatalogRecord> {
  const identity = catalogUrlIdentity(card.url);
  const reserved = discoverCatalogSeed.some(
    (seed) => seed.id !== card.id && catalogUrlIdentity(seed.url) === identity,
  );
  if (!identity || reserved) {
    throw new CatalogConflict();
  }

  return withTransaction(async (tx) => {
    const nextVersion = expectedVersion + 1;
    const payload = JSON.stringify(card);
    let result;
    if (expectedVersion === 0) {
      result = await tx<CatalogRow>(
        `INSERT INTO discover_catalog_cards (id, url_identity, payload, version)
        VALUES ($1, $2, $3::jsonb, $4)
        ON CONFLICT DO NOTHING
        RETURNING payload, version`,
        [card.id, identity, payload, nextVersion],
      );
    } else {
      try {
        result = await tx<CatalogRow>(
          `UPDATE discover_catalog_cards SET url_identity = $2, payload = $3::jsonb, version = $4
          WHERE id = $1 AND version = $5
          RETURNING payload, version`,
          [card.id, identity, payload, nextVersion, expectedVersion],
        );
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
          throw new CatalogConflict();
        }
        throw error;
      }
    }

    const saved = result.rows[0];
    if (!saved) {
      throw new CatalogConflict();
    }
    await tx(
      `INSERT INTO discover_catalog_revisions (card_id, version, actor_id, payload)
      VALUES ($1, $2, $3, $4::jsonb)`,
      [card.id, saved.version, actorId, payload],
    );
    return record(saved);
  });
}
