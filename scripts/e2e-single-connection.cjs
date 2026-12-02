/**
 * Loaded into the test server only (through NODE_OPTIONS, see scripts/e2e-server.mts).
 *
 * The in-memory test database is one Postgres session that shares itself between connections. When
 * two connections speak at the same moment it can hand one of them the other's prepared statement
 * ("bind message supplies 4 parameters, but prepared statement requires 2"). Giving the site a pool
 * of a single connection makes every query take its turn, which is the way that database has to be
 * used. A real Postgres, such as Neon, gives each connection its own session and needs none of this.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a preload has to be CommonJS
const pg = require("pg");
const Pool = pg.Pool;

pg.Pool = class SingleConnectionPool extends Pool {
  constructor(options) {
    super({ ...options, max: 1 });
  }
};
