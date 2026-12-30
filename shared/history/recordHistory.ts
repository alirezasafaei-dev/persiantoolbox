export type HistoryPayload = {
  tool: string;
  inputSummary: string;
  outputSummary: string;
  outputUrl?: string;
};

export function normalizeHistoryOutputUrl(input?: string | null): string | undefined {
  if (!input) {
    return undefined;
  }
  const trimmed = input.trim();
  if (!trimmed.length) {
    return undefined;
  }
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return undefined;
  }
  return trimmed;
}

type HistoryQueryInput = {
  search?: string;
  tool?: string;
  dateRange?: string;
};

export function buildHistoryQuery(filters?: HistoryQueryInput, defaultLimit = 50): string {
  const url = new URL('http://localhost');
  url.searchParams.set('limit', defaultLimit.toString());
  if (filters?.search?.trim()) {
    url.searchParams.set('search', filters.search);
  }
  if (filters?.tool?.trim()) {
    url.searchParams.set('tool', filters.tool);
  }
  if (filters?.dateRange) {
    url.searchParams.set('dateRange', filters.dateRange);
  }
  return url.search;
}

// History storage is disabled. Publish only to the currently mounted tool and
// never retain a payload, a file URL or a reference to a previous page.
export type PageAction = Omit<HistoryPayload, 'outputUrl'>;
const listeners = new Set<(notice: PageAction) => void>();

export function onPageAction(listener: (notice: PageAction) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function recordHistory({
  tool,
  inputSummary,
  outputSummary,
}: HistoryPayload): Promise<void> {
  for (const listener of listeners) {
    listener({ tool, inputSummary, outputSummary });
  }
}
