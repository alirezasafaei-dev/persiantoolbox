import { cache } from 'react';
import { parseCatalogCard, type CatalogCard } from '@/lib/ai/catalog-card';
import { discoverCatalogSeed } from '@/lib/ai/catalog-seed';
import { listCatalogRecords } from '@/lib/server/discoverCatalog';

export const getPublicDiscoverCatalog = cache(async (): Promise<readonly CatalogCard[] | null> => {
  if (!process.env['DATABASE_URL']) {
    return discoverCatalogSeed;
  }
  try {
    return (await listCatalogRecords()).flatMap((record) => {
      const parsed = parseCatalogCard(record);
      return parsed.ok && parsed.card.status === 'published' ? [parsed.card] : [];
    });
  } catch {
    return null;
  }
});
