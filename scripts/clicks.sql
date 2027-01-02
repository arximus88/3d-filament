-- Shop clicks per day (D1 database "filaments-clicks"). Apply by hand:
--   bunx cf d1 query <database id> --sql="$(cat scripts/clicks.sql)"
CREATE TABLE IF NOT EXISTS clicks (
  day   TEXT NOT NULL,
  store TEXT NOT NULL,
  url   TEXT NOT NULL,
  page  TEXT NOT NULL,
  n     INTEGER NOT NULL,
  PRIMARY KEY (day, store, url, page)
) WITHOUT ROWID;
