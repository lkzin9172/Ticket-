const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS guild_config (
      guild_id TEXT PRIMARY KEY,
      config JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS license_keys (
      id BIGSERIAL PRIMARY KEY,
      key_value TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','redeemed','revoked')),
      created_by TEXT NOT NULL,
      redeemed_by TEXT UNIQUE,
      redeemed_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ticket_records (
      channel_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      ticket_type TEXT NOT NULL,
      claimed_by TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      closed_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_ticket_records_guild_status ON ticket_records(guild_id,status);
  `);
}

async function getConfig(guildId) {
  const { rows } = await pool.query('SELECT config FROM guild_config WHERE guild_id=$1', [guildId]);
  return rows[0]?.config || {};
}

async function setConfig(guildId, patch) {
  const { rows } = await pool.query(`
    INSERT INTO guild_config(guild_id, config) VALUES($1,$2::jsonb)
    ON CONFLICT(guild_id) DO UPDATE SET config = guild_config.config || EXCLUDED.config, updated_at=NOW()
    RETURNING config
  `, [guildId, JSON.stringify(patch)]);
  return rows[0].config;
}

module.exports = { pool, initDb, getConfig, setConfig };
