import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  steamId: text("steam_id").primaryKey(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  isPrimary: integer("is_primary").notNull().default(0),
  familyGroupId: text("family_group_id"),
  linkedUserId: text("linked_user_id"),
  isVerified: integer("is_verified").notNull().default(0),
  visibilityState: integer("visibility_state"),
  lastSyncedAt: integer("last_synced_at"),
});

export const games = sqliteTable("games", {
  appid: integer("appid").primaryKey(),
  name: text("name").notNull(),
  headerImage: text("header_image"),
  source: text("source").notNull().default("own"), // own | family | squad
  ownerSteamidsJson: text("owner_steamids_json").notNull().default("[]"),
  copyCount: integer("copy_count").notNull().default(1),
  playable: integer("playable").notNull().default(1),
  excludeReason: text("exclude_reason"),
  remotePlayTogether: integer("remote_play_together").notNull().default(0),
  onlineCoop: integer("online_coop").notNull().default(0),
  localCoop: integer("local_coop").notNull().default(0),
  playtimeMinutes: integer("playtime_minutes").notNull().default(0),
  lastPlayedAt: integer("last_played_at"),
  acquiredAt: integer("acquired_at"),
  releaseDate: text("release_date"),
  positiveReviews: integer("positive_reviews"),
  negativeReviews: integer("negative_reviews"),
  reviewPct: real("review_pct"),
  medianPlaytimeMinutes: integer("median_playtime_minutes"),
  platformsJson: text("platforms_json").notNull().default('{"windows":true,"mac":false,"linux":false}'),
  categoriesJson: text("categories_json").notNull().default("[]"),
  genresJson: text("genres_json").notNull().default("[]"),
  isFree: integer("is_free").notNull().default(0),
  enrichedAt: integer("enriched_at"),
});

export const tags = sqliteTable("tags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
});

export const gameTags = sqliteTable(
  "game_tags",
  {
    appid: integer("appid").notNull(),
    tagId: integer("tag_id").notNull(),
    votes: integer("votes").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.appid, table.tagId] })]
);

export const userGameMeta = sqliteTable("user_game_meta", {
  appid: integer("appid").primaryKey(),
  status: text("status").notNull().default("none"), // none | want | active | installed | done | skip
  sessionLength: text("session_length"), // quick | medium | deep | null
  notes: text("notes").notNull().default(""),
  updatedAt: integer("updated_at").notNull(),
});

export const discoverCache = sqliteTable("discover_cache", {
  appid: integer("appid").primaryKey(),
  name: text("name").notNull(),
  headerImage: text("header_image"),
  remotePlayTogether: integer("remote_play_together").notNull().default(0),
  onlineCoop: integer("online_coop").notNull().default(0),
  reviewPct: real("review_pct"),
  priceThb: integer("price_thb"), // minor units (satang), e.g., 29900 = ฿299.00
  discountPct: integer("discount_pct").notNull().default(0),
  tagsJson: text("tags_json").notNull().default("[]"),
  fetchedAt: integer("fetched_at").notNull(),
});

export const squadWishlist = sqliteTable("squad_wishlist", {
  appid: integer("appid").primaryKey(),
  reason: text("reason").notNull().default("new_game"), // new_game | need_extra_copy
  note: text("note"),
  addedAt: integer("added_at").notNull(),
});

export const nightHistory = sqliteTable("night_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  appid: integer("appid").notNull(),
  playedAt: integer("played_at").notNull(),
  playersJson: text("players_json").notNull().default("[]"),
  note: text("note"),
});

