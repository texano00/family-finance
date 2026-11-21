-- Localization preference. Nullable so existing rows keep resolving by cookie or Accept-Language.
ALTER TABLE users ADD COLUMN language TEXT CHECK (language IN ('it', 'en'));
