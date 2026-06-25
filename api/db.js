// Shared PostgreSQL connection pool for Neon
const { Pool } = require('pg');

let pool;

function getPool() {
    if (!pool) {
        pool = new Pool({
            connectionString: process.env.DATABASE_URL,
            ssl: { rejectUnauthorized: false },
            max: 5,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
        });
    }
    return pool;
}

/**
 * Initialize the database: create table if not exists.
 */
async function initDb() {
    const client = await getPool().connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS cv_analyses (
                id          SERIAL PRIMARY KEY,
                filename    TEXT NOT NULL,
                candidate_name TEXT NOT NULL,
                ats_score   INTEGER NOT NULL,
                mode        TEXT NOT NULL,
                fit_status  TEXT,
                experience_years TEXT,
                result_json TEXT NOT NULL,
                created_at  TIMESTAMPTZ DEFAULT NOW()
            )
        `);
    } finally {
        client.release();
    }
}

module.exports = { getPool, initDb };
