import { store, LedgerStore } from './store.js?v=4.3.1';
import { parseBackup, requireValue, validateRelations } from './backup.js?v=4.3.1';
import { createCleanState } from './constants.js?v=4.3.1';

const NAME = 'vellum-ledger-v4';
const V2 = 'vellum_ledger_state_v2';
const V1 = 'vellum_ledger_state_v1';

export function legacyFile() {
  const raw = localStorage.getItem(V2);
  if (raw !== null) return raw;
  return localStorage.getItem(V1);
}

function migrate() {
  const current = localStorage.getItem(V2);
  if (current !== null) return parseBackup(current);
  const first = localStorage.getItem(V1);
  if (first === null) return createCleanState();
  const v1 = JSON.parse(first);
  if (v1.isDemo === true) return createCleanState();
  requireValue(v1.isDemo === false, '无法确认旧账本类型，原文件已保留');
  return parseBackup(JSON.stringify({ cards: [], installments: [], ...v1, version: 1 }));
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('info');
      request.result.createObjectStore('transactions', { keyPath: 'id' });
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('请关闭其他旧版页面后重试'));
    request.onsuccess = () => resolve(request.result);
  });
}

function persist(tx, before, state, revision, operation) {
  const rows = tx.objectStore('transactions');
  const info = tx.objectStore('info');
  const { transactions, ...settings } = state;
  const old = new Map(before.transactions.map(row => [row.id, row]));
  for (const row of transactions) {
    if (old.get(row.id) !== row) rows.put(row);
    old.delete(row.id);
  }
  for (const id of old.keys()) rows.delete(id);
  if (operation === 'importJSON' || operation === 'rollback') info.put(before, 'backup');
  if (operation === 'clearAllData') info.delete('backup');
  info.put({ settings, revision, count: transactions.length }, 'current');
}

// Each read-modify-write is a single IndexedDB transaction, serialized across tabs.
// All requests are queued from IDB callbacks (no await or network in an active transaction).
function run(db, operation, args, expected, undo) {
  const writing = operation !== 'read';
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['info', 'transactions'], writing ? 'readwrite' : 'readonly');
    const info = tx.objectStore('info');
    const meta = info.get('current');
    const ledger = tx.objectStore('transactions');
    const backup = operation === 'rollback' ? info.get('backup') : info.count('backup');
    let outcome, failure;
    tx.onabort = () => reject(failure || tx.error || new Error('保存中断，未写入账本'));
    tx.oncomplete = () => resolve(outcome);
    backup.onsuccess = () => {
      // If the in-memory rows are from this exact revision, avoid cloning
      // the whole object store. The revision is read under the same IDB lock.
      const cached = meta.result?.revision === database.revision && database.revision > 0;
      if (cached) {
        const snapshot = store.state.transactions;
        const count = ledger.count();
        count.onsuccess = () => apply(snapshot, count.result, true);
      } else {
        const rows = ledger.getAll();
        rows.onsuccess = () => apply(rows.result, rows.result.length, false);
      }
    };
    function apply(rows, count, cached) {
      try {
        const prior = meta.result;
        if (!prior) {
          requireValue(operation === 'init' && count === 0, '账本缺少索引，已停止写入');
          const state = migrate();
          persist(tx, createCleanState(), state, 1, 'init');
          outcome = { state, revision: 1, hasBackup: false };
          return;
        }
        requireValue(count === prior.count && rows.length === prior.count, '流水笔数不一致，已停止写入');
        const before = { ...prior.settings, transactions: rows };
        const version = prior.revision;
        if (operation === 'init' || !writing) {
          if (!cached) validateRelations(before);
          outcome = { state: before, revision: version, hasBackup: !!backup.result };
          return;
        }
        if (expected != null) requireValue(version === expected, '其他页面已更新账本，请重新核对后操作');
        let state, result;
        if (operation === 'undo') {
          requireValue(undo && undo.revision === version, '账本已经变化，无法撤销');
          state = undo.state;
        } else if (operation === 'rollback') {
          requireValue(backup.result, '没有可恢复的上一个账本');
          state = backup.result;
        } else {
          const draft = new LedgerStore(before);
          result = draft[operation](...args);
          state = draft.getState();
          // Another tab may have booked these periods while we waited for the lock.
          // Do not bump the revision, discard an undo, or notify other tabs for a no-op.
          if (operation === 'bookDueInstallments' && !result.length) {
            outcome = { state: before, result, revision: version, hasBackup: !!backup.result };
            return;
          }
        }
        validateRelations(state);
        persist(tx, before, state, version + 1, operation);
        outcome = { state, result, revision: version + 1, before,
          hasBackup: operation !== 'clearAllData' && (!!backup.result || operation === 'importJSON') };
      } catch (error) {
        failure = error;
        tx.abort();
      }
    }
  });
}

export const database = {
  revision: 0,
  hasBackup: false,
  db: null,
  undo: null,

  async open(onChange) {
    this.db = await openDatabase();
    this.db.onversionchange = () => this.db.close();
    const initial = await run(this.db, 'init');
    this.accept(initial);
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(NAME);
      this.channel.onmessage = onChange;
    }
  },

  accept(outcome) {
    if (outcome.revision <= this.revision) return false;
    this.revision = outcome.revision;
    this.hasBackup = outcome.hasBackup;
    store.state = outcome.state;
    return true;
  },

  async refresh() {
    return this.accept(await run(this.db, 'read'));
  },

  async commit(operation, args = [], expected = this.revision) {
    // Independent additions can safely rebase on the latest ledger. Edits, imports
    // and undo require the exact revision the user reviewed.
    const outcome = await run(this.db, operation, args, expected, this.undo);
    this.accept(outcome);
    const automatic = operation === 'bookDueInstallments';
    if (automatic && !outcome.result.length) return outcome.result;
    const undoable = ['addTransaction', 'deleteTransaction', 'updateTransaction',
      'bulkImportTransactions', 'advanceInstallment', 'settleInstallment', 'updateInstallment',
      'deleteInstallment', 'deleteCreditCard'].includes(operation);
    if (automatic) {
      // An explicitly undone batch stays undone, including after a full restart.
      const affected = new Set(outcome.result.map(t => t.installmentId));
      const installments = outcome.before.installments.map(p => affected.has(p.id) ? { ...p, autoDay: 0 } : p);
      this.undo = { state: { ...outcome.before, installments }, revision: outcome.revision, automatic: true };
    } else {
      this.undo = undoable ? { state: outcome.before, revision: outcome.revision } : null;
    }
    this.channel?.postMessage(outcome.revision);
    if (operation === 'clearAllData') {
      localStorage.removeItem(V2);
      localStorage.removeItem(V1);
    }
    return outcome.result;
  }
};
