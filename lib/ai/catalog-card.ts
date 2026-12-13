export const catalogStatuses = ['draft', 'published', 'inactive'] as const;
export const catalogAccessTypes = [
  'free',
  'limited-free',
  'recurring-credits',
  'one-time-credits',
  'trial',
  'paid',
  'open-source',
  'unknown',
] as const;

export type CatalogStatus = (typeof catalogStatuses)[number];
export type CatalogAccessType = (typeof catalogAccessTypes)[number];

export type CatalogCard = {
  id: string;
  name: string;
  category: string;
  description: string;
  plan: string;
  url: string;
  source: string;
  access: CatalogAccessType;
  status: CatalogStatus;
  reviewedOn: string;
  guideSlug: string | null;
  regionNote?: string;
  regionSource?: string;
};

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const freeAccess = new Set<CatalogAccessType>([
  'free',
  'limited-free',
  'recurring-credits',
  'open-source',
]);

function httpsUrl(value: string): URL | null {
  if (!value || value.length > 2048) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function catalogUrlIdentity(value: string): string | null {
  const url = httpsUrl(value);
  if (!url) {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, '');
  url.searchParams.sort();
  return `${url.host.replace(/^www\./, '')}${path}${url.search}`;
}

function validReviewDate(value: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > today) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateCatalogCard(
  input: CatalogCard,
  today = new Date().toISOString().slice(0, 10),
): string[] {
  const errors: string[] = [];
  if (input.id.length > 64 || !slugPattern.test(input.id)) {
    errors.push('id');
  }
  for (const [field, value, max] of [
    ['name', input.name, 100],
    ['category', input.category, 80],
    ['description', input.description, 400],
    ['plan', input.plan, 600],
  ] as const) {
    if (!value.trim() || value.length > max) {
      errors.push(field);
    }
  }
  if (!httpsUrl(input.url)) {
    errors.push('url');
  }
  if (!httpsUrl(input.source)) {
    errors.push('source');
  }
  if (Boolean(input.regionNote) || Boolean(input.regionSource)) {
    if (!input.regionNote?.trim() || input.regionNote.length > 300) {
      errors.push('regionNote');
    }
    if (!httpsUrl(input.regionSource ?? '')) {
      errors.push('regionSource');
    }
  }
  if (!catalogStatuses.includes(input.status)) {
    errors.push('status');
  }
  if (!catalogAccessTypes.includes(input.access)) {
    errors.push('access');
  }
  if (input.status === 'published' && !freeAccess.has(input.access)) {
    errors.push('publishedAccess');
  }
  if (!validReviewDate(input.reviewedOn, today)) {
    errors.push('reviewedOn');
  }
  if (
    input.guideSlug !== null &&
    (input.guideSlug.length > 120 || !slugPattern.test(input.guideSlug))
  ) {
    errors.push('guideSlug');
  }
  return errors;
}

const textFields = [
  'id',
  'name',
  'category',
  'description',
  'plan',
  'url',
  'source',
  'access',
  'status',
  'reviewedOn',
] as const;
const optionalTextFields = ['regionNote', 'regionSource'] as const;

export function parseCatalogCard(
  value: unknown,
  today?: string,
): { ok: true; card: CatalogCard } | { ok: false; errors: string[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['card'] };
  }
  const input = value as Record<string, unknown>;
  const errors: string[] = textFields.filter((field) => typeof input[field] !== 'string');
  for (const field of optionalTextFields) {
    if (input[field] !== undefined && typeof input[field] !== 'string') {
      errors.push(field);
    }
  }
  if (input['guideSlug'] !== null && typeof input['guideSlug'] !== 'string') {
    errors.push('guideSlug');
  }
  if (errors.length) {
    return { ok: false, errors };
  }
  const entry = Object.fromEntries(
    [...textFields, 'guideSlug', ...optionalTextFields.filter((field) => input[field])].map(
      (field) => [field, input[field]],
    ),
  );
  const card = entry as CatalogCard;
  const validation = validateCatalogCard(card, today);
  return validation.length ? { ok: false, errors: validation } : { ok: true, card };
}
export function catalogReviewIsStale(reviewedOn: string, today: string, maxAgeDays = 90): boolean {
  const day = 86_400_000;
  return Date.parse(today) - Date.parse(reviewedOn) >= maxAgeDays * day;
}

export function validatedCatalogSeed(cards: readonly CatalogCard[]): readonly CatalogCard[] {
  const ids = new Set<string>();
  const destinations = new Set<string>();
  for (const card of cards) {
    const errors = validateCatalogCard(card);
    const destination = catalogUrlIdentity(card.url);
    if (errors.length || !destination || ids.has(card.id) || destinations.has(destination)) {
      throw new Error(`Invalid Discover seed card ${card.id}: ${errors.join(', ') || 'duplicate'}`);
    }
    ids.add(card.id);
    destinations.add(destination);
  }
  return cards;
}
