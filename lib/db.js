// ============================================
// lib/db.js
// Cliente Postgres (Neon) que expone una API compatible
// con el query-builder de Supabase (`.from().select().eq()...`)
// usado en el resto de la app, para no tener que reescribir
// cada endpoint. Traduce esas llamadas a SQL real vía `pg`.
// ============================================

import { Pool, types } from 'pg';

// `pg` parsea las columnas DATE como objetos Date de JS por defecto.
// Toda la app (heredada del cliente de Supabase) espera strings 'YYYY-MM-DD'
// y hace comparaciones estrictas (`a.date === todayStr`, etc.), que fallan
// silenciosamente contra un objeto Date. Forzamos que DATE se devuelva como
// string tal cual la manda Postgres, sin parsear.
const PG_TYPE_DATE = 1082;
types.setTypeParser(PG_TYPE_DATE, (val) => val);

let _pool = null;

function getPool() {
  if (!_pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL env var is missing');
    _pool = new Pool({
      connectionString,
      // Neon exige SSL; una base local (desarrollo / tests) no lo ofrece.
      ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString) ? false : { rejectUnauthorized: false },
    });
  }
  return _pool;
}

// Escape hatch para SQL crudo cuando el query-builder no alcanza
// (ej. INSERT ... ON CONFLICT DO UPDATE, que no tiene equivalente arriba).
export async function query(sql, params = []) {
  const pool = getPool();
  return pool.query(sql, params);
}

// Ejecuta `fn(client)` dentro de una transacción BEGIN/COMMIT.
// Si `fn` lanza, hace ROLLBACK automáticamente y re-lanza el error.
export async function transact(fn) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Separa por comas de nivel superior (ignora comas dentro de paréntesis)
function splitTopLevel(str) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of str) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

// Convención de FK: tabla relacionada "services" -> columna "service_id"
function fkForRelation(relTable) {
  return relTable.endsWith('s') ? `${relTable.slice(0, -1)}_id` : `${relTable}_id`;
}

function parseSelect(table, str) {
  if (!str || str.trim() === '*') {
    return { cols: `"${table}".*`, joins: [] };
  }
  const parts = splitTopLevel(str);
  const selectCols = [];
  const joins = [];

  for (const part of parts) {
    const m = part.match(/^(\w+)\(([^)]*)\)$/);
    if (m) {
      const relTable = m[1];
      const relCols = m[2].split(',').map((s) => s.trim()).filter(Boolean);
      const fk = fkForRelation(relTable);
      joins.push({ relTable, fk });
      const jsonFields = relCols
        .map((c) => `'${c}', "${relTable}"."${c}"`)
        .join(', ');
      selectCols.push(`jsonb_build_object(${jsonFields}) AS "${relTable}"`);
    } else if (part === '*') {
      selectCols.push(`"${table}".*`);
    } else {
      // columna simple del "table" principal — prefijar para evitar ambigüedad con joins
      selectCols.push(`"${table}"."${part}"`);
    }
  }

  return { cols: selectCols.join(', '), joins };
}

class QueryBuilder {
  constructor(table) {
    this.table = table;
    this.filters = [];
    this.orders = [];
    this._select = null;
    this._mode = 'select'; // select | insert | update | delete
    this._payload = null;
    this._single = false;
  }

  select(cols) {
    this._select = cols || '*';
    return this;
  }

  eq(col, val) {
    this.filters.push({ col, op: '=', val });
    return this;
  }

  neq(col, val) {
    this.filters.push({ col, op: '<>', val });
    return this;
  }

  gt(col, val) {
    this.filters.push({ col, op: '>', val });
    return this;
  }

  gte(col, val) {
    this.filters.push({ col, op: '>=', val });
    return this;
  }

  lt(col, val) {
    this.filters.push({ col, op: '<', val });
    return this;
  }

  lte(col, val) {
    this.filters.push({ col, op: '<=', val });
    return this;
  }

  in(col, vals) {
    this.filters.push({ col, op: 'in', val: vals });
    return this;
  }

  order(col, opts = {}) {
    this.orders.push({ col, ascending: opts.ascending !== false });
    return this;
  }

  single() {
    this._single = true;
    return this;
  }

  insert(obj) {
    this._mode = 'insert';
    this._payload = obj;
    return this;
  }

  update(obj) {
    this._mode = 'update';
    this._payload = obj;
    return this;
  }

  delete() {
    this._mode = 'delete';
    return this;
  }

  _buildWhere(startIndex) {
    const values = [];
    let idx = startIndex;
    const table = this.table;
    const clauses = this.filters.map((f) => {
      if (f.op === 'in') {
        const placeholders = f.val.map((v) => {
          values.push(v);
          return `$${idx++}`;
        });
        return `"${table}"."${f.col}" IN (${placeholders.join(', ')})`;
      }
      values.push(f.val);
      const clause = `"${table}"."${f.col}" ${f.op} $${idx}`;
      idx++;
      return clause;
    });
    return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', values, nextIndex: idx };
  }

  async _run() {
    const pool = getPool();
    const table = this.table;

    try {
      if (this._mode === 'insert') {
        const cols = Object.keys(this._payload);
        const values = Object.values(this._payload);
        const placeholders = cols.map((_, i) => `$${i + 1}`);
        const returning = this._select ? parseSelect(table, this._select).cols : '*';
        const sql = `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${returning}`;
        const res = await pool.query(sql, values);
        const rows = res.rows;
        return { data: this._single ? rows[0] || null : rows, error: null };
      }

      if (this._mode === 'update') {
        const cols = Object.keys(this._payload);
        const values = Object.values(this._payload);
        const setClause = cols.map((c, i) => `"${c}" = $${i + 1}`).join(', ');
        const { where, values: whereValues } = this._buildWhere(cols.length + 1);
        const returning = this._select ? parseSelect(table, this._select).cols : null;
        const sql = `UPDATE "${table}" SET ${setClause} ${where}${returning ? ` RETURNING ${returning}` : ''}`;
        const res = await pool.query(sql, [...values, ...whereValues]);
        const rows = res.rows;
        if (!returning) return { data: null, error: null };
        return { data: this._single ? rows[0] || null : rows, error: null };
      }

      if (this._mode === 'delete') {
        const { where, values } = this._buildWhere(1);
        const returning = this._select ? parseSelect(table, this._select).cols : '*';
        const sql = `DELETE FROM "${table}" ${where} RETURNING ${returning}`;
        const res = await pool.query(sql, values);
        const rows = res.rows;
        return { data: this._single ? rows[0] || null : rows, error: null };
      }

      // select
      const { cols, joins } = parseSelect(table, this._select || '*');
      const { where, values } = this._buildWhere(1);
      let sql = `SELECT ${cols} FROM "${table}"`;
      for (const j of joins) {
        sql += ` LEFT JOIN "${j.relTable}" ON "${table}"."${j.fk}" = "${j.relTable}"."id"`;
      }
      sql += ` ${where}`;
      if (this.orders.length) {
        sql += ` ORDER BY ${this.orders.map((o) => `"${table}"."${o.col}" ${o.ascending ? 'ASC' : 'DESC'}`).join(', ')}`;
      }
      const res = await pool.query(sql, values);
      const rows = res.rows;
      if (this._single) {
        return { data: rows[0] || null, error: null };
      }
      return { data: rows, error: null };
    } catch (err) {
      return { data: null, error: err };
    }
  }

  then(resolve, reject) {
    return this._run().then(resolve, reject);
  }

  catch(reject) {
    return this._run().catch(reject);
  }
}

export const db = {
  from: (table) => new QueryBuilder(table),
};
