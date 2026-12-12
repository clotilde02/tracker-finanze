import { summarize } from './calc';
import { cap, eur, inPeriod, iso, MONTHS, parseISO, periodFor, type DB, type Trip, type Tx } from './model';

// Analisi: i numeri dietro i grafici di mese, anno e viaggi.

export const NEEDS = new Set(['spesa', 'casa', 'trasporti', 'salute', 'abbon', 'lavoro', 'imprev', 'animali']);
const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

export function monthAnalysis(db: DB, txs: Tx[], offset: number, today = new Date()) {
  const m = summarize(db, txs, today, offset);
  const prev = summarize(db, txs, today, offset - 1);
  const outs = m.txs.filter((t) => t.kind === 'out');

  // categorie con sottocategorie
  const cats = m.byCat.map(({ catId, total }) => {
    const c = db.categories.find((x) => x.id === catId);
    const subs = new Map<string, number>();
    for (const t of outs) if (t.catId === catId) subs.set(t.sub || 'Senza sottocategoria', (subs.get(t.sub || 'Senza sottocategoria') || 0) + t.amount);
    const before = prev.byCat.find((x) => x.catId === catId)?.total || 0;
    return {
      catId, total, before, name: c?.name || 'Altro', color: c?.color || '#E6E1EA',
      count: outs.filter((t) => t.catId === catId).length,
      subs: [...subs.entries()].map(([name, v]) => ({ name, v })).sort((a, b) => b.v - a.v),
    };
  });

  // andamento cumulato giorno per giorno, confrontato con il mese prima
  const cum = (list: Tx[], start: Date, days: number) => {
    const daily = new Array(days).fill(0);
    for (const t of list) if (t.kind === 'out') { const i = Math.round((parseISO(t.date).getTime() - start.getTime()) / 86400000); if (i >= 0 && i < days) daily[i] += t.amount; }
    let run = 0; return daily.map((v) => (run += v));
  };
  const elapsed = offset === 0 ? m.period.days - m.period.daysLeft + 1 : m.period.days;
  const line = cum(m.txs, m.period.start, m.period.days).slice(0, elapsed);
  const prevLine = cum(prev.txs, prev.period.start, prev.period.days);

  // regola 50/30/20 (sulle entrate del mese)
  const needs = outs.filter((t) => NEEDS.has(t.catId)).reduce((a, t) => a + t.amount, 0);
  const wants = m.spent - needs;
  const base = m.income || (db.settings.startPeriod?.start === iso(m.period.start) ? db.settings.startPeriod.available + m.spent : 0);
  const saving = Math.max(0, base - m.spent);
  const rule = base > 0 ? [
    { name: 'Necessità', v: needs, pct: needs / base, target: 0.5, color: '#A9C9EE' },
    { name: 'Desideri', v: wants, pct: wants / base, target: 0.3, color: '#F2B880' },
    { name: 'Risparmio', v: saving, pct: saving / base, target: 0.2, color: '#9FD9BD' },
  ] : [];

  // metodi di pagamento
  const methods = new Map<string, number>();
  for (const t of outs) methods.set(t.method || 'Altro', (methods.get(t.method || 'Altro') || 0) + t.amount);
  const pay = [...methods.entries()].map(([name, v]) => ({ name, v, pct: m.spent ? v / m.spent : 0 })).sort((a, b) => b.v - a.v);

  // spunti
  const tips: string[] = [];
  if (cats[0]) tips.push(`${cats[0].name} è la voce più grande: ${eur(Math.round(cats[0].total))}, il ${Math.round((cats[0].total / m.spent) * 100)}% di quello che hai speso.`);
  const up = cats.filter((c) => c.before > 0).map((c) => ({ c, d: c.total - c.before })).sort((a, b) => b.d - a.d)[0];
  if (up && up.d > 5) tips.push(`${up.c.name} è salita di ${eur(Math.round(up.d))} rispetto a ${MONTHS[prev.period.end.getMonth()]}.`);
  const byWd = new Array(7).fill(0);
  for (const t of outs) byWd[parseISO(t.date).getDay()] += t.amount;
  const topWd = byWd.indexOf(Math.max(...byWd));
  if (outs.length >= 5 && byWd[topWd] > 0) tips.push(`Il giorno in cui spendi di più è ${topWd === 0 ? 'la' : 'il'} ${WEEKDAYS[topWd]}.`);
  const small = outs.filter((t) => t.amount <= 5);
  if (small.length >= 4) tips.push(`${small.length} spese sotto i 5 € fanno ${eur(Math.round(small.reduce((a, t) => a + t.amount, 0)))} in tutto: le piccole contano.`);
  if (prev.spent > 0 && m.spent > 0 && offset < 0) tips.push(m.spent < prev.spent ? `Hai speso ${eur(Math.round(prev.spent - m.spent))} meno del mese prima.` : `Hai speso ${eur(Math.round(m.spent - prev.spent))} più del mese prima.`);

  return { m, prev, cats, line, prevLine, rule, base, pay, tips, outs };
}

