// Il modello dei dati: tutto quello che l'app salva nel repository privato.

export type Kind = 'out' | 'in';

export interface Category {
  id: string;
  name: string;
  color: string;
  kind: Kind;
  subs: string[];
}

export interface Tx {
  id: string;
  date: string; // AAAA-MM-GG
  amount: number; // sempre positivo: il segno lo dà kind
  kind: Kind;
  catId: string;
  sub?: string;
  method?: string;
  note?: string;
  source?: 'manual' | 'applepay' | 'auto';
  fixedId?: string;
  tripId?: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export type NotifyKey = 'sera' | 'budget' | 'feste' | 'stipendio' | 'fisse' | 'applepay' | 'settimana';
export interface PushSub { id: string; endpoint: string; keys: { p256dh: string; auth: string }; device: string; at: string }
export const NOTIFY_LABELS: [NotifyKey, string, string][] = [
  ['applepay', 'Pagamenti Apple Pay', 'subito dopo ogni pagamento, per scegliere la categoria'],
  ['sera', 'Promemoria della sera', 'se non hai segnato spese durante il giorno'],
  ['budget', 'Budget all’80% e al 100%', 'quando una categoria sta per finire'],
  ['feste', 'Feste e regali', '7 giorni prima e il giorno stesso'],
  ['stipendio', 'Giorno dello stipendio', 'per spostare i soldi sul conto risparmio'],
  ['fisse', 'Spese fisse', 'il giorno della scadenza'],
  ['settimana', 'Revisione della domenica', 'quanto hai speso e la revisione della settimana'],
];

export interface Settings {
  name: string;
  incomeFixed: number;
  payDay: number; // 1..28, oppure 0 = ultimo giorno del mese
  onboarded: boolean;
  zeroEmptyDays: boolean;
  zeroDays?: string[]; // giorni confermati senza spese nella revisione
  lastReview?: string; // data dell'ultima revisione chiusa
  startPeriod?: { start: string; available: number; at: string };
  push?: { subs: PushSub[] };
  notify?: Partial<Record<NotifyKey, boolean>>;
  accounts?: { corrente: number; risparmio: number; at: string; names?: { corrente: string; risparmio: string }; extra?: { id: string; name: string; balance: number }[] };
  updatedAt: string;
}

export interface Deposit { id: string; date: string; amount: number; note?: string; moveId?: string }

export interface Fixed { id: string; name: string; amount: number; day: number; catId: string; method: string; active: boolean; since: string }
export interface Annual { id: string; name: string; amount: number; month: number; deposits: Deposit[] }
export interface Event { id: string; name: string; day: number; month: number; recurring: boolean; year?: number; budget: number; quota: number; color: string; deposits: Deposit[] }
export interface Trip { id: string; name: string; color: string; budget: number; start?: string; end?: string; done: boolean; createdAt: string; piggyId?: string; autoTag?: boolean }

/** Il viaggio in corso in quella data: le spese di quei giorni ci finiscono da sole. */
export function tripForDate(trips: Trip[], date: string): Trip | undefined {
  return trips
    .filter((t) => t.autoTag !== false && t.start && t.end && t.start <= date && date <= t.end)
    .sort((a, b) => (b.start || '').localeCompare(a.start || ''))[0];
}

/** Spese già segnate nei giorni del viaggio e non ancora assegnate a un viaggio. */
export function untaggedInRange(txs: Tx[], start?: string, end?: string) {
  if (!start || !end) return [];
  return txs.filter((t) => !t.deleted && t.kind === 'out' && !t.fixedId && t.source !== 'auto' && t.date >= start && t.date <= end && !t.tripId);
}
export interface Piggy { id: string; name: string; target: number; quota: number; color: string; deposits: Deposit[] }

export interface Plan {
  fixed: Fixed[];
  annual: Annual[];
  events: Event[];
  piggies: Piggy[];
  trips: Trip[];
  moves: { id: string; period: string; date: string; total: number; feste?: number; annuali?: number; salvadanai?: number; createdAt?: string }[];
}

export interface DB {
  version: 1;
  settings: Settings;
  categories: Category[];
  transactions: Tx[];
  budgets: Record<string, number>;
  plan: Plan;
}

export const emptyPlan = (): Plan => ({ fixed: [], annual: [], events: [], piggies: [], trips: [], moves: [] });

/** Completa i dati salvati da versioni precedenti dell'app. */
export function normalize(db: DB): DB {
  const plan = { ...emptyPlan(), ...(db.plan || {}) };
  return { ...emptyDB(), ...db, budgets: db.budgets || {}, plan };
}

export const PASTELS = ['#C6EBD9', '#FAD4C0', '#C7DEF5', '#E5D1F0', '#F6CFDC', '#F6E7B0', '#CFC6F2', '#D6E2C8'];

export const METHODS = ['Apple Pay', 'Carta', 'Contanti', 'Bonifico'];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'spesa', name: 'Spesa', color: '#C6EBD9', kind: 'out', subs: ['Supermercato', 'Mercato', 'Panetteria'] },
  { id: 'uscite', name: 'Uscite', color: '#FAD4C0', kind: 'out', subs: ['Ristoranti', 'Aperitivi', 'Bar', 'Eventi'] },
  { id: 'trasporti', name: 'Trasporti', color: '#C7DEF5', kind: 'out', subs: ['Carburante', 'Parcheggi', 'Mezzi'] },
  { id: 'lavoro', name: 'Lavoro', color: '#D6E2C8', kind: 'out', subs: ['Pranzi', 'Caffè', 'Formazione'] },
  { id: 'casa', name: 'Casa', color: '#CFC6F2', kind: 'out', subs: ['Bollette', 'Internet', 'Arredo'] },
  { id: 'shopping', name: 'Shopping', color: '#E5D1F0', kind: 'out', subs: ['Abbigliamento', 'Beauty', 'Tecnologia'] },
  { id: 'regali', name: 'Regali', color: '#F6CFDC', kind: 'out', subs: ['Compleanni', 'Natale', 'Altro'] },
  { id: 'viaggi', name: 'Viaggi', color: '#F6E7B0', kind: 'out', subs: ['Trasporto', 'Alloggio', 'Cibo', 'Attività'] },
  { id: 'salute', name: 'Salute', color: '#DCEBD0', kind: 'out', subs: ['Farmacia', 'Visite', 'Palestra', 'Parrucchiere'] },
  { id: 'animali', name: 'Animali', color: '#F3DDB3', kind: 'out', subs: ['Cibo', 'Veterinario', 'Educazione', 'Accessori'] },
  { id: 'abbon', name: 'Abbonamenti', color: '#DDD3F3', kind: 'out', subs: ['Streaming', 'App', 'Telefono'] },
  { id: 'imprev', name: 'Imprevisti', color: '#F7C9C0', kind: 'out', subs: ['Multe', 'Riparazioni', 'Spese mediche'] },
  { id: 'altro', name: 'Altro', color: '#E6E1EA', kind: 'out', subs: [] },
  { id: 'fissa', name: 'Entrata fissa', color: '#C7DEF5', kind: 'in', subs: ['Stipendio'] },
  { id: 'regalo', name: 'Regalo', color: '#F6E7B0', kind: 'in', subs: ['Mancia', 'Regalo'] },
  { id: 'lavoretto', name: 'Lavoretti', color: '#D6E2C8', kind: 'in', subs: ['Ripetizioni', 'Altro'] },
  { id: 'rimborso', name: 'Rimborsi', color: '#CFC6F2', kind: 'in', subs: ['Spesa divisa', 'Altro'] },
];

