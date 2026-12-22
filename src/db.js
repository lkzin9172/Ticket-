const { Pool } = require('pg');

function getDatabaseConfig() {
  // Railway normalmente fornece DATABASE_URL por referência entre serviços.
  // O fallback PGHOST/PGPORT/... também permite usar as variáveis nativas do Postgres.
  const connectionString = process.env.DATABASE_URL;
  const hasNativeParts = process.env.PGHOST && process.env.PGUSER && process.env.PGPASSWORD && process.env.PGDATABASE;
  if (!connectionString && !hasNativeParts) {
    throw new Error('Banco não configurado. Na Railway, vincule Postgres → DATABASE_URL ao serviço do bot, ou forneça PGHOST, PGPORT, PGUSER, PGPASSWORD e PGDATABASE.');
  }

  const sslEnabled = process.env.PGSSL
    ? process.env.PGSSL.toLowerCase() === 'true'
    : Boolean(process.env.RAILWAY_ENVIRONMENT || connectionString);

  return {
    ...(connectionString ? { connectionString } : {
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER,
      password: process.env.PGPASSWORD,
      database: process.env.PGDATABASE
    }),
    ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000
  };
}

const pool = new Pool(getDatabaseConfig());
pool.on('error', err => console.error('[PostgreSQL] Erro em conexão ociosa:', err.message));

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
      redeemed_by TEXT,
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
    CREATE INDEX IF NOT EXISTS idx_license_keys_redeemed_by ON license_keys(redeemed_by);
  `);
  // Migração segura de versões anteriores: permite que a mesma conta resgate
  // uma nova Key depois que a licença anterior expirar, sem reutilizar a Key.
  await pool.query('ALTER TABLE license_keys DROP CONSTRAINT IF EXISTS license_keys_redeemed_by_key');
}

async function getConfig(guildId) {
  if (!guildId) return {};
  const { rows } = await pool.query('SELECT config FROM guild_config WHERE guild_id=$1', [guildId]);
  return rows[0]?.config || {};
}

async function setConfig(guildId, patch) {
  if (!guildId) throw new Error('As configurações precisam ser executadas dentro de um servidor.');
  const { rows } = await pool.query(`
    INSERT INTO guild_config(guild_id, config) VALUES($1,$2::jsonb)
    ON CONFLICT(guild_id) DO UPDATE SET config = guild_config.config || EXCLUDED.config, updated_at=NOW()
    RETURNING config
  `, [guildId, JSON.stringify(patch)]);
  return rows[0].config;
}

module.exports = { pool, initDb, getConfig, setConfig };
