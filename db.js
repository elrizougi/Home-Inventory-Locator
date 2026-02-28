const { Pool } = require('pg');
const dayjs = require('dayjs');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS locations (
      id SERIAL PRIMARY KEY,
      area VARCHAR(100) NOT NULL,
      shelf VARCHAR(50) NOT NULL,
      bin VARCHAR(50) NOT NULL,
      label VARCHAR(200) NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS items (
      id SERIAL PRIMARY KEY,
      code VARCHAR(100) UNIQUE NOT NULL,
      name_ar VARCHAR(255) NOT NULL,
      category VARCHAR(100),
      notes TEXT,
      images JSONB DEFAULT '[]'::jsonb,
      location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
      status VARCHAR(50) DEFAULT 'UNCONFIRMED',
      last_verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`ALTER TABLE items DROP COLUMN IF EXISTS name_en`);
  await pool.query(`ALTER TABLE items DROP COLUMN IF EXISTS barcode`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS moves (
      id SERIAL PRIMARY KEY,
      item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
      from_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
      to_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
      status_after VARCHAR(50),
      actor VARCHAR(100),
      timestamp TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS reports (
      id SERIAL PRIMARY KEY,
      item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
      proposed_location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
      actor VARCHAR(100),
      timestamp TIMESTAMPTZ DEFAULT NOW(),
      status VARCHAR(50) DEFAULT 'PENDING'
    )
  `);
}

async function seedData() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM locations');
  if (rows[0].cnt === 0) {
    const areas = ['HOME-STORE', 'HOME-OFFICE', 'HOME-LIVING', 'HOME-BED', 'HOME-CAR'];
    const values = [];
    const params = [];
    let idx = 1;
    for (const area of areas) {
      for (let s = 1; s <= 2; s++) {
        for (let b = 1; b <= 3; b++) {
          const shelf = `S${s}`;
          const bin = `B${String(b).padStart(2, '0')}`;
          const label = `${area}-${shelf}-${bin}`;
          values.push(`($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3})`);
          params.push(area, shelf, bin, label);
          idx += 4;
        }
      }
    }
    await pool.query(
      `INSERT INTO locations (area, shelf, bin, label) VALUES ${values.join(', ')}`,
      params
    );
  }

  const { rows: itemRows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM items');
  if (itemRows[0].cnt === 0) {
    const { rows: locRows } = await pool.query("SELECT id FROM locations WHERE label = 'HOME-STORE-S1-B01' LIMIT 1");
    const locId = locRows.length > 0 ? locRows[0].id : null;
    const now = dayjs().toISOString();
    await pool.query(
      `INSERT INTO items (code, name_ar, category, notes, images, location_id, status, last_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8),
              ($9,$10,$11,$12,$13,$14,$15,$16),
              ($17,$18,$19,$20,$21,$22,$23,$24)`,
      [
        'ITM-000001', 'مفك براغي', 'Tools', '', '[]', locId, 'CONFIRMED', now,
        'ITM-000002', 'شاحن هاتف', 'Electronics', '', '[]', locId, 'UNCONFIRMED', null,
        'ITM-000003', 'كتاب رواية', 'Books', 'طبعة قديمة', '[]', null, 'MISSING', null,
      ]
    );
  }
}

async function initDb() {
  await initSchema();
  await seedData();
}

module.exports = { pool, initDb };
