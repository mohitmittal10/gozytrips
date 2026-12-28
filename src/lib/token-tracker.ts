/**
 * @fileOverview Token tracking utility for Gemini API calls.
 * Logs and stores token usage for billing calculations.
 *
 * LOCAL / DEV NOTE: persists to `.token-usage.json` on disk.
 * This will not work reliably on read-only serverless (App Hosting / Vercel).
 * Prefer a DB or observability backend for production metrics.
 * The CLI `scripts/token-usage-inspector.ts` is local-only.
 */

import fs from 'fs/promises';
import path from 'path';

export interface TokenUsageRecord {
  id: string;
  timestamp: string;
  flowName: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number; // Estimated cost in USD
}

export interface TokenStats {
  totalCalls: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  estimatedCost: number;
  byModel: Record<string, any>;
  byFlow: Record<string, any>;
  records: TokenUsageRecord[];
}

/**
 * Gemini token pricing estimates (USD per token).
 * Update periodically against Google AI pricing; override via TOKEN_PRICE_* env if needed.
 */
const TOKEN_PRICING = {
  'gemini-3.5-flash-lite': {
    input: Number(process.env.TOKEN_PRICE_FLASH_LITE_INPUT ?? 0.3 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_FLASH_LITE_OUTPUT ?? 2.5 / 1_000_000),
  },
  'gemini-3.1-flash-lite': {
    input: Number(process.env.TOKEN_PRICE_31_FLASH_LITE_INPUT ?? 0.25 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_31_FLASH_LITE_OUTPUT ?? 1.5 / 1_000_000),
  },
  'gemini-3.6-flash': {
    input: Number(process.env.TOKEN_PRICE_FLASH_INPUT ?? 0.75 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_FLASH_OUTPUT ?? 3.75 / 1_000_000),
  },
  'gemini-3.8-flash': {
    input: Number(process.env.TOKEN_PRICE_FLASH_INPUT ?? 0.75 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_FLASH_OUTPUT ?? 3.75 / 1_000_000),
  },
  'gemini-4-hydrogen': {
    input: Number(process.env.TOKEN_PRICE_HYDROGEN_INPUT ?? 1.5 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_HYDROGEN_OUTPUT ?? 7.5 / 1_000_000),
  },
  'gemini-2.5-flash-lite': {
    input: Number(process.env.TOKEN_PRICE_FLASH_LITE_INPUT ?? 0.1 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_FLASH_LITE_OUTPUT ?? 0.4 / 1_000_000),
  },
  'gemini-1.5-pro': {
    input: Number(process.env.TOKEN_PRICE_PRO_INPUT ?? 1.25 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_PRO_OUTPUT ?? 5 / 1_000_000),
  },
  'gemini-1.5-flash': {
    input: Number(process.env.TOKEN_PRICE_FLASH_INPUT ?? 0.075 / 1_000_000),
    output: Number(process.env.TOKEN_PRICE_FLASH_OUTPUT ?? 0.3 / 1_000_000),
  },
};

const TOKEN_LOG_FILE = path.join(process.cwd(), '.token-usage.json');

async function ensureLogFile() {
  try {
    await fs.access(TOKEN_LOG_FILE);
  } catch {
    try {
      await fs.writeFile(TOKEN_LOG_FILE, JSON.stringify([], null, 2));
    } catch {
      // Non-fatal on read-only serverless runtimes
    }
  }
}

async function readTokenLogs(): Promise<TokenUsageRecord[]> {
  try {
    await ensureLogFile();
    const data = await fs.readFile(TOKEN_LOG_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    // Non-fatal fallback for read-only environments or fresh instances
    return [];
  }
}

async function writeTokenLogs(records: TokenUsageRecord[]) {
  try {
    await fs.writeFile(TOKEN_LOG_FILE, JSON.stringify(records, null, 2));
  } catch (error) {
    // Non-fatal on serverless / read-only filesystem
    console.warn('Token usage logging skipped (filesystem may be read-only):', error instanceof Error ? error.message : error);
  }
}

async function getSupabaseAdminSafe(): Promise<any | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    return createAdminClient() as any;
  } catch {
    return null;
  }
}

async function insertDbTokenUsage(record: TokenUsageRecord): Promise<boolean> {
  const admin = await getSupabaseAdminSafe();
  if (!admin) return false;
  try {
    const { error } = await admin.from('token_usage_logs').insert({
      id: record.id,
      timestamp: record.timestamp,
      flow_name: record.flowName,
      model: record.model,
      input_tokens: record.inputTokens,
      output_tokens: record.outputTokens,
      total_tokens: record.totalTokens,
      cost: record.cost,
    });
    return !error;
  } catch {
    return false;
  }
}

