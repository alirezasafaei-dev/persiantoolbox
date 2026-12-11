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

export function summarizeWorkerProtocol(jsonl: string, artifact: string) {
  const lines = jsonl.trim().split(/\r?\n/);
  const summary = {
    lines: lines.length,
    starts: 0,
    completions: 0,
    messages: 0,
    errorItems: 0,
    streamErrors: 0,
    progressItems: 0,
    unknownEvents: 0,
    malformedLines: 0,
    finalMatchesArtifact: false,
  };
  for (const line of lines) {
    try {
      const event = record(JSON.parse(line) as unknown);
      switch (event['type']) {
        case 'thread.started':
          break;
        case 'turn.started':
          summary.starts += 1;
          break;
        case 'turn.completed':
          summary.completions += 1;
          break;
        case 'error':
          summary.streamErrors += 1;
          break;
        case 'item.started':
        case 'item.updated':
          summary.progressItems += 1;
          break;
        case 'item.completed': {
          const item = record(event['item']);
          if (item['type'] === 'reasoning') break;
          if (item['type'] === 'agent_message' && typeof item['text'] === 'string') {
            summary.messages += 1;
            summary.finalMatchesArtifact = item['text'].trim() === artifact.trim();
          } else if (item['type'] === 'error') summary.errorItems += 1;
          else summary.unknownEvents += 1;
          break;
        }
        default:
          summary.unknownEvents += 1;
      }
    } catch {
      summary.malformedLines += 1;
    }
  }
  return summary;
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
  let reconnects = 0;
  let lastAttempt = 0;
  let httpsFallback = false;
  for (const event of events.slice(2, -1)) {
    // Codex 0.153.4 emits transport reconnect notices as top-level errors.
    // Accept only its finite reconnect sequence that ends in HTTPS fallback.
    if (event['type'] === 'error' && !message && !httpsFallback) {
      const retry =
        typeof event['message'] === 'string'
          ? /^Reconnecting\.\.\. ([1-5])\/5 \(stream disconnected before completion: [^\r\n]+\)$/i.exec(
              event['message'],
            )
          : null;
      const attempt = Number(retry?.[1]);
      if (retry && (lastAttempt === 0 ? attempt <= 2 : attempt === lastAttempt + 1)) {
        reconnects += 1;
        lastAttempt = attempt;
        continue;
      }
    }
    if (event['type'] !== 'item.completed') throw new Error('Unexpected Codex worker event');
    const item = record(event['item']);
    if (item['type'] === 'reasoning') continue;
    if (
      !message &&
      !httpsFallback &&
      lastAttempt === 5 &&
      item['type'] === 'error' &&
      typeof item['message'] === 'string' &&
      /^Falling back from WebSockets to HTTPS transport\. stream disconnected before completion: [^\r\n]+$/i.test(
        item['message'],
      )
    ) {
      httpsFallback = true;
      continue;
    }
    if (item['type'] !== 'agent_message' || typeof item['text'] !== 'string' || message) {
      throw new Error('Unexpected Codex worker item');
    }
    message = item['text'].trim();
  }
  if (reconnects > 0 && !httpsFallback) throw new Error('Incomplete Codex transport recovery');
  if (!message || message !== artifact.trim()) {
    throw new Error('Codex worker artifact does not match its final message');
  }

  const usage = record(events.at(-1)?.['usage']);
  const inputTokens = tokens(usage['input_tokens']);
  const outputTokens = tokens(usage['output_tokens']);
  const cachedInputTokens = tokens(usage['cached_input_tokens']);
  if (cachedInputTokens > inputTokens) throw new Error('Invalid Codex worker cache usage');
  accept(JSON.parse(message) as unknown);
  return {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    ...(httpsFallback ? { reconnects, httpsFallback } : {}),
  };
}
