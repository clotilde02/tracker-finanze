import { inPeriod, iso, periodFor, type DB, type Period, type Tx } from './model';

// I conti del mese: quanto è entrato, quanto è uscito, quanto resta.

export interface MonthSummary {
  period: Period;
  income: number;
  spent: number;
  available: number;
  perDay: number;
  saved: number;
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
  return { period, income, spent, available, perDay, saved, byCat, txs: list };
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
