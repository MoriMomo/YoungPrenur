-- Per-task predictions for each version: [{code, task, delay_risk, expected_slip_days}].
-- Null for versions recorded before this column existed.
alter table public.prediction_versions add column if not exists tasks jsonb;