async function readDbTokenUsage(
  flowName?: string,
  model?: string,
  daysBack: number = 30
): Promise<TokenUsageRecord[] | null> {
  const admin = await getSupabaseAdminSafe();
  if (!admin) return null;
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Math.max(1, daysBack));
    let query = admin
      .from('token_usage_logs')
      .select('id, timestamp, flow_name, model, input_tokens, output_tokens, total_tokens, cost')
      .gte('timestamp', cutoff.toISOString())
      .order('timestamp', { ascending: true })
      .limit(5000);
    if (flowName) query = query.eq('flow_name', flowName);
    if (model) query = query.eq('model', model);

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return null;

    return data.map((row: any) => ({
      id: String(row.id),
      timestamp: String(row.timestamp),
      flowName: String(row.flow_name),
      model: String(row.model),
      inputTokens: Number(row.input_tokens || 0),
      outputTokens: Number(row.output_tokens || 0),
      totalTokens: Number(row.total_tokens || 0),
      cost: Number(row.cost || 0),
    }));
  } catch {
    return null;
  }
}

export async function logTokenUsage(
  flowName: string,
  model: string,
  inputTokens: number,
  outputTokens: number
): Promise<TokenUsageRecord> {
  const totalTokens = inputTokens + outputTokens;
  const pricing = TOKEN_PRICING[model as keyof typeof TOKEN_PRICING] || TOKEN_PRICING['gemini-3.5-flash-lite'];
  const cost = inputTokens * pricing.input + outputTokens * pricing.output;

  const record: TokenUsageRecord = {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    timestamp: new Date().toISOString(),
    flowName,
    model,
    inputTokens,
    outputTokens,
    totalTokens,
    cost,
  };

  // Prefer persistent DB telemetry for serverless compatibility; fall back to local JSON in dev
  const persistedToDb = await insertDbTokenUsage(record);
  if (!persistedToDb || process.env.NODE_ENV !== 'production') {
    try {
      const logs = await readTokenLogs();
      logs.push(record);
      if (logs.length > 5000) {
        logs.splice(0, logs.length - 5000);
      }
      await writeTokenLogs(logs);
    } catch (error) {
      console.warn('Token usage logging skipped (file system may be read-only):', error instanceof Error ? error.message : error);
    }
  }

  return record;
}

export async function getTokenStats(
  flowName?: string,
  model?: string,
  daysBack: number = 30
): Promise<TokenStats> {
  const dbLogs = await readDbTokenUsage(flowName, model, daysBack);
  const logs = dbLogs ?? (await readTokenLogs());
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - Math.max(1, daysBack));

  let filteredLogs = logs.filter(log => new Date(log.timestamp) >= cutoffDate);

  if (flowName) {
    filteredLogs = filteredLogs.filter(log => log.flowName === flowName);
  }

  if (model) {
    filteredLogs = filteredLogs.filter(log => log.model === model);
  }

  const stats: TokenStats = {
    totalCalls: filteredLogs.length,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    estimatedCost: 0,
    byModel: {},
    byFlow: {},
    records: filteredLogs.slice(-100), // Last 100 records
  };

  filteredLogs.forEach(log => {
    stats.totalInputTokens += log.inputTokens;
    stats.totalOutputTokens += log.outputTokens;
    stats.totalTokens += log.totalTokens;
    stats.estimatedCost += log.cost;

    // Group by model
    if (!stats.byModel[log.model]) {
      stats.byModel[log.model] = {
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cost: 0,
      };
    }
    stats.byModel[log.model].calls++;
    stats.byModel[log.model].inputTokens += log.inputTokens;
    stats.byModel[log.model].outputTokens += log.outputTokens;
    stats.byModel[log.model].totalTokens += log.totalTokens;
    stats.byModel[log.model].cost += log.cost;

    // Group by flow
    if (!stats.byFlow[log.flowName]) {
      stats.byFlow[log.flowName] = {
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cost: 0,
      };
    }
    stats.byFlow[log.flowName].calls++;
    stats.byFlow[log.flowName].inputTokens += log.inputTokens;
    stats.byFlow[log.flowName].outputTokens += log.outputTokens;
    stats.byFlow[log.flowName].totalTokens += log.totalTokens;
    stats.byFlow[log.flowName].cost += log.cost;
  });

  return stats;
}

export async function clearTokenLogs() {
  const admin = await getSupabaseAdminSafe();
  if (admin) {
    try {
      await admin.from('token_usage_logs').delete().neq('id', '');
    } catch {
      // Ignore if table not created yet
    }
  }
  await writeTokenLogs([]);
}

