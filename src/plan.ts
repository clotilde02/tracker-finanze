import { iso, MONTHS, parseISO, periodFor, type Annual, type DB, type Event, type Fixed, type Piggy } from './model';

// I conti di Pianifica: saldi, quote, scadenze e lo spostamento sul conto risparmio.

const sum = (xs: { amount: number }[]) => Math.round(xs.reduce((a, x) => a + x.amount, 0) * 100) / 100;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Quante volte arriva lo stipendio da oggi (escluso) fino alla data (inclusa). */
export function paydaysUntil(date: Date, payDay: number, today = new Date()) {
  let n = 0;
  for (let k = 1; k < 60; k++) {
    const p = periodFor(today, payDay, k);
    if (p.start > date) break;
    n++;
  }
  return n;
}

export function nextPayday(payDay: number, today = new Date()) { return periodFor(today, payDay, 1).start; }
export const dateLabel = (d: Date, withYear = false) => `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;

// ---- Feste e ricorrenze ----

export function eventDates(e: Event, today = new Date()) {
  const t = startOfDay(today);
  if (!e.recurring) {
    const d = new Date(e.year || t.getFullYear(), e.month, e.day);
    return { next: d, prev: new Date(1970, 0, 1), past: d < t };
  }
  let next = new Date(t.getFullYear(), e.month, e.day);
  if (next < t) next = new Date(t.getFullYear() + 1, e.month, e.day);
  const prev = new Date(next.getFullYear() - 1, e.month, e.day);
  return { next, prev, past: false };
}

export function eventInfo(e: Event, payDay: number, today = new Date()) {
  const { next, prev, past } = eventDates(e, today);
  const deps = e.deposits.filter((d) => parseISO(d.date) > prev).sort((a, b) => b.date.localeCompare(a.date));
  const saldo = sum(deps);
  const left = Math.max(0, Math.round((e.budget - saldo) * 100) / 100);
  const days = Math.round((next.getTime() - startOfDay(today).getTime()) / 86400000);
  const paydays = paydaysUntil(next, payDay, today);
  const suggested = left > 0 ? Math.ceil(left / Math.max(1, paydays)) : 0;
  const late = left > 0 && paydays === 0;
  return { next, days, saldo, left, deps, paydays, suggested, late, past, quotaNow: left > 0 && !late ? Math.min(e.quota, left) : 0 };
}

// ---- Spese annuali ----

export function annualInfo(a: Annual, payDay: number, today = new Date()) {
  const t = startOfDay(today);
  let due = new Date(t.getFullYear(), a.month, 15);
  if (due < t) due = new Date(t.getFullYear() + 1, a.month, 15);
  const prev = new Date(due.getFullYear() - 1, a.month, 15);
  const deps = a.deposits.filter((d) => parseISO(d.date) > prev).sort((x, y) => y.date.localeCompare(x.date));
  const saldo = sum(deps);
  const left = Math.max(0, Math.round((a.amount - saldo) * 100) / 100);
  const quota = Math.round((a.amount / 12) * 100) / 100;
  const paydays = paydaysUntil(due, payDay, today);
  const needed = left > 0 ? Math.ceil(left / Math.max(1, paydays)) : 0;
  return { due, saldo, left, deps, quota, needed, quotaNow: left > 0 ? Math.min(Math.max(quota, needed), left) : 0, behind: needed > quota };
}

// ---- Salvadanai ----

export function piggyInfo(p: Piggy, payDay: number, today = new Date()) {
  const deps = [...p.deposits].sort((a, b) => b.date.localeCompare(a.date));
  const saldo = sum(deps);
  const left = Math.max(0, Math.round((p.target - saldo) * 100) / 100);
  let eta = '';
  if (left <= 0) eta = 'Obiettivo raggiunto';
  else if (p.quota <= 0) eta = 'Con quota a zero resta fermo';
  else {
    const n = Math.ceil(left / p.quota);
    const d = periodFor(today, payDay, n).start;
    eta = `Arrivi a ${MONTHS[d.getMonth()]} ${d.getFullYear()} (${n} ${n === 1 ? 'versamento' : 'versamenti'})`;
  }
  return { saldo, left, deps, eta, quotaNow: left > 0 ? Math.min(p.quota, left) : 0 };
}

// ---- Spostamento del giorno di stipendio ----

export function moveSummary(db: DB, today = new Date()) {
  const pd = db.settings.payDay;
  const period = iso(periodFor(today, pd).start);
  const done = db.plan.moves.find((m) => m.period === period);
  const ev = db.plan.events.map((e) => ({ e, q: eventInfo(e, pd, today).quotaNow })).filter((x) => x.q > 0);
  const an = db.plan.annual.map((a) => ({ a, q: annualInfo(a, pd, today).quotaNow })).filter((x) => x.q > 0);
  const pg = db.plan.piggies.map((p) => ({ p, q: piggyInfo(p, pd, today).quotaNow })).filter((x) => x.q > 0);
  const tot = (xs: { q: number }[]) => Math.round(xs.reduce((s, x) => s + x.q, 0) * 100) / 100;
  return { period, done, ev, an, pg, feste: tot(ev), annuali: tot(an), salvadanai: tot(pg), total: tot(ev) + tot(an) + tot(pg) };
}

// ---- Spese fisse: la prossima scadenza dentro il mese ----

export function fixedDue(f: Fixed, payDay: number, today = new Date()) {
  const p = periodFor(today, payDay);
  const cands = [p.start, new Date(p.start.getFullYear(), p.start.getMonth() + 1, 1)].map((m) => {
    const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    return new Date(m.getFullYear(), m.getMonth(), f.day === 0 ? last : Math.min(f.day, last));
  });
  const due = cands.find((d) => d >= p.start && d <= p.end) || cands[0];
  return { due, paid: due <= startOfDay(today) };
}