export function yearAnalysis(db: DB, txs: Tx[], today = new Date()) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const s = summarize(db, txs, today, i - 11);
    const fixed = s.txs.filter((t) => t.kind === 'out' && t.fixedId).reduce((a, t) => a + t.amount, 0);
    return { label: cap(MONTHS[s.period.end.getMonth()]).slice(0, 3), full: s.period.label, spent: s.spent, income: s.income, fixed, variable: s.spent - fixed, saved: s.income - s.spent, has: s.txs.length > 0, period: s.period };
  });
  const active = months.filter((x) => x.has);
  const avg = active.length ? active.reduce((a, x) => a + x.spent, 0) / active.length : 0;
  const quarters = [0, 1, 2, 3].map((q) => {
    const xs = months.slice(q * 3, q * 3 + 3);
    return { label: `${xs[0].label}–${xs[2].label}`, spent: xs.reduce((a, x) => a + x.spent, 0), income: xs.reduce((a, x) => a + x.income, 0) };
  });
  const from = months[0].period.start, to = months[11].period.end;
  const inYear = txs.filter((t) => t.kind === 'out' && parseISO(t.date) >= from && parseISO(t.date) <= to);
  const map = new Map<string, number>();
  for (const t of inYear) map.set(t.catId, (map.get(t.catId) || 0) + t.amount);
  const total = inYear.reduce((a, t) => a + t.amount, 0);
  const cats = [...map.entries()].map(([catId, v]) => {
    const c = db.categories.find((x) => x.id === catId);
    return { catId, v, name: c?.name || 'Altro', color: c?.color || '#E6E1EA', perMonth: active.length ? v / active.length : 0 };
  }).sort((a, b) => b.v - a.v);
  const tips: string[] = [];
  if (active.length) {
    const best = [...active].sort((a, b) => b.saved - a.saved)[0];
    const worst = [...active].sort((a, b) => b.spent - a.spent)[0];
    tips.push(`In media spendi ${eur(Math.round(avg))} al mese.`);
    if (best.saved > 0) tips.push(`Il mese in cui hai messo da parte di più è ${best.full.toLowerCase()}: ${eur(Math.round(best.saved))}.`);
    if (active.length > 1) tips.push(`Il mese più caro è stato ${worst.full.toLowerCase()} con ${eur(Math.round(worst.spent))}.`);
    if (cats[0]) tips.push(`Nell’anno la voce più grande è ${cats[0].name}: circa ${eur(Math.round(cats[0].perMonth))} al mese.`);
  }
  return { months, avg, quarters, cats, total, tips, activeCount: active.length };
}

