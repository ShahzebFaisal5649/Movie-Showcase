// Postgres access. DATABASE_URL in production; an embedded PGlite for local work and tests.
import { SCHEMA, SCHEMA_VERSION, TABLES } from './schema.js'
import { FILM_SEED } from './catalog.js'

// The database is shared with other apps, so every table lives in the "movies" schema. Table names are
// qualified here because a pooled connection cannot rely on a session search_path.
const TABLE_REF = new RegExp(`\\b(from|join|into|update|references|on|table if not exists|alter table)\\s+(${TABLES.join('|')})\\b`, 'gi')
export const qualify = (sql) => sql.replace(TABLE_REF, '$1 movies.$2')

const DATE = 1082, NUMERIC = 1700, INT8 = 20, TIMESTAMPTZ = 1184
const iso = (v) => new Date(v).toISOString()

async function connectPg(url) {
  const pg = (await import('pg')).default
  pg.types.setTypeParser(DATE, (v) => v)
  pg.types.setTypeParser(NUMERIC, Number)
  pg.types.setTypeParser(INT8, Number)
  pg.types.setTypeParser(TIMESTAMPTZ, iso)
  const local = /@(localhost|127\.0\.0\.1)/.test(url)
  const pool = new pg.Pool({ connectionString: url, max: 3, ssl: local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: true } })
  const wrap = (c) => async (sql, params = []) => (await c.query(qualify(sql), params)).rows
  return {
    query: wrap(pool),
    async tx(fn) {
      const client = await pool.connect()
      try {
        await client.query('begin')
        const out = await fn(wrap(client))
        await client.query('commit')
        return out
      } catch (e) {
        await client.query('rollback')
        throw e
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

export async function connectPglite(dir) {
  // The name is built at run time so the production bundle never includes PGlite.
  const name = ['@electric-sql', 'pglite'].join('/')
  const { PGlite } = await import(name)
  const db = new PGlite({ dataDir: dir, parsers: { [DATE]: (v) => v, [NUMERIC]: Number, [INT8]: Number, [TIMESTAMPTZ]: iso } })
  const wrap = (c) => async (sql, params = []) => (await c.query(qualify(sql), params)).rows
  return {
    query: wrap(db),
    tx: (fn) => db.transaction((t) => fn(wrap(t))),
    close: () => db.close(),
  }
}

// Creates the schema and the catalogue. Safe on every cold start: the version check makes the usual
// case one query, and an advisory lock stops two instances creating tables at once.
export async function migrate(db) {
  const version = `${SCHEMA_VERSION}${String(FILM_SEED.length).padStart(4, '0')}`
  const [found] = await db.query("select to_regclass('movies.meta') is not null as ok")
  if (found.ok) {
    const [row] = await db.query('select version from meta')
    if (row?.version >= Number(version)) return db
  }
  await db.tx(async (q) => {
    await q('select pg_advisory_xact_lock(72700231)')
    await q('create schema if not exists movies')
    for (const statement of SCHEMA) await q(statement)
    for (const f of FILM_SEED) {
      await q(
        `insert into films (id, title, year, runtime, genres, director, overview, poster, score) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         on conflict (id) do nothing`,
        [f.id, f.title, f.year, f.runtime, JSON.stringify(f.genres), f.director, f.overview, f.poster, f.score])
    }
    await q('insert into meta (id, version) values (1, $1) on conflict (id) do update set version=excluded.version', [Number(version)])
  })
  return db
}

let shared
export function getDb() {
  shared ??= (async () => {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
    if (url) return migrate(await connectPg(url))
    if (process.env.VERCEL || process.env.NODE_ENV === 'production') return null
    return migrate(await connectPglite(process.env.PGLITE_DIR))
  })().catch((e) => { shared = undefined; throw e })
  return shared
}
