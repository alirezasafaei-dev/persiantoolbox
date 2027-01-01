import { describe, expect, it } from 'vitest';
import {
  summarizeWorkerProtocol,
  validateWorkerResult,
} from '../../scripts/growth/agent-loop/codex-worker-evidence.js';

const records = [
  { type: 'thread.started', thread_id: 'synthetic-thread' },
  { type: 'turn.started' },
  { type: 'item.completed', item: { type: 'agent_message', text: '{"answer":9}' } },
  {
    type: 'turn.completed',
    usage: { input_tokens: 100, output_tokens: 10, cached_input_tokens: 0 },
  },
].map((event) => JSON.stringify(event));

const reconnect = (attempt: number) =>
  JSON.stringify({
    type: 'error',
    message: `Reconnecting... ${attempt}/5 (stream disconnected before completion: fixture)`,
  });
const fallback = JSON.stringify({
  type: 'item.completed',
  item: {
    type: 'error',
    message:
      'Falling back from WebSockets to HTTPS transport. stream disconnected before completion: fixture',
  },
});

describe('Codex worker evidence gate', () => {
  it('accepts the bounded transport recovery sequence after independent validation', () => {
    const stream = [
      ...records.slice(0, 2),
      ...[2, 3, 4, 5].map(reconnect),
      fallback,
      ...records.slice(2),
    ];
    expect(
      validateWorkerResult(0, stream.join('\n'), '{"answer":9}', (value) => {
        expect(value).toEqual({ answer: 9 });
      }),
    ).toMatchObject({ reconnects: 4, httpsFallback: true });
  });

  it.each([
    [reconnect(2), reconnect(2), fallback],
    [reconnect(2), fallback],
    [...[2, 3, 4, 5].map(reconnect), fallback, fallback],
    [...[2, 3, 4, 5].map(reconnect), fallback, '{"type":"error","message":"401 Unauthorized"}'],
    [
      ...[2, 3, 4, 5].map(reconnect),
      fallback,
      '{"type":"item.started","item":{"type":"command_execution"}}',
    ],
  ])('rejects an unsupported recovery sequence', (...noticeEvents) => {
    const stream = [...records.slice(0, 2), ...noticeEvents, ...records.slice(2)];
    expect(() => validateWorkerResult(0, stream.join('\n'), '{"answer":9}', () => {})).toThrow();
  });
  it('reports only fixed categories for protocol failures', () => {
    const jsonl = [
      ...records.slice(0, -1),
      '{"type":"item.completed","item":{"type":"error","message":"private marker"}}',
      '{"type":"error","message":"private marker"}',
      '{"type":"private marker"}',
      'private marker',
      records.at(-1)!,
    ].join('\n');
    const summary = summarizeWorkerProtocol(jsonl, '{"answer":9}');
    expect(summary).toEqual({
      lines: 8,
      starts: 1,
      completions: 1,
      messages: 1,
      errorItems: 1,
      streamErrors: 1,
      progressItems: 0,
      unknownEvents: 1,
      malformedLines: 1,
      finalMatchesArtifact: true,
    });
    expect(JSON.stringify(summary)).not.toContain('private marker');
  });
  it('accepts validated JSON and returns bounded usage only', () => {
    expect(
      validateWorkerResult(0, records.join('\n'), '{"answer":9}', (result) => {
        expect(result).toEqual({ answer: 9 });
      }),
    ).toEqual({ inputTokens: 100, outputTokens: 10, cachedInputTokens: 0 });
  });

  it.each([
    [1, records, '{"answer":9}'],
    [0, records.slice(0, -1), '{"answer":9}'],
    [
      0,
      [
        ...records.slice(0, -1),
        '{"type":"item.completed","item":{"type":"command_execution"}}',
        records.at(-1)!,
      ],
      '{"answer":9}',
    ],
    [0, records, '{"answer":8}'],
    [0, [...records, 'garbage'], '{"answer":9}'],
  ])('rejects an unverified receipt', (code, events, result) => {
    expect(() => validateWorkerResult(code, events.join('\n'), result, () => {})).toThrow();
  });

  it('lets the independent acceptance check reject a syntactically valid result', () => {
    expect(() =>
      validateWorkerResult(0, records.join('\n'), '{"answer":9}', () => {
        throw new Error('acceptance criteria failed');
      }),
    ).toThrow('acceptance criteria failed');
  });
});
