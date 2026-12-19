ALTER TABLE income_sources
  ADD COLUMN kind TEXT NOT NULL DEFAULT 'recurring'
  CHECK (kind IN ('recurring', 'one_time'));