export function tripStats(db: DB, txs: Tx[], trip: Trip) {
  const list = txs.filter((t) => t.tripId === trip.id && t.kind === 'out').sort((a, b) => b.date.localeCompare(a.date));
  const spent = list.reduce((a, t) => a + t.amount, 0);
  const voci = new Map<string, number>();
  for (const t of list) { const k = t.catId === 'viaggi' ? (t.sub || 'Altro') : (db.categories.find((c) => c.id === t.catId)?.name || 'Altro'); voci.set(k, (voci.get(k) || 0) + t.amount); }
  const dates = list.map((t) => t.date).sort();
  const start = trip.start || dates[0];
  const end = trip.end || dates[dates.length - 1];
  const days = start && end ? Math.max(1, Math.round((parseISO(end).getTime() - parseISO(start).getTime()) / 86400000) + 1) : 0;
  return {
    list, spent, days, start, end,
    perDay: days ? spent / days : 0,
    voci: [...voci.entries()].map(([name, v]) => ({ name, v, pct: spent ? v / spent : 0 })).sort((a, b) => b.v - a.v),
    left: trip.budget ? trip.budget - spent : 0,
  };
}

export function tripTips(db: DB, txs: Tx[]) {
  const stats = db.plan.trips.map((t) => ({ t, s: tripStats(db, txs, t) })).filter((x) => x.s.spent > 0);
  const tips: string[] = [];
  if (!stats.length) return tips;
  const tot = stats.reduce((a, x) => a + x.s.spent, 0);
  tips.push(`In viaggi hai speso ${eur(Math.round(tot))} in tutto.`);
  const dear = stats.filter((x) => x.s.days).sort((a, b) => b.s.perDay - a.s.perDay)[0];
  if (dear) tips.push(`Il viaggio più caro al giorno è ${dear.t.name}: ${eur(Math.round(dear.s.perDay))} al giorno.`);
  const over = stats.find((x) => x.t.budget && x.s.spent > x.t.budget);
  if (over) tips.push(`${over.t.name} ha superato il budget di ${eur(Math.round(over.s.spent - over.t.budget))}.`);
  const all = new Map<string, number>();
  for (const x of stats) for (const v of x.s.voci) all.set(v.name, (all.get(v.name) || 0) + v.v);
  const top = [...all.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) tips.push(`La voce che pesa di più nei viaggi è ${top[0].toLowerCase()}: il ${Math.round((top[1] / tot) * 100)}%.`);
  return tips;
}

export const shortDate = (s?: string) => { if (!s) return ''; const d = parseISO(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
export { inPeriod, periodFor };

export type TripStatus = 'programmato' | 'corso' | 'concluso';
/** Stato del viaggio: programmato se parte nel futuro, concluso se l'hai chiuso tu. */
export function tripStatus(t: Trip, today = new Date(), hasSpend = true) {
  const td = iso(today);
  if (t.done) return { status: 'concluso' as TripStatus, label: 'Concluso', days: 0 };
  if (!t.start && !hasSpend) return { status: 'programmato' as TripStatus, label: 'Programmato · date da definire', days: 9999 };
  if (t.start && t.start > td) {
    const days = Math.round((parseISO(t.start).getTime() - parseISO(td).getTime()) / 86400000);
    return { status: 'programmato' as TripStatus, label: days === 1 ? 'Programmato · parti domani' : `Programmato · parti tra ${days} giorni`, days };
  }
  if (t.end && t.end < td) return { status: 'corso' as TripStatus, label: 'È finito? Segnalo come concluso', days: 0 };
  return { status: 'corso' as TripStatus, label: 'In corso', days: 0 };
}

/** "9–16 agosto" oppure "29 agosto – 12 settembre" */
export function tripRange(start?: string, end?: string) {
  if (!start) return '';
  const a = parseISO(start), b = parseISO(end || start);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return a.getDate() === b.getDate() ? `${a.getDate()} ${MONTHS[a.getMonth()]}` : `${a.getDate()}–${b.getDate()} ${MONTHS[a.getMonth()]}`;
  return `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}
