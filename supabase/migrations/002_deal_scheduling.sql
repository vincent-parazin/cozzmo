-- ============================================================
-- 002: Add recurring schedule to deals
-- ============================================================
-- valid_days: array of JS day-of-week integers (0=Sun, 1=Mon, ..., 6=Sat)
-- valid_start_time / valid_end_time: local time window (America/Chicago)

ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS valid_days        smallint[] NOT NULL DEFAULT '{1,2,3,4,5}',
  ADD COLUMN IF NOT EXISTS valid_start_time  time       NOT NULL DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS valid_end_time    time       NOT NULL DEFAULT '21:00';
