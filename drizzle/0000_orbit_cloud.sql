CREATE TABLE IF NOT EXISTS orbit_workspaces (
  owner TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  workspace TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS orbit_assets (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created INTEGER NOT NULL,
  share_hash TEXT UNIQUE,
  share_until INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orbit_assets_owner ON orbit_assets(owner, created DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS orbit_hosted_usage (
  day TEXT NOT NULL,
  owner TEXT NOT NULL,
  units INTEGER NOT NULL,
  PRIMARY KEY (day, owner)
);
