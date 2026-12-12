import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { emptyDB, mergeDB, normalize, uid, type DB, type Plan, type Settings, type Tx } from './model';
import { closeIssue, isConflict, listInbox, readData, writeData, type Conn, type Issue } from './github';

// Il negozio dei dati: tiene una copia sul dispositivo e la sincronizza con GitHub.

const K = { conn: 'tf-conn', db: 'tf-db', sha: 'tf-sha', dirty: 'tf-dirty' };
const load = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* spazio pieno */ } };

export type SyncState = 'idle' | 'loading' | 'saving' | 'saved' | 'offline' | 'error';

interface Store {
  conn: Conn | null;
  db: DB;
  ready: boolean;
  sync: SyncState;
  syncMsg: string;
  connect: (c: Conn) => void;
  disconnect: () => void;
  refresh: () => Promise<void>;
  addTx: (t: Omit<Tx, 'id' | 'createdAt' | 'updatedAt'>) => Tx;
  updateTx: (id: string, patch: Partial<Tx>) => void;
  removeTx: (id: string) => void;
  restoreTx: (id: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setBudget: (catId: string, value: number) => void;
  setCategories: (cats: DB['categories']) => void;
  setPlan: (fn: (p: Plan) => Plan) => void;
  inbox: Issue[];
  loadInbox: () => Promise<void>;
  resolveInbox: (n: number) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error('store'); return s; };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [conn, setConn] = useState<Conn | null>(() => load<Conn | null>(K.conn, null));
  const [db, setDb] = useState<DB>(() => normalize(load<DB>(K.db, emptyDB())));
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>('idle');
  const [syncMsg, setSyncMsg] = useState('');
  const [inbox, setInbox] = useState<Issue[]>([]);
  const sha = useRef<string | null>(load<string | null>(K.sha, null));
  const dirty = useRef<boolean>(load<boolean>(K.dirty, false));
  const dbRef = useRef(db);
  const timer = useRef<number | undefined>();
  const saving = useRef(false);

  const commit = useCallback((next: DB, markDirty = true) => {
    dbRef.current = next;
    setDb(next);
    keep(K.db, next);
    if (markDirty) { dirty.current = true; keep(K.dirty, true); }
  }, []);

  const push = useCallback(async () => {
    if (!conn || saving.current || !dirty.current) return;
    saving.current = true;
    setSync('saving');
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const newSha = await writeData(conn, dbRef.current, sha.current, 'Aggiornamento dall’app');
          sha.current = newSha; keep(K.sha, newSha);
          dirty.current = false; keep(K.dirty, false);
          setSync('saved'); setSyncMsg('');
          return;
        } catch (e) {
          if (!isConflict(e)) throw e;
          const remote = await readData<DB>(conn);
          if (remote) { sha.current = remote.sha; commit(mergeDB(dbRef.current, normalize(remote.data)), true); }
          else sha.current = null;
        }
      }
      throw new Error('conflitto');
    } catch {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      setSync(offline ? 'offline' : 'error');
      setSyncMsg(offline ? 'Sei offline: salvo appena torna la rete.' : 'Non sono riuscita a salvare su GitHub. Riprovo tra poco.');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { void push(); }, 15000);
    } finally {
      saving.current = false;
    }
  }, [conn, commit]);

  const schedule = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void push(); }, 1200);
  }, [push]);

  const refresh = useCallback(async () => {
    if (!conn) return;
    setSync('loading');
    try {
      const remote = await readData<DB>(conn);
      if (remote) {
        sha.current = remote.sha; keep(K.sha, remote.sha);
        if (dirty.current) { commit(mergeDB(dbRef.current, normalize(remote.data)), true); schedule(); }
        else commit(normalize(remote.data), false);
      } else {
        sha.current = null; keep(K.sha, null);
        if (dbRef.current.settings.onboarded) { dirty.current = true; schedule(); }
      }
      setSync(dirty.current ? 'saving' : 'saved'); setSyncMsg('');
    } catch {
      setSync(navigator.onLine ? 'error' : 'offline');
      setSyncMsg(navigator.onLine ? 'Non riesco a leggere i dati da GitHub.' : 'Sei offline: vedi l’ultima copia salvata sul telefono.');
    } finally {
      setReady(true);
    }
  }, [conn, commit, schedule]);

  const loadInbox = useCallback(async () => {
    if (!conn) return;
    try { setInbox(await listInbox(conn)); } catch { /* senza rete o senza permesso: riprovo dopo */ }
  }, [conn]);
  const resolveInbox = useCallback(async (n: number) => {
    setInbox((xs) => xs.filter((x) => x.number !== n));
    if (conn) { try { await closeIssue(conn, n); } catch { /* resterà aperta: la ritrovi dopo */ } }
  }, [conn]);

  useEffect(() => { if (conn) { void refresh(); void loadInbox(); } else setReady(true); }, [conn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && conn) { if (!dirty.current) void refresh(); void loadInbox(); } };
    const onOnline = () => { if (dirty.current) void push(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onOnline); };
  }, [conn, refresh, push, loadInbox]);

  const mutate = useCallback((fn: (d: DB) => DB) => { commit(fn(dbRef.current)); schedule(); }, [commit, schedule]);
  const now = () => new Date().toISOString();

  const store = useMemo<Store>(() => ({
    conn, db, ready, sync, syncMsg, inbox, loadInbox, resolveInbox,
    connect: (c) => { keep(K.conn, c); setReady(false); setConn(c); },
    disconnect: () => {
      [K.conn, K.db, K.sha, K.dirty].forEach((k) => localStorage.removeItem(k));
      sha.current = null; dirty.current = false; commit(emptyDB(), false); setConn(null);
    },
    refresh,
    addTx: (t) => {
      const tx: Tx = { ...t, id: uid(), createdAt: now(), updatedAt: now() };
      mutate((d) => ({ ...d, transactions: [tx, ...d.transactions] }));
      return tx;
    },
    updateTx: (id, patch) => mutate((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: now() } : t)) })),
    removeTx: (id) => mutate((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === id ? { ...t, deleted: true, updatedAt: now() } : t)) })),
    restoreTx: (id) => mutate((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === id ? { ...t, deleted: false, updatedAt: now() } : t)) })),
    setSettings: (patch) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch, updatedAt: now() } })),
    setPlan: (fn) => mutate((d) => ({ ...d, plan: fn(d.plan), settings: { ...d.settings, updatedAt: now() } })),
    setCategories: (cats) => mutate((d) => ({ ...d, categories: cats, settings: { ...d.settings, updatedAt: now() } })),
    setBudget: (catId, value) => mutate((d) => ({ ...d, budgets: { ...d.budgets, [catId]: value }, settings: { ...d.settings, updatedAt: now() } })),
  }), [conn, db, ready, sync, syncMsg, inbox, loadInbox, resolveInbox, refresh, mutate, commit]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** I movimenti visibili (senza quelli eliminati). */
export const useTxs = () => {
  const { db } = useStore();
  return useMemo(() => db.transactions.filter((t) => !t.deleted), [db.transactions]);
};
