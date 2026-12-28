-- P2 Serverless AI Token Usage Telemetry Table
CREATE TABLE IF NOT EXISTS public.token_usage_logs (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  flow_name TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  cost DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_token_usage_logs_timestamp
  ON public.token_usage_logs (timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_token_usage_logs_flow_model
  ON public.token_usage_logs (flow_name, model, timestamp DESC);

ALTER TABLE public.token_usage_logs ENABLE ROW LEVEL SECURITY;
