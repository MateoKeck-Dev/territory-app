/// <reference types="node" />
/**
 * Test stand-in for expo-sqlite's synchronous API, backed by Node's
 * built-in SQLite (same SQL). Use it with
 *   vi.mock('expo-sqlite', () => import('<path>/lib/test/fakeSqlite'));
 */
import { DatabaseSync } from 'node:sqlite';

type Param = string | number | null;

export function openDatabaseSync() {
  const raw = new DatabaseSync(':memory:');
  const args = (params: unknown[]) => params as Param[];
  return {
    execSync: (sql: string) => raw.exec(sql),
    getFirstSync: (sql: string, ...params: unknown[]) => raw.prepare(sql).get(...args(params)) ?? null,
    getAllSync: (sql: string, ...params: unknown[]) => raw.prepare(sql).all(...args(params)),
    runSync: (sql: string, ...params: unknown[]) => {
      // Same result shape as expo-sqlite (node:sqlite spells it lastInsertRowid).
      const res = raw.prepare(sql).run(...args(params));
      return { changes: Number(res.changes), lastInsertRowId: Number(res.lastInsertRowid) };
    },
    withTransactionSync: (fn: () => void) => {
      raw.exec('BEGIN');
      try {
        fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