export const voteSessions = sqliteTable("vote_sessions", {
  code: text("code").primaryKey(),
  title: text("title").notNull(),
  appidsJson: text("appids_json").notNull().default("[]"),
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export const voteBallots = sqliteTable(
  "vote_ballots",
  {
    code: text("code").notNull(),
    voterName: text("voter_name").notNull(),
    appid: integer("appid").notNull(),
    vote: integer("vote").notNull(), // 1 up, 0 meh, -1 veto
  },
  (table) => [primaryKey({ columns: [table.code, table.voterName, table.appid] })]
);

export const enrichQueue = sqliteTable("enrich_queue", {
  appid: integer("appid").primaryKey(),
  status: text("status").notNull().default("pending"), // pending | done | failed
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  nextRetryAt: integer("next_retry_at"),
});

export const hostedServers = sqliteTable("hosted_servers", {
  id: text("id").primaryKey(), // e.g., mc-survival-1
  catalogId: text("catalog_id").notNull(), // e.g., minecraft, valheim, terraria
  appid: integer("appid"), // nullable for non-Steam games like Minecraft
  name: text("name").notNull(),
  containerName: text("container_name").notNull(),
  image: text("image").notNull(),
  flavor: text("flavor").notNull().default("default"),
  version: text("version").notNull().default("latest"),
  ramLimitMb: integer("ram_limit_mb").notNull().default(4096),
  cpuLimit: real("cpu_limit").notNull().default(2),
  hostPort: integer("host_port").notNull(),
  companionPort: integer("companion_port"),
  extraPortsJson: text("extra_ports_json").notNull().default("[]"),
  protocol: text("protocol").notNull().default("tcp"), // tcp | udp | both
  idleTimeoutMinutes: integer("idle_timeout_minutes").notNull().default(15),
  pinAwake: integer("pin_awake").notNull().default(0),
  status: text("status").notNull().default("stopped"), // online | booting | sleeping | stopped
  playerCount: integer("player_count").notNull().default(0),
  maxPlayers: integer("max_players").notNull().default(8),
  modsJson: text("mods_json").notNull().default("[]"),
  configJson: text("config_json").notNull().default("{}"),
  lanIp: text("lan_ip").notNull().default("192.168.1.50"),
  tailscaleIp: text("tailscale_ip").notNull().default("100.64.0.10"), // deprecated column kept non-destructive
  publicAddr: text("public_addr").notNull().default(""),
  companionUrl: text("companion_url").notNull().default(""),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const serverActivity = sqliteTable("server_activity", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  serverId: text("server_id").notNull(),
  action: text("action").notNull(), // provision | start | stop | restart | auto_sleep | pin | unpin | delete | backup | restore | command
  actor: text("actor").notNull().default("web-ui"),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const customTemplates = sqliteTable("custom_templates", {
  id: text("id").primaryKey(),
  appid: integer("appid"),
  name: text("name").notNull(),
  shortDesc: text("short_desc").notNull().default(""),
  image: text("image").notNull(),
  defaultPort: integer("default_port").notNull(),
  protocol: text("protocol").notNull().default("udp"), // tcp | udp | both
  recommendedRamMb: integer("recommended_ram_mb").notNull().default(4096),
  defaultCpu: real("default_cpu").notNull().default(2),
  defaultMaxPlayers: integer("default_max_players").notNull().default(8),
  versionPresetsJson: text("version_presets_json").notNull().default('["latest"]'),
  supportsMods: integer("supports_mods").notNull().default(0),
  modHint: text("mod_hint").notNull().default("Configure mods in Custom Env"),
  createdAt: integer("created_at").notNull(),
});

export const freeGames = sqliteTable("free_games", {
  id: text("id").primaryKey(), // e.g. "epic:<id>" | "shark:<dealID>"
  title: text("title").notNull(),
  store: text("store").notNull(), // epic | steam | gog | other
  url: text("url").notNull(),
  imageUrl: text("image_url"),
  isCoop: integer("is_coop").notNull().default(0),
  originalPriceText: text("original_price_text"),
  startsAt: integer("starts_at"),
  expiresAt: integer("expires_at"),
  fetchedAt: integer("fetched_at").notNull(),
});

export const freeGameClaims = sqliteTable(
  "free_game_claims",
  {
    freeGameId: text("free_game_id").notNull(),
    claimerName: text("claimer_name").notNull(),
    claimedAt: integer("claimed_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.freeGameId, table.claimerName] })]
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const modPresets = sqliteTable("mod_presets", {
  id: text("id").primaryKey(),
  catalogId: text("catalog_id").notNull(),
  name: text("name").notNull(),
  modsJson: text("mods_json").notNull().default("[]"),
  joinPackUrl: text("join_pack_url").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("member"), // host | member (synced with family head status for compatibility)
  familyGroupId: text("family_group_id"),
  steamId: text("steam_id").unique(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const families = sqliteTable("families", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  ownerUserId: text("owner_user_id").notNull(),
  steamFamilyGroupId: text("steam_family_group_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const familyMembers = sqliteTable(
  "family_members",
  {
    familyId: text("family_id")
      .notNull()
      .references(() => families.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"), // head | member
    joinedAt: integer("joined_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.familyId, table.userId] })]
);
