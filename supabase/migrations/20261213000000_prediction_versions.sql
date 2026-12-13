-- Append-only prediction and SOP version snapshots for auditability.
create table if not exists public.prediction_versions (
  id bigint generated always as identity primary key,
  version_id text unique not null,
  created_at timestamptz not null default now(),
  trigger text not null check (trigger in ('upload', 'reset', 'retrain', 'sop_change')),
  workspace text,
  project_name text,
  schedule_hash text not null,
  model_version text,
  model_trained_at text,
  sop_version_hash text not null,
  task_count integer not null,
  high_risk_count integer not null,
  overall_delay_probability double precision,
  p50_slippage_days double precision,
  p80_slippage_days double precision
);

create index if not exists idx_prediction_versions_workspace_id
  on public.prediction_versions (workspace, id desc);

alter table public.prediction_versions enable row level security;

revoke all on public.prediction_versions from anon, authenticated, service_role;
grant select, insert on public.prediction_versions to service_role;
grant usage, select on sequence public.prediction_versions_id_seq to service_role;
