import { Database } from "bun:sqlite";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { APP_CONFIG } from "@/lib/config";
import * as schema from "./schema";

const INIT_SQL = `
CREATE TABLE IF NOT EXISTS accounts (
  steam_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0,
  family_group_id TEXT,
  linked_user_id TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  visibility_state INTEGER,
  last_synced_at INTEGER
);

CREATE TABLE IF NOT EXISTS games (
  appid INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  header_image TEXT,
  source TEXT NOT NULL DEFAULT 'own',
  owner_steamids_json TEXT NOT NULL DEFAULT '[]',
  copy_count INTEGER NOT NULL DEFAULT 1,
  playable INTEGER NOT NULL DEFAULT 1,
  exclude_reason TEXT,
  remote_play_together INTEGER NOT NULL DEFAULT 0,
  online_coop INTEGER NOT NULL DEFAULT 0,
  local_coop INTEGER NOT NULL DEFAULT 0,
  playtime_minutes INTEGER NOT NULL DEFAULT 0,
  last_played_at INTEGER,
  acquired_at INTEGER,
  release_date TEXT,
  positive_reviews INTEGER,
  negative_reviews INTEGER,
  review_pct REAL,
  median_playtime_minutes INTEGER,
  platforms_json TEXT NOT NULL DEFAULT '{"windows":true,"mac":false,"linux":false}',
  categories_json TEXT NOT NULL DEFAULT '[]',
  genres_json TEXT NOT NULL DEFAULT '[]',
  is_free INTEGER NOT NULL DEFAULT 0,
  enriched_at INTEGER
);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS game_tags (
  appid INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  votes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (appid, tag_id)
);

CREATE TABLE IF NOT EXISTS user_game_meta (
  appid INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'none',
  session_length TEXT,
  notes TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discover_cache (
  appid INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  header_image TEXT,
  remote_play_together INTEGER NOT NULL DEFAULT 0,
  online_coop INTEGER NOT NULL DEFAULT 0,
  review_pct REAL,
  price_thb INTEGER,
  discount_pct INTEGER NOT NULL DEFAULT 0,
  tags_json TEXT NOT NULL DEFAULT '[]',
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS squad_wishlist (
  appid INTEGER PRIMARY KEY,
  reason TEXT NOT NULL DEFAULT 'new_game',
  note TEXT,
  added_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS night_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appid INTEGER NOT NULL,
  played_at INTEGER NOT NULL,
  players_json TEXT NOT NULL DEFAULT '[]',
  note TEXT
);

CREATE TABLE IF NOT EXISTS vote_sessions (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  appids_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vote_ballots (
  code TEXT NOT NULL,
  voter_name TEXT NOT NULL,
  appid INTEGER NOT NULL,
  vote INTEGER NOT NULL,
  PRIMARY KEY (code, voter_name, appid)
);

CREATE TABLE IF NOT EXISTS enrich_queue (
  appid INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_retry_at INTEGER
);

CREATE TABLE IF NOT EXISTS hosted_servers (
  id TEXT PRIMARY KEY,
  catalog_id TEXT NOT NULL,
  appid INTEGER,
  name TEXT NOT NULL,
  container_name TEXT NOT NULL,
  image TEXT NOT NULL,
  flavor TEXT NOT NULL DEFAULT 'default',
  version TEXT NOT NULL DEFAULT 'latest',
  ram_limit_mb INTEGER NOT NULL DEFAULT 4096,
  cpu_limit REAL NOT NULL DEFAULT 2,
  host_port INTEGER NOT NULL,
  companion_port INTEGER,
  extra_ports_json TEXT NOT NULL DEFAULT '[]',
  protocol TEXT NOT NULL DEFAULT 'tcp',
  idle_timeout_minutes INTEGER NOT NULL DEFAULT 15,
  pin_awake INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'stopped',
  player_count INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 8,
  mods_json TEXT NOT NULL DEFAULT '[]',
  config_json TEXT NOT NULL DEFAULT '{}',
  lan_ip TEXT NOT NULL DEFAULT '192.168.1.50',
  tailscale_ip TEXT NOT NULL DEFAULT '100.64.0.10',
  public_addr TEXT NOT NULL DEFAULT '',
  companion_url TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS server_activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'web-ui',
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_templates (
  id TEXT PRIMARY KEY,
  appid INTEGER,
  name TEXT NOT NULL,
  short_desc TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL,
  default_port INTEGER NOT NULL,
  protocol TEXT NOT NULL DEFAULT 'udp',
  recommended_ram_mb INTEGER NOT NULL DEFAULT 4096,
  default_cpu REAL NOT NULL DEFAULT 2,
  default_max_players INTEGER NOT NULL DEFAULT 8,
  version_presets_json TEXT NOT NULL DEFAULT '["latest"]',
  supports_mods INTEGER NOT NULL DEFAULT 0,
  mod_hint TEXT NOT NULL DEFAULT 'Configure mods in Custom Env',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS free_games (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  store TEXT NOT NULL,
  url TEXT NOT NULL,
  image_url TEXT,
  is_coop INTEGER NOT NULL DEFAULT 0,
  original_price_text TEXT,
  starts_at INTEGER,
  expires_at INTEGER,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS free_game_claims (
  free_game_id TEXT NOT NULL,
  claimer_name TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (free_game_id, claimer_name)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mod_presets (
  id TEXT PRIMARY KEY,
  catalog_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mods_json TEXT NOT NULL DEFAULT '[]',
  join_pack_url TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_free_games_expires_at ON free_games(expires_at);
CREATE INDEX IF NOT EXISTS idx_mod_presets_catalog_id ON mod_presets(catalog_id);

CREATE INDEX IF NOT EXISTS idx_game_tags_tag_id ON game_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_game_tags_appid ON game_tags(appid);
CREATE INDEX IF NOT EXISTS idx_games_remote_play ON games(remote_play_together);
CREATE INDEX IF NOT EXISTS idx_games_playable ON games(playable);
CREATE INDEX IF NOT EXISTS idx_enrich_queue_status ON enrich_queue(status);
CREATE INDEX IF NOT EXISTS idx_hosted_servers_appid ON hosted_servers(appid);
CREATE INDEX IF NOT EXISTS idx_hosted_servers_catalog_id ON hosted_servers(catalog_id);
CREATE INDEX IF NOT EXISTS idx_hosted_servers_status ON hosted_servers(status);
CREATE INDEX IF NOT EXISTS idx_server_activity_server_id ON server_activity(server_id);
CREATE INDEX IF NOT EXISTS idx_night_history_played_at ON night_history(played_at DESC);
CREATE INDEX IF NOT EXISTS idx_vote_ballots_code ON vote_ballots(code);
`;

