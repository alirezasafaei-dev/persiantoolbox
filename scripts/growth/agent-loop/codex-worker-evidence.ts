function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid Codex worker event');
  }
  return value as Record<string, unknown>;
}

function tokens(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid Codex worker usage');
  }
  return value;
}

export function validateWorkerResult(
  exitCode: number,
  jsonl: string,
  artifact: string,
  accept: (value: unknown) => void,
) {
  if (exitCode !== 0 || jsonl.length > 256_000 || artifact.length > 32_000) {
    throw new Error('Codex worker did not complete within its output contract');
  }
  const lines = jsonl.trim().split(/\r?\n/);
  const events = lines.map((line) => record(JSON.parse(line) as unknown));
  const types = events.map((event) => event['type']);
  if (
    events.length < 4 ||
    types[0] !== 'thread.started' ||
    types[1] !== 'turn.started' ||
    types.at(-1) !== 'turn.completed'
  ) {
    throw new Error('Invalid Codex worker lifecycle');
  }

  let message: string | undefined;
  for (const event of events.slice(2, -1)) {
    if (event['type'] !== 'item.completed') throw new Error('Unexpected Codex worker event');
    const item = record(event['item']);
    if (item['type'] === 'reasoning') continue;
    if (item['type'] !== 'agent_message' || typeof item['text'] !== 'string' || message) {
      throw new Error('Unexpected Codex worker item');
    }
    message = item['text'].trim();
  }
  if (!message || message !== artifact.trim()) {
    throw new Error('Codex worker artifact does not match its final message');
  }

  const usage = record(events.at(-1)?.['usage']);
  const inputTokens = tokens(usage['input_tokens']);
  const outputTokens = tokens(usage['output_tokens']);
  const cachedInputTokens = tokens(usage['cached_input_tokens']);
  if (cachedInputTokens > inputTokens) throw new Error('Invalid Codex worker cache usage');
  accept(JSON.parse(message) as unknown);
  return { inputTokens, outputTokens, cachedInputTokens };
}