export function emptyDB(): DB {
  const now = new Date().toISOString();
  return {
    version: 1,
    settings: { name: '', incomeFixed: 0, payDay: 26, onboarded: false, zeroEmptyDays: true, updatedAt: now },
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    budgets: {},
    plan: emptyPlan(),
  };
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- Date e periodi (il "mese" va da uno stipendio al giorno prima del successivo) ----

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const payDate = (y: number, m: number, payDay: number) => new Date(y, m, payDay === 0 ? lastDay(y, m) : Math.min(payDay, lastDay(y, m)));

export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Period { start: Date; end: Date; label: string; daysLeft: number; days: number }

export function periodFor(today: Date, payDay: number, offset = 0): Period {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let y = t.getFullYear(), m = t.getMonth();
  if (payDay === 1) {
    // mese di calendario
    const s = new Date(y, m + offset, 1);
    const e = new Date(s.getFullYear(), s.getMonth() + 1, 0);
    return finish(s, e, t);
  }
  let start = payDate(y, m, payDay);
  if (start > t) { m -= 1; start = payDate(y, m, payDay); }
  start = payDate(start.getFullYear(), start.getMonth() + offset, payDay);
  const next = payDate(start.getFullYear(), start.getMonth() + 1, payDay);
  const end = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1);
  return finish(start, end, t);
}

function finish(start: Date, end: Date, t: Date): Period {
  const day = 86400000;
  const days = Math.round((end.getTime() - start.getTime()) / day) + 1;
  const daysLeft = Math.max(0, Math.round((end.getTime() - t.getTime()) / day) + 1);
  return { start, end, label: `${cap(MONTHS[end.getMonth()])} ${end.getFullYear()}`, days, daysLeft: Math.min(days, daysLeft) };
}

export const inPeriod = (tx: Tx, p: Period) => { const d = parseISO(tx.date); return d >= p.start && d <= p.end; };

// ---- Numeri ----

export const eur = (v: number, opts: { sign?: boolean } = {}) => {
  const abs = Math.abs(v);
  const fixed = (Math.round(abs * 100) / 100).toFixed(Math.round(abs * 100) % 100 ? 2 : 0);
  const [int, dec] = fixed.split('.');
  const s = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec ? ',' + dec : '');
  const sign = opts.sign ? (v < 0 ? '−' : '+') : v < 0 ? '−' : '';
  return `${sign}${s} €`;
};

export const parseAmount = (s: string) => {
  const clean = s.replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const v = parseFloat(clean);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN;
};

export function dayLabel(dateIso: string, today = new Date()) {
  const d = parseISO(dateIso);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((t.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return 'Oggi';
  if (diff === 1) return 'Ieri';
  const wd = d.toLocaleDateString('it-IT', { weekday: 'long' });
  return `${cap(wd)} ${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== t.getFullYear() ? ' ' + d.getFullYear() : ''}`;
}

// ---- Unione di due copie (quando iPhone e computer salvano quasi insieme) ----

export function mergeDB(local: DB, remote: DB): DB {
  const byId = new Map<string, Tx>();
  for (const t of remote.transactions) byId.set(t.id, t);
  for (const t of local.transactions) {
    const r = byId.get(t.id);
    if (!r || t.updatedAt >= r.updatedAt) byId.set(t.id, t);
  }
  const settings = local.settings.updatedAt >= remote.settings.updatedAt ? local.settings : remote.settings;
  const useLocalMeta = local.settings.updatedAt >= remote.settings.updatedAt;
  return {
    version: 1,
    settings,
    categories: useLocalMeta ? local.categories : remote.categories,
    budgets: useLocalMeta ? local.budgets : remote.budgets,
    plan: useLocalMeta ? local.plan : remote.plan,
    transactions: [...byId.values()].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date))),
  };
}
