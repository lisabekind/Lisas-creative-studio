// Claude API wrapper: structured JSON calls, usage ledger and a hard monthly budget.
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { db, now } from '../db.js';

// USD per million tokens (input, output, cache read). Cache writes bill 1.25x input.
const PRICES = {
  'claude-opus-5-5': { in: 4, out: 20, cacheRead: 0.2 },
  'claude-opus-5': { in: 5, out: 25, cacheRead: 0.5 },
  'claude-opus-4-8': { in: 5, out: 25, cacheRead: 0.5 },
  'claude-sonnet-5-5': { in: 2, out: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { in: 2, out: 10, cacheRead: 0.2 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01 },
};
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

export class BudgetExceededError extends Error {
  constructor(spent, limit) {
    super(`Monatliches KI-Budget erreicht (${spent.toFixed(2)} € von ${limit.toFixed(2)} €)`);
    this.code = 'BUDGET';
    this.status = 402;
  }
}
export class AiRefusalError extends Error {
  constructor(details) { super(`KI hat die Anfrage abgelehnt${details ? `: ${details}` : ''}`); this.code = 'REFUSAL'; }
}

let client = null;
let stub = null; // test hook only
export function setAiStub(fn) { stub = fn; }

function getClient() {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

export function budgetLimitEur() {
  const s = db.get('settings', 'budget');
  return Number(s?.monthlyEur ?? config.monthlyBudgetEur);
}

export function usageThisMonth() {
  const u = db.get('usage', monthKey()) || { id: monthKey(), costUsd: 0, calls: 0, byPurpose: {} };
  return { ...u, costEur: u.costUsd / config.usdPerEur, limitEur: budgetLimitEur() };
}

export function remainingBudgetEur() {
  const u = usageThisMonth();
  return u.limitEur - u.costEur;
}

function costOf(model, usage) {
  const p = PRICES[model] || PRICES['claude-opus-5-5'];
  const input = usage.input_tokens || 0;
  const cacheW = usage.cache_creation_input_tokens || 0;
  const cacheR = usage.cache_read_input_tokens || 0;
  const out = usage.output_tokens || 0;
  return (input * p.in + cacheW * p.in * 1.25 + cacheR * p.cacheRead + out * p.out) / 1e6;
}

function record(model, usage, purpose) {
  const id = monthKey();
  const u = db.get('usage', id) || { id, costUsd: 0, calls: 0, byPurpose: {} };
  const c = costOf(model, usage);
  u.costUsd += c;
  u.calls += 1;
  u.byPurpose[purpose] = (u.byPurpose[purpose] || 0) + c;
  u.lastCallAt = now();
  db.put('usage', u);
  return c;
}

export function imageBlock(buffer, mediaType = 'image/jpeg') {
  return { type: 'image', source: { type: 'base64', media_type: mediaType, data: buffer.toString('base64') } };
}

/**
 * Ask Claude for a JSON object matching `schema`.
 * @param {object} o
 * @param {string} o.purpose  label for the cost ledger
 * @param {string} o.system   system prompt (stable → cached)
 * @param {Array|string} o.content user content blocks
 * @param {object} o.schema   JSON schema of the answer
 * @param {'low'|'medium'|'high'|'xhigh'|'max'} [o.effort]
 * @param {string} [o.model]
 */
export async function aiJson({ purpose, system, content, schema, effort = 'medium', model, maxTokens = 16000 }) {
  model = model || config.modelStrategy;
  const remaining = remainingBudgetEur();
  if (remaining <= 0) {
    const u = usageThisMonth();
    throw new BudgetExceededError(u.costEur, u.limitEur);
  }

  if (stub || config.aiProvider === 'stub') {
    if (!stub) throw new Error('AI_PROVIDER=stub without registered stub');
    const out = await stub({ purpose, system, content, schema });
    record(model, { input_tokens: 1000, output_tokens: 200 }, purpose);
    return out;
  }

  const response = await getClient().beta.messages.create({
    model,
    max_tokens: maxTokens,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    cache_control: { type: 'ephemeral' },
    system,
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: typeof content === 'string' ? [{ type: 'text', text: content }] : content }],
  });

  record(response.model || model, response.usage || {}, purpose);

  if (response.stop_reason === 'refusal') {
    throw new AiRefusalError(response.stop_details?.explanation);
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error(`KI-Antwort abgeschnitten (${purpose}) – max_tokens erhöhen`);
  }
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

/** Free-form chat turn with tools (Creative Assistant). Returns the raw response. */
export async function aiChat({ system, messages, tools, effort = 'medium', model }) {
  model = model || config.modelStrategy;
  if (remainingBudgetEur() <= 0) {
    const u = usageThisMonth();
    throw new BudgetExceededError(u.costEur, u.limitEur);
  }
  if (stub || config.aiProvider === 'stub') {
    const out = await stub({ purpose: 'assistant', system, messages, tools });
    record(model, { input_tokens: 1000, output_tokens: 200 }, 'assistant');
    return out;
  }
  const response = await getClient().beta.messages.create({
    model,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    cache_control: { type: 'ephemeral' },
    system,
    tools,
    output_config: { effort },
    messages,
  });
  record(response.model || model, response.usage || {}, 'assistant');
  return response;
}

// Helper to build strict JSON schemas compactly.
export const S = {
  str: (description) => ({ type: 'string', ...(description ? { description } : {}) }),
  num: (description) => ({ type: 'number', ...(description ? { description } : {}) }),
  int: (description) => ({ type: 'integer', ...(description ? { description } : {}) }),
  bool: (description) => ({ type: 'boolean', ...(description ? { description } : {}) }),
  enum: (values, description) => ({ type: 'string', enum: values, ...(description ? { description } : {}) }),
  arr: (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) }),
  obj: (properties, description) => ({
    type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
    ...(description ? { description } : {}),
  }),
};
