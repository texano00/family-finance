ALTER TABLE mortgages
  ADD COLUMN interest_share_bp INTEGER NOT NULL DEFAULT 10000
  CHECK (interest_share_bp >= 0 AND interest_share_bp <= 10000);

UPDATE mortgages
SET interest_share_bp = CASE contribution_basis
  WHEN 'principal_only' THEN 0
  ELSE 10000
END;