interface MigrationStep {
  version: string;
  apply: (sqlite: Database) => void;
}

const MIGRATIONS: MigrationStep[] = [
  {
    version: "001_initial_schema",
    apply: (sqlite) => {
      sqlite.exec(INIT_SQL);
    },
  },
  {
    version: "002_hosted_server_ports",
    apply: (sqlite) => {
      const serverCols = sqlite
        .query("PRAGMA table_info(hosted_servers)")
        .all() as Array<{ name: string }>;
      const colNames = new Set(serverCols.map((c) => c.name));
      if (!colNames.has("companion_port")) {
        sqlite.exec("ALTER TABLE hosted_servers ADD COLUMN companion_port INTEGER;");
      }
      if (!colNames.has("extra_ports_json")) {
        sqlite.exec(
          "ALTER TABLE hosted_servers ADD COLUMN extra_ports_json TEXT NOT NULL DEFAULT '[]';"
        );
      }
    },
  },
  {
    version: "003_v09_settings_and_presets",
    apply: (sqlite) => {
      sqlite.exec(`
        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS mod_presets (
          id TEXT PRIMARY KEY,
          catalog_id TEXT NOT NULL,
          name TEXT NOT NULL,
          mods_json TEXT NOT NULL DEFAULT '[]',
          join_pack_url TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_mod_presets_catalog_id ON mod_presets(catalog_id);
      `);
    },
  },
  {
    version: "004_v10_auth_and_family_users",
    apply: (sqlite) => {
      sqlite.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member',
          family_group_id TEXT,
          steam_id TEXT UNIQUE REFERENCES accounts(steam_id) ON DELETE SET NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_users_family_group ON users(family_group_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
      `);
    },
  },
  {
    version: "005_v20_families_and_steam_link",
    apply: (sqlite) => {
      sqlite.exec(`
        CREATE TABLE IF NOT EXISTS families (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          invite_code TEXT NOT NULL UNIQUE,
          owner_user_id TEXT NOT NULL,
          steam_family_group_id TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS family_members (
          family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL DEFAULT 'member',
          joined_at INTEGER NOT NULL,
          PRIMARY KEY (family_id, user_id)
        );
      `);

      const accountCols = sqlite
        .query("PRAGMA table_info(accounts)")
        .all() as Array<{ name: string }>;
      const colNames = new Set(accountCols.map((c) => c.name));
      if (!colNames.has("linked_user_id")) {
        sqlite.exec("ALTER TABLE accounts ADD COLUMN linked_user_id TEXT;");
      }
      if (!colNames.has("is_verified")) {
        sqlite.exec(
          "ALTER TABLE accounts ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 0;"
        );
      }
      if (!colNames.has("visibility_state")) {
        sqlite.exec("ALTER TABLE accounts ADD COLUMN visibility_state INTEGER;");
      }

      sqlite.exec(`
        CREATE INDEX IF NOT EXISTS idx_games_review_pct ON games(review_pct);
        CREATE INDEX IF NOT EXISTS idx_games_playtime ON games(playtime_minutes DESC);
        CREATE INDEX IF NOT EXISTS idx_games_copy_count ON games(copy_count DESC);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_family_members_user_id ON family_members(user_id);
        CREATE INDEX IF NOT EXISTS idx_accounts_linked_user_id ON accounts(linked_user_id);
      `);

      // Option A data cleanup: reset auth & account rows while preserving hosted_servers, games, tags, and game_tags
      sqlite.exec(`
        DELETE FROM sessions;
        DELETE FROM family_members;
        DELETE FROM families;
        DELETE FROM users;
        DELETE FROM accounts;
      `);
    },
  },
  {
    version: "006_perf_indexes",
    apply: (sqlite) => {
      sqlite.exec(`
        CREATE INDEX IF NOT EXISTS idx_games_last_played ON games(last_played_at DESC);
        CREATE INDEX IF NOT EXISTS idx_games_acquired_at ON games(acquired_at DESC);
        CREATE INDEX IF NOT EXISTS idx_night_history_appid_played ON night_history(appid, played_at DESC);
        CREATE INDEX IF NOT EXISTS idx_family_members_user_id ON family_members(user_id);
      `);
    },
  },
];

function runMigrations(sqlite: Database, dbPath: string): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);
  const appliedRows = sqlite
    .query("SELECT version FROM schema_migrations")
    .all() as Array<{ version: string }>;
  const applied = new Set(appliedRows.map((r) => r.version));
  const pending = MIGRATIONS.filter((m) => !applied.has(m.version));
  if (pending.length === 0) return;

  // Automatic pre-migration snapshot if DB already contains tables/data
  if (applied.size > 0) {
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const snapPath = `${dbPath}.pre-migrate-${stamp}.bak`.replaceAll("'", "''");
      sqlite.exec(`VACUUM INTO '${snapPath}'`);
    } catch {
      // ignore snapshot failure on read-only/ephemeral paths
    }
  }

  for (const m of pending) {
    m.apply(sqlite);
    sqlite
      .query("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)")
      .run(m.version, Date.now());
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __squadDeckSqlite: Database | undefined;
  // eslint-disable-next-line no-var
  var __squadDeckDrizzle: BunSQLiteDatabase<typeof schema> | undefined;
}

function getDbInstance(): BunSQLiteDatabase<typeof schema> {
  if (!globalThis.__squadDeckDrizzle) {
    const dbPath = resolve(
      process.cwd(),
      process.env.DATABASE_PATH || APP_CONFIG.DB_PATH
    );
    mkdirSync(dirname(dbPath), { recursive: true });
    const sqlite = new Database(dbPath, { create: true });
    sqlite.exec("PRAGMA busy_timeout = 10000;");
    sqlite.exec("PRAGMA journal_mode = WAL;");
    sqlite.exec("PRAGMA synchronous = NORMAL;");
    sqlite.exec("PRAGMA cache_size = -16000;");
    sqlite.exec("PRAGMA temp_store = MEMORY;");
    sqlite.exec("PRAGMA mmap_size = 67108864;");
    sqlite.exec("PRAGMA wal_autocheckpoint = 1000;");
    sqlite.exec("PRAGMA journal_size_limit = 67108864;");
    sqlite.exec("PRAGMA foreign_keys = ON;");
    runMigrations(sqlite, dbPath);
    globalThis.__squadDeckSqlite = sqlite;
    globalThis.__squadDeckDrizzle = drizzle(sqlite, { schema });
  }
  return globalThis.__squadDeckDrizzle;
}

export function getSqlite(): Database {
  getDbInstance();
  return globalThis.__squadDeckSqlite!;
}

/**
 * Lazy proxy so Next.js parallel build workers never open/lock SQLite during static collection.
 */
export const db = new Proxy({} as BunSQLiteDatabase<typeof schema>, {
  get(_target, prop, receiver) {
    const instance = getDbInstance();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export { schema };
