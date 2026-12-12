import { useMemo, useState } from 'react';
import { monthAnalysis, tripRange, tripStats, tripStatus, tripTips, yearAnalysis, type TripStatus } from '../analysis';
import { dayLabel, eur, PASTELS, parseAmount, uid, type Trip, untaggedInRange } from '../model';
import { useStore, useTxs } from '../store';
import { piggyInfo } from '../plan';
import { Icon, Sheet } from '../ui';
import { Switch } from './Pianifica';

type T = 'mese' | 'anno' | 'viaggi';

export default function Analisi() {
  const [tab, setTab] = useState<T>('mese');
  return (
    <>
      <h1 className="h1">Analisi</h1>
      <div className="seg">
        <button className={tab === 'mese' ? 'on' : ''} onClick={() => setTab('mese')}>Mese</button>
        <button className={tab === 'anno' ? 'on' : ''} onClick={() => setTab('anno')}>Anno</button>
        <button className={tab === 'viaggi' ? 'on' : ''} onClick={() => setTab('viaggi')}>Viaggi</button>
      </div>
      {tab === 'mese' && <Mese />}
      {tab === 'anno' && <Anno />}
      {tab === 'viaggi' && <Viaggi />}
    </>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function Tips({ title, tips }: { title: string; tips: string[] }) {
  if (!tips.length) return null;
  return (
    <div className="card" style={{ background: '#E5D1F0', border: 0, gap: 8 }}>
      <span style={{ fontSize: 14, fontWeight: 700 }}>{title}</span>
      {tips.map((t) => <span key={t} style={{ fontSize: 14, lineHeight: 1.4 }}>• {t}</span>)}
    </div>
  );
}

// ---------------- Mese ----------------

function Mese() {
  const { db } = useStore();
  const txs = useTxs();
  const [offset, setOffset] = useState(0);
  const [openCat, setOpenCat] = useState<string | null>(null);
  const a = useMemo(() => monthAnalysis(db, txs, offset), [db, txs, offset]);
  const { m } = a;

  return (
    <>
      <div className="row" style={{ gap: 6 }}>
        <button className="link" aria-label="Mese precedente" onClick={() => setOffset(offset - 1)} style={{ color: 'var(--ink)' }}><Icon name="back" size={18} /></button>
        <span style={{ fontSize: 18, fontWeight: 800 }}>{m.period.label}</span>
        <button className="link" aria-label="Mese successivo" disabled={offset === 0} onClick={() => setOffset(offset + 1)} style={{ color: offset === 0 ? 'var(--line)' : 'var(--ink)', transform: 'scaleX(-1)' }}><Icon name="back" size={18} /></button>
      </div>

      {m.spent === 0 ? <div className="card empty">Nessuna spesa in questo mese: i grafici compaiono con la prima.</div> : (
        <div className="agrid">
          <div className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Donut parts={a.cats.map((c) => ({ v: c.total, color: c.color }))} center={eur(Math.round(m.spent))} sub="spesi" />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="small">Entrate {eur(m.income)}</span>
              <span style={{ fontSize: 14 }}>{a.prev.spent > 0 ? (m.spent <= a.prev.spent ? `${eur(Math.round(a.prev.spent - m.spent))} meno del mese prima` : `${eur(Math.round(m.spent - a.prev.spent))} più del mese prima`) : 'Primo mese con dati'}</span>
              <span className="tiny">{a.outs.length} spese · media {eur(Math.round(m.spent / Math.max(1, a.outs.length)))} a spesa</span>
            </div>
          </div>

          <div className="card">
            <div className="between"><h2 className="h2">Andamento</h2><span className="tiny"><span style={{ color: 'var(--primary)', fontWeight: 700 }}>━</span> questo mese <span style={{ color: '#B8B2C4', fontWeight: 700, marginLeft: 6 }}>┅</span> mese prima</span></div>
            <Line a={a.line} b={a.prevLine} days={m.period.days} />
          </div>

          <div className="card" style={{ gap: 0 }}>
            <div className="between" style={{ paddingBottom: 6 }}><h2 className="h2">Per categoria</h2><span className="tiny">tocca per il dettaglio</span></div>
            {a.cats.map((c) => (
              <div key={c.catId} style={{ borderTop: '1px solid #F1ECF5' }}>
                <button onClick={() => setOpenCat(openCat === c.catId ? null : c.catId)} style={{ width: '100%', border: 0, background: 'transparent', padding: '10px 0', display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
                  <span className="between" style={{ fontSize: 14, width: '100%' }}>
                    <span className="row" style={{ gap: 8 }}><span className="dot" style={{ background: c.color }} /><b style={{ fontWeight: 600 }}>{c.name}</b><span className="tiny">{c.count} {c.count === 1 ? 'spesa' : 'spese'}</span></span>
                    <span className="row num" style={{ gap: 10 }}><b>{eur(c.total)}</b><span className="tiny" style={{ width: 34, textAlign: 'right' }}>{pct(c.total / m.spent)}</span></span>
                  </span>
                  <span className="bar" style={{ height: 6, width: '100%' }}><span style={{ width: pct(c.total / a.cats[0].total), background: c.color }} /></span>
                </button>
                {openCat === c.catId && (
                  <div style={{ padding: '0 0 12px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {c.subs.map((s) => <div key={s.name} className="between" style={{ fontSize: 13 }}><span>{s.name}</span><span className="num">{eur(s.v)}</span></div>)}
                    {c.before > 0 && <span className="tiny">Il mese prima: {eur(c.before)} ({c.total >= c.before ? '+' : '−'}{eur(Math.abs(Math.round(c.total - c.before)))})</span>}
                    {db.budgets[c.catId] > 0 && <span className="tiny">Budget {eur(db.budgets[c.catId])}: usato il {pct(c.total / db.budgets[c.catId])}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {a.rule.length > 0 && (
              <div className="card">
                <div className="between"><h2 className="h2">Regola 50/30/20</h2><span className="tiny">su {eur(Math.round(a.base))}</span></div>
                {a.rule.map((r) => (
                  <div key={r.name} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div className="between" style={{ fontSize: 14 }}><span>{r.name} <span className="tiny">obiettivo {pct(r.target)}</span></span><b className="num" style={{ color: r.name === 'Risparmio' ? (r.pct >= r.target ? 'var(--green)' : 'var(--amber)') : r.pct > r.target ? 'var(--amber)' : 'var(--ink)' }}>{pct(r.pct)} · {eur(Math.round(r.v))}</b></div>
                    <div className="bar" style={{ position: 'relative' }}><span style={{ width: pct(Math.min(1, r.pct)), background: r.color }} /><i style={{ position: 'absolute', left: pct(r.target), top: -2, bottom: -2, width: 2, background: 'var(--ink)', opacity: 0.4 }} /></div>
                  </div>
                ))}
                <span className="tiny">Necessità: spesa, casa, trasporti, salute, lavoro, abbonamenti, animali e imprevisti. Il resto conta come desideri.</span>
              </div>
            )}
            <div className="card">
              <h2 className="h2">Come paghi</h2>
              <div style={{ display: 'flex', height: 12, borderRadius: 12, overflow: 'hidden', gap: 2 }}>
                {a.pay.map((p, i) => <span key={p.name} style={{ flex: p.v, background: ['#CFC6F2', '#C7DEF5', '#F6E7B0', '#C6EBD9', '#FAD4C0'][i % 5] }} />)}
              </div>
              {a.pay.map((p, i) => (
                <div key={p.name} className="between" style={{ fontSize: 14 }}><span className="row" style={{ gap: 8 }}><span className="dot" style={{ background: ['#CFC6F2', '#C7DEF5', '#F6E7B0', '#C6EBD9', '#FAD4C0'][i % 5] }} />{p.name}</span><span className="num"><b>{eur(p.v)}</b> <span className="tiny">{pct(p.pct)}</span></span></div>
              ))}
            </div>
            <Tips title="Spunti del mese" tips={a.tips} />
          </div>
        </div>
      )}
    </>
  );
}

function Donut({ parts, center, sub }: { parts: { v: number; color: string }[]; center: string; sub: string }) {
  const r = 44, c = 2 * Math.PI * r, tot = parts.reduce((a, p) => a + p.v, 0) || 1;
  let acc = 0;
  return (
    <span style={{ position: 'relative', width: 120, height: 120, flex: 'none' }}>
      <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#EFEAF6" strokeWidth="16" />
        {parts.map((p, i) => {
          const len = (p.v / tot) * c;
          const el = <circle key={i} cx="60" cy="60" r={r} fill="none" stroke={p.color} strokeWidth="16" strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-acc} transform="rotate(-90 60 60)" />;
          acc += len;
          return el;
        })}
      </svg>
      <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span className="num" style={{ fontSize: 17, fontWeight: 800 }}>{center}</span><span className="tiny">{sub}</span>
      </span>
    </span>
  );
}

function Line({ a, b, days }: { a: number[]; b: number[]; days: number }) {
  const W = 320, H = 130, P = 6;
  const max = Math.max(1, ...a, ...b);
  const pts = (xs: number[]) => xs.map((v, i) => `${P + (i / Math.max(1, days - 1)) * (W - 2 * P)},${H - P - (v / max) * (H - 2 * P - 14)}`).join(' ');
  const last = a.length ? a[a.length - 1] : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Spese cumulate: ${eur(Math.round(last))} finora`}>
      <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="#ECE7F0" />
      {b.length > 1 && <polyline points={pts(b)} fill="none" stroke="#B8B2C4" strokeWidth="2" strokeDasharray="4 4" strokeLinejoin="round" />}
      {a.length > 1 && <polyline points={pts(a)} fill="none" stroke="#6F5BD3" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {a.length > 0 && <text x={W - P} y={12} textAnchor="end" fontSize="12" fontWeight="700" fill="#2E2A3B">{eur(Math.round(last))}</text>}
    </svg>
  );
}

// ---------------- Anno ----------------

function Anno() {
  const { db } = useStore();
  const txs = useTxs();
  const y = useMemo(() => yearAnalysis(db, txs), [db, txs]);
  const [sel, setSel] = useState(11);
  const s = y.months[sel];
  const p = sel > 0 ? y.months[sel - 1] : null;
  const max = Math.max(1, ...y.months.map((x) => Math.max(x.spent, x.income)));

  if (!y.activeCount) return <div className="card empty">Ancora pochi dati: l’anno si riempie mese dopo mese.</div>;
  return (
    <div className="agrid">
      <div className="card">
        <div className="between"><h2 className="h2">Ultimi 12 mesi</h2><span className="tiny">tocca un mese</span></div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 160, position: 'relative' }}>
          <i style={{ position: 'absolute', left: 0, right: 0, bottom: 18 + (y.avg / max) * 130, borderTop: '1px dashed #B8B2C4' }} />
          {y.months.map((x, i) => (
            <button key={i} onClick={() => setSel(i)} aria-label={x.full} style={{ flex: 1, height: '100%', border: 0, background: 'transparent', padding: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}>
              <span style={{ width: '70%', height: Math.max(2, (x.spent / max) * 130), borderRadius: 6, background: i === sel ? 'var(--primary)' : x.has ? '#CFC6F2' : '#EFEAF6' }} />
              <span style={{ fontSize: 10, fontWeight: i === sel ? 800 : 600, color: i === sel ? 'var(--ink)' : 'var(--muted)' }}>{x.label}</span>
            </button>
          ))}
        </div>
        <span className="tiny">La linea tratteggiata è la tua media: {eur(Math.round(y.avg))} al mese.</span>
      </div>

      <div className="card">
        <h2 className="h2">{s.full}</h2>
        <div className="grid2">
          <Kpi label="Speso" value={eur(Math.round(s.spent))} note={p && p.spent ? `${s.spent >= p.spent ? '+' : '−'}${eur(Math.abs(Math.round(s.spent - p.spent)))} sul mese prima` : ''} bg="#FAD4C0" />
          <Kpi label="Entrate" value={eur(Math.round(s.income))} note="" bg="#C7DEF5" />
          <Kpi label="Rimasto" value={eur(Math.round(s.saved))} note={s.income ? `${pct(Math.max(0, s.saved) / s.income)} delle entrate` : ''} bg="#C6EBD9" />
          <Kpi label="Fisse e variabili" value={`${eur(Math.round(s.fixed))} + ${eur(Math.round(s.variable))}`} note="" bg="#F1EEFC" />
        </div>
      </div>

      <div className="card">
        <h2 className="h2">Per categoria, nell’anno</h2>
        {y.cats.slice(0, 8).map((c) => (
          <div key={c.catId} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div className="between" style={{ fontSize: 14 }}><span className="row" style={{ gap: 8 }}><span className="dot" style={{ background: c.color }} />{c.name}</span><span className="num"><b>{eur(Math.round(c.v))}</b> <span className="tiny">~{eur(Math.round(c.perMonth))}/mese</span></span></div>
            <div className="bar" style={{ height: 6 }}><span style={{ width: pct(c.v / y.cats[0].v), background: c.color }} /></div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card">
          <h2 className="h2">Per trimestre</h2>
          {y.quarters.map((q) => (
            <div key={q.label} className="between" style={{ fontSize: 14 }}><span>{q.label}</span><span className="num"><b>{eur(Math.round(q.spent))}</b> <span className="tiny">su {eur(Math.round(q.income))}</span></span></div>
          ))}
        </div>
        <Tips title="Spunti dell’anno" tips={y.tips} />
      </div>
    </div>
  );
}

function Kpi({ label, value, note, bg }: { label: string; value: string; note: string; bg: string }) {
  return (
    <div style={{ background: bg, borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <span className="tiny" style={{ color: '#4A4458' }}>{label}</span>
      <span className="num" style={{ fontSize: 18, fontWeight: 800 }}>{value}</span>
      {note && <span className="tiny" style={{ color: '#4A4458' }}>{note}</span>}
    </div>
  );
}

// ---------------- Viaggi ----------------

function Viaggi() {
  const { db } = useStore();
  const txs = useTxs();
  const [filter, setFilter] = useState<'tutti' | TripStatus>('tutti');
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<Trip | 'new' | null>(null);
  const order: Record<TripStatus, number> = { programmato: 0, corso: 1, concluso: 2 };
  const all = db.plan.trips.map((t) => { const s = tripStats(db, txs, t); return { t, s, st: tripStatus(t, new Date(), s.list.length > 0) }; })
    .sort((a, b) => order[a.st.status] - order[b.st.status] || (a.st.status === 'programmato' ? a.st.days - b.st.days : (b.s.end || '').localeCompare(a.s.end || '')));
  const shown = all.filter((x) => filter === 'tutti' || x.st.status === filter);
  const total = all.reduce((a, x) => a + x.s.spent, 0);
  const withSpend = all.filter((x) => x.s.spent > 0);
  const voci = new Map<string, number>();
  for (const x of all) for (const v of x.s.voci) voci.set(v.name, (voci.get(v.name) || 0) + v.v);
  const vociList = [...voci.entries()].sort((a, b) => b[1] - a[1]);
  const yearStr = String(new Date().getFullYear());
  const yearOut = txs.filter((t) => t.kind === 'out' && t.date.startsWith(yearStr)).reduce((a, t) => a + t.amount, 0);
  const yearTrips = txs.filter((t) => t.kind === 'out' && t.tripId && t.date.startsWith(yearStr)).reduce((a, t) => a + t.amount, 0);
  const count = (k: TripStatus) => all.filter((x) => x.st.status === k).length;

  return (
    <>
      <div className="card">
        <div className="between" style={{ alignItems: 'flex-end' }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span className="small">Speso in viaggi</span><span className="num" style={{ fontSize: 28, fontWeight: 800 }}>{eur(Math.round(total))}</span></span>
          <button className="btn small" onClick={() => setEdit('new')}>+ Nuovo viaggio</button>
        </div>
        {withSpend.length > 0 && (
          <div style={{ display: 'flex', height: 12, borderRadius: 12, overflow: 'hidden', gap: 3 }}>
            {withSpend.map((x) => <span key={x.t.id} title={x.t.name} style={{ flex: x.s.spent, background: x.t.color }} />)}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, borderTop: '1px solid #F1ECF5', paddingTop: 10 }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}><span className="tiny">Viaggi</span><b className="num" style={{ fontSize: 17 }}>{all.length}</b></span>
          <span style={{ display: 'flex', flexDirection: 'column' }}><span className="tiny">Media a viaggio</span><b className="num" style={{ fontSize: 17 }}>{withSpend.length ? eur(Math.round(total / withSpend.length)) : '—'}</b></span>
          <span style={{ display: 'flex', flexDirection: 'column' }}><span className="tiny">Sul totale {yearStr}</span><b className="num" style={{ fontSize: 17 }}>{yearOut ? pct(yearTrips / yearOut) : '—'}</b></span>
        </div>
      </div>
      <div className="pills">
        {([['tutti', 'Tutti', all.length], ['programmato', 'Programmati', count('programmato')], ['corso', 'In corso', count('corso')], ['concluso', 'Conclusi', count('concluso')]] as const).map(([k, l, n]) => (
          <button key={k} className={`pill ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}{n ? ` · ${n}` : ''}</button>
        ))}
      </div>
      {shown.length === 0 && <div className="card empty">{all.length ? 'Nessun viaggio qui.' : 'Crea un viaggio, poi quando aggiungi una spesa scegli il viaggio: qui vedi quanto ti è costato, voce per voce.'}</div>}
      <div className="agrid">
        {shown.map(({ t, s, st }) => {
          const isOpen = open === t.id;
          const range = tripRange(t.start || s.start, t.end || s.end);
          const nights = s.days > 1 ? `${s.days - 1} ${s.days - 1 === 1 ? 'notte' : 'notti'}` : '';
          const g = db.plan.piggies.find((x) => x.id === t.piggyId);
          const gi = g ? piggyInfo(g, db.settings.payDay) : null;
          const badge = { programmato: ['#F1EEFC', 'var(--primary)'], corso: ['#C6EBD9', '#1F5A42'], concluso: ['#EFEAF6', 'var(--muted)'] }[st.status];
          return (
            <div key={t.id} className="card" style={{ gap: 10 }}>
              <button onClick={() => setOpen(isOpen ? null : t.id)} style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="between" style={{ width: '100%', alignItems: 'flex-start' }}>
                  <span className="row" style={{ gap: 10, alignItems: 'flex-start', minWidth: 0 }}>
                    <span style={{ width: 14, height: 14, borderRadius: 4, background: t.color, marginTop: 5, flex: 'none' }} />
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                      <b style={{ fontSize: 17 }}>{t.name}</b>
                      <span className="small">{[range, nights].filter(Boolean).join(' · ') || 'date da definire'}</span>
                    </span>
                  </span>
                  <span className="row" style={{ gap: 6 }}><span className="num" style={{ fontSize: 18, fontWeight: 800 }}>{eur(Math.round(s.spent))}</span><span style={{ color: 'var(--muted)', transform: isOpen ? 'rotate(90deg)' : 'rotate(-90deg)', display: 'inline-flex' }}><Icon name="back" size={16} /></span></span>
                </span>
                <span style={{ alignSelf: 'flex-start', fontSize: 12, fontWeight: 700, background: badge[0], color: badge[1], borderRadius: 999, padding: '4px 10px' }}>{st.label}</span>
                {t.budget > 0 && <span className="bar" style={{ height: 8, width: '100%' }}><span style={{ width: pct(Math.min(1, (st.status === 'programmato' && gi ? gi.saldo : s.spent) / t.budget)), background: s.spent > t.budget ? '#EE9C9C' : t.color }} /></span>}
                {st.status === 'programmato' ? (
                  <span className="between" style={{ fontSize: 14, width: '100%' }}>
                    <span className="small">{gi ? `${eur(gi.saldo)} da parte su ${eur(t.budget || g!.target)}` : t.budget ? `Budget ${eur(t.budget)}` : 'Senza budget'}</span>
                    {gi && <span style={{ fontWeight: 700, color: gi.left <= 0 ? 'var(--green)' : 'var(--primary)' }}>{gi.left <= 0 ? 'Soldi pronti' : `mancano ${eur(gi.left)}`}</span>}
                  </span>
                ) : (
                  <span className="between" style={{ fontSize: 14, width: '100%' }}>
                    <span className="small">{t.budget > 0 ? `${eur(Math.round(s.spent))} su ${eur(t.budget)} di budget` : s.days ? `${eur(Math.round(s.perDay))} al giorno` : 'Senza budget'}</span>
                    {t.budget > 0 && <span style={{ fontWeight: 700, color: s.left >= 0 ? 'var(--green)' : 'var(--red)' }}>{s.left >= 0 ? `${eur(Math.round(s.left))} sotto il budget` : `${eur(Math.round(-s.left))} oltre il budget`}</span>}
                  </span>
                )}
                {gi && st.status !== 'programmato' && <span style={{ fontSize: 13, background: g!.color, borderRadius: 10, padding: '6px 10px', alignSelf: 'flex-start' }}>Salvadanaio: {eur(gi.saldo)} da parte{s.spent > 0 ? ` · copre il ${Math.min(100, Math.round((gi.saldo / s.spent) * 100))}% delle spese` : ''}</span>}
              </button>
              {isOpen && (
                <>
                  {s.list.length === 0 && <span className="small">{st.status === 'programmato' ? 'Quando parti, scegli il viaggio in Nuova spesa: qui vedrai le spese voce per voce.' : 'Ancora nessuna spesa collegata.'}</span>}
                  {s.days > 0 && s.list.length > 0 && <span className="small">{eur(Math.round(s.perDay))} al giorno in media</span>}
                  {s.voci.map((v) => (
                    <div key={v.name} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div className="between" style={{ fontSize: 13 }}><span>{v.name}</span><span className="num"><b>{eur(v.v)}</b> <span className="tiny">{pct(v.pct)}</span></span></div>
                      <div className="bar" style={{ height: 5 }}><span style={{ width: pct(v.pct), background: t.color }} /></div>
                    </div>
                  ))}
                  {s.list.slice(0, 6).map((x) => (
                    <div key={x.id} className="between" style={{ fontSize: 13 }}><span>{x.note || x.sub || 'Spesa'} <span className="tiny">· {dayLabel(x.date)}</span></span><span className="num">{eur(x.amount)}</span></div>
                  ))}
                  {s.list.length > 6 && <span className="tiny">e altre {s.list.length - 6} spese</span>}
                  <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit(t)}>Modifica viaggio</button>
                </>
              )}
            </div>
          );
        })}
      </div>
      {vociList.length > 0 && (
        <div className="card">
          <h2 className="h2">Per voce, tutti i viaggi</h2>
          {vociList.map(([n, v]) => <div key={n} className="between" style={{ fontSize: 14 }}><span>{n}</span><span className="num"><b>{eur(Math.round(v))}</b> <span className="tiny">{pct(v / total)}</span></span></div>)}
        </div>
      )}
      <Tips title="Spunti dei viaggi" tips={tripTips(db, txs)} />
      {edit && <TripForm trip={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function TripForm({ trip, onClose }: { trip?: Trip; onClose: () => void }) {
  const store = useStore();
  const { db, setPlan } = store;
  const [name, setName] = useState(trip?.name || '');
  const [budget, setBudget] = useState(trip?.budget ? String(trip.budget) : '');
  const [start, setStart] = useState(trip?.start || '');
  const [end, setEnd] = useState(trip?.end || '');
  const [color, setColor] = useState(trip?.color || PASTELS[db.plan.trips.length % PASTELS.length]);
  const [done, setDone] = useState(trip?.done || false);
  const [piggyId, setPiggyId] = useState(trip?.piggyId || '');
  const [autoTag, setAutoTag] = useState(trip?.autoTag !== false);
  const { updateTx } = store;
  const past = untaggedInRange(db.transactions, start, end);
  const [takePast, setTakePast] = useState(true);
  const freePiggies = db.plan.piggies.filter((g) => !db.plan.trips.some((x) => x.piggyId === g.id && x.id !== trip?.id));
  const [sure, setSure] = useState(false);
  const b = parseAmount(budget);
  const save = () => {
    const pg = db.plan.piggies.find((g) => g.id === piggyId);
    const t: Trip = { id: trip?.id || uid(), name: name.trim(), budget: Number.isFinite(b) && b > 0 ? b : pg ? pg.target : 0, start: start || undefined, end: end || undefined, color, done, createdAt: trip?.createdAt || new Date().toISOString(), piggyId: piggyId || undefined, autoTag };
    setPlan((p) => ({
      ...p,
      trips: trip ? p.trips.map((x) => (x.id === t.id ? t : x)) : [...p.trips, t],
      // budget del viaggio e obiettivo del salvadanaio collegato restano uguali
      piggies: t.piggyId && t.budget > 0 ? p.piggies.map((g) => (g.id === t.piggyId ? { ...g, target: t.budget } : g)) : p.piggies,
    }));
    // le spese già segnate in quei giorni entrano nel viaggio
    if (autoTag && takePast) for (const x of past) updateTx(x.id, { tripId: t.id });
    onClose();
  };
  return (
    <Sheet label="Viaggio" onClose={onClose}>
      <div className="between"><h2 className="h1" style={{ fontSize: 22 }}>{trip ? 'Modifica viaggio' : 'Nuovo viaggio'}</h2><button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button></div>
      <div className="card">
        <label className="label">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Lanzarote" /></label>
        <label className="label">Budget (facoltativo)<input className="input num" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="€" /></label>
        <div className="grid2">
          <label className="label">Dal<input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="label">Al<input className="input" type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        {freePiggies.length > 0 && (
          <label className="label">Salvadanaio collegato
            <select className="input" value={piggyId} onChange={(e) => { const v = e.target.value; setPiggyId(v); const g = db.plan.piggies.find((x) => x.id === v); if (g && !budget.trim()) setBudget(String(g.target)); }}>
              <option value="">Nessuno</option>
              {freePiggies.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
        )}
        {start && end && (
          <div className="between" style={{ gap: 12 }}>
            <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 14, fontWeight: 600 }}>Spese automatiche nel viaggio</span><span className="tiny">Quello che spendi in quei giorni finisce da solo qui</span></span>
            <Switch on={autoTag} onClick={() => setAutoTag(!autoTag)} label="Spese automatiche nel viaggio" />
          </div>
        )}
        {start && end && autoTag && past.length > 0 && (
          <div className="between" style={{ gap: 12 }}>
            <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 14, fontWeight: 600 }}>Aggiungi le spese già segnate</span><span className="tiny">{past.length === 1 ? '1 spesa' : `${past.length} spese`} di quei giorni, per {eur(past.reduce((a, x) => a + x.amount, 0))}</span></span>
            <Switch on={takePast} onClick={() => setTakePast(!takePast)} label="Aggiungi le spese già segnate" />
          </div>
        )}
        {piggyId && <span className="tiny">Budget del viaggio e obiettivo del salvadanaio restano uguali: se cambi uno, si aggiorna anche l’altro.{!budget.trim() ? ' Senza budget uso l’obiettivo del salvadanaio.' : ''}</span>}
        <span style={{ fontSize: 13, fontWeight: 600 }}>Colore</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {PASTELS.map((c) => <button key={c} aria-label="Colore" onClick={() => setColor(c)} style={{ width: 34, height: 34, borderRadius: '50%', background: c, border: color === c ? '3px solid var(--ink)' : '1px solid var(--line)' }} />)}
        </div>
        {trip && <div className="between"><span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 14, fontWeight: 600 }}>Viaggio concluso</span><span className="tiny">Non lo propongo più in Nuova spesa</span></span><Switch on={done} onClick={() => setDone(!done)} label="Viaggio concluso" /></div>}
      </div>
      <button className="btn" disabled={!name.trim()} onClick={save}>Salva</button>
      {trip && (sure
        ? <div className="row"><button className="btn ghost small" onClick={() => setSure(false)}>Annulla</button><button className="btn small" style={{ background: 'var(--red)' }} onClick={() => { setPlan((p) => ({ ...p, trips: p.trips.filter((x) => x.id !== trip.id) })); onClose(); }}>Elimina il viaggio</button></div>
        : <button className="link" style={{ color: 'var(--red)', alignSelf: 'center' }} onClick={() => setSure(true)}>Elimina viaggio (le spese restano)</button>)}
    </Sheet>
  );
}

