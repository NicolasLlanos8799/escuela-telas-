// Aplica db/schema.sql sobre DATABASE_URL (idempotente). Uso: npm run db:schema
require('dotenv').config({ path: ['.env.local', '.env'] });
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL (copiá .env.example a .env.local).');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  const local = /localhost|127\.0\.0\.1|\/var\/|%2F/.test(process.env.DATABASE_URL);
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: local ? false : { rejectUnauthorized: false } });
  await client.connect();
  await client.query(sql);
  await client.end();
  console.log('✔ Esquema aplicado.');
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
