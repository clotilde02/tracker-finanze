import { inPeriod, iso, periodFor, type DB, type Period, type Tx } from './model';

// I conti del mese: quanto è entrato, quanto è uscito, quanto resta.

export interface MonthSummary {
  period: Period;
  income: number;
  spent: number;
  available: number;
  perDay: number;
  saved: number;
  freePct: number;
  byCat: { catId: string; total: number }[];
  txs: Tx[];
}

export function summarize(db: DB, txs: Tx[], today = new Date(), offset = 0): MonthSummary {
  const period = periodFor(today, db.settings.payDay, offset);
  const list = txs.filter((t) => inPeriod(t, period));
  const sp = db.settings.startPeriod;
  const fromStart = sp && sp.start === iso(period.start);
  const counted = fromStart ? list.filter((t) => t.date >= sp.at.slice(0, 10)) : list;
  const income = list.filter((t) => t.kind === 'in').reduce((a, t) => a + t.amount, 0);
  const spent = list.filter((t) => t.kind === 'out').reduce((a, t) => a + t.amount, 0);
  const cIn = counted.filter((t) => t.kind === 'in').reduce((a, t) => a + t.amount, 0);
  const cOut = counted.filter((t) => t.kind === 'out').reduce((a, t) => a + t.amount, 0);
  const saved = (db.plan?.moves || []).filter((m) => m.period === iso(period.start)).reduce((a, m) => a + m.total, 0);
  const available = Math.round(((fromStart ? sp.available : 0) + cIn - cOut - saved) * 100) / 100;
  const map = new Map<string, number>();
  for (const t of list) if (t.kind === 'out') map.set(t.catId, (map.get(t.catId) || 0) + t.amount);
  const byCat = [...map.entries()].map(([catId, total]) => ({ catId, total })).sort((a, b) => b.total - a.total);
  const perDay = period.daysLeft > 0 ? Math.max(0, available) / period.daysLeft : 0;
  const base = (fromStart ? sp.available : 0) + cIn;
  const freePct = base > 0 ? Math.max(0, available) / base : 0;
  return { period, income, spent, available, perDay, saved, freePct, byCat, txs: list };
}

/** Le spese che fai più spesso, per inserirle con un tocco. */
export function frequent(txs: Tx[], max = 4) {
  const map = new Map<string, { tx: Tx; n: number }>();
  for (const t of txs.slice(0, 300)) {
    if (t.kind !== 'out') continue;
    const key = `${t.catId}|${t.sub || ''}|${(t.note || '').toLowerCase()}|${t.amount}`;
    const hit = map.get(key);
    if (hit) hit.n += 1; else map.set(key, { tx: t, n: 1 });
  }
  return [...map.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, max).map((x) => x.tx);
}

/** Saldi dei conti: quelli che hai scritto tu, più i movimenti inseriti dopo. */
export function accountsNow(db: DB, txs: Tx[]) {
  const a = db.settings.accounts;
  if (!a) return null;
  const after = txs.filter((t) => t.createdAt > a.at);
  const flow = after.reduce((s, t) => s + (t.kind === 'in' ? t.amount : -t.amount), 0);
  const moved = (db.plan?.moves || []).filter((m) => (m.createdAt || m.date + 'T23:59') > a.at).reduce((s, m) => s + m.total, 0);
  const r = (v: number) => Math.round(v * 100) / 100;
  const extra = a.extra || [];
  const corrente = r(a.corrente + flow - moved), risparmio = r(a.risparmio + moved);
  return { corrente, risparmio, at: a.at, extra, names: a.names || { corrente: 'Conto corrente', risparmio: 'Conto risparmio' }, total: r(corrente + risparmio + extra.reduce((x, e) => x + e.balance, 0)) };
}

/** Medie del mese: solo le spese variabili (senza le fisse segnate in automatico). */
export function averages(db: DB, m: MonthSummary, today = new Date()) {
  const sp = db.settings.startPeriod;
  const fromStart = sp && sp.start === iso(m.period.start);
  const t0 = fromStart ? new Date(sp.at.slice(0, 10) + 'T00:00') : m.period.start;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const elapsed = Math.max(1, Math.round((t.getTime() - t0.getTime()) / 86400000) + 1);
  const variable = m.txs.filter((x) => x.kind === 'out' && !x.fixedId && (!fromStart || x.date >= sp.at.slice(0, 10)));
  const spentVar = variable.reduce((a, x) => a + x.amount, 0);
  const perDay = spentVar / elapsed;
  const forecast = spentVar + perDay * Math.max(0, m.period.daysLeft - 1);
  const budgetTot = Object.values(db.budgets || {}).reduce((a, v) => a + (v || 0), 0);
  return { elapsed, spentVar, perDay, forecast, budgetTot };
}
