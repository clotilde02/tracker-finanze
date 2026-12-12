import { useMemo, useState } from 'react';
import { accountsNow, averages, summarize } from '../calc';
import { dayLabel, eur, parseAmount, uid, type Tx } from '../model';
import { useStore, useTxs } from '../store';
import { Icon, Sheet } from '../ui';
import { dateLabel, eventInfo, fixedDue, moveSummary, nextPayday } from '../plan';
import { parseInbox } from '../inbox';
import { emptyDays, reviewWindow } from './Revisione';
import { iso as isoDate } from '../model';

// La Home: quanto resta, dove spendi, ultimi movimenti.

export default function Home({ onAdd, onOpen, onAll, onPlan, onConfirm, onReview }: { onReview: () => void; onAdd: () => void; onOpen: (t: Tx) => void; onAll: () => void; onPlan: () => void; onConfirm: (tx: Partial<Tx>, issue: number) => void }) {
  const { db } = useStore();
  const txs = useTxs();
  const [offset, setOffset] = useState(0);
  const [daily, setDaily] = useState(false);
  const m = useMemo(() => summarize(db, txs, new Date(), offset), [db, txs, offset]);
  const catOf = (id: string) => db.categories.find((c) => c.id === id);
  const current = offset === 0;
  const total = m.byCat.reduce((a, c) => a + c.total, 0);
  const firstName = db.settings.name.split(' ')[0];

  return (
    <>
      <div className="between">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {firstName && <span className="small">Ciao {firstName}</span>}
          <div className="row" style={{ gap: 6 }}>
            <button className="link" aria-label="Mese precedente" onClick={() => setOffset(offset - 1)} style={{ color: 'var(--ink)' }}><Icon name="back" size={18} /></button>
            <h1 className="h1">{m.period.label}</h1>
            <button className="link" aria-label="Mese successivo" disabled={current} onClick={() => setOffset(offset + 1)} style={{ color: current ? 'var(--line)' : 'var(--ink)', transform: 'scaleX(-1)' }}><Icon name="back" size={18} /></button>
          </div>
        </div>
      </div>

      {current && <ReviewBanner onReview={onReview} />}
      {current && <Inbox onConfirm={onConfirm} />}

      <button className="card" onClick={() => current && setDaily(!daily)} style={{ textAlign: 'left', cursor: current ? 'pointer' : 'default', flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ring pct={m.freePct} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span className="small">{current ? (daily ? 'Puoi spendere oggi' : 'Disponibile fino al ' + m.period.end.getDate()) : 'Avanzato a fine mese'}</span>
          <span className="num" style={{ fontSize: 36, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.1, color: m.available < 0 ? 'var(--red)' : 'var(--ink)' }}>
            {eur(current && daily ? Math.floor(m.perDay) : m.available)}
          </span>
          {current && <span style={{ fontSize: 14 }}>{daily ? `per ${m.period.daysLeft} giorni · tocca per il mese` : `circa ${eur(Math.floor(m.perDay))} al giorno · ${m.period.daysLeft} giorni`}</span>}
          {m.saved > 0 && <span className="tiny">già tolti {eur(m.saved)} messi sul conto risparmio</span>}
        </span>
      </button>

      <div className="grid2">
        <div className="card" style={{ background: '#FAD4C0', border: 0, gap: 4 }}>
          <span style={{ fontSize: 13, color: '#6B3A1F' }}>Speso</span>
          <span className="num" style={{ fontSize: 24, fontWeight: 800 }}>{eur(m.spent)}</span>
        </div>
        <div className="card" style={{ background: '#C7DEF5', border: 0, gap: 4 }}>
          <span style={{ fontSize: 13, color: '#24476B' }}>Entrate</span>
          <span className="num" style={{ fontSize: 24, fontWeight: 800 }}>{eur(m.income)}</span>
        </div>
      </div>

      {current && <Accounts />}

      <div className="card">
        <div className="between"><h2 className="h2">Dove spendi</h2><span className="small">{eur(total)}</span></div>
        {m.byCat.length === 0 ? <span className="small">Ancora nessuna spesa in questo mese.</span> : (
          <>
            <div style={{ display: 'flex', height: 10, borderRadius: 10, overflow: 'hidden', gap: 2 }}>
              {m.byCat.map((c) => <span key={c.catId} style={{ flex: c.total, background: catOf(c.catId)?.color || '#ddd' }} />)}
            </div>
            {m.byCat.slice(0, 5).map((c) => (
              <div key={c.catId} className="between" style={{ fontSize: 14 }}>
                <span className="row" style={{ gap: 8 }}><span className="dot" style={{ background: catOf(c.catId)?.color }} />{catOf(c.catId)?.name || 'Altro'}</span>
                <span className="row num" style={{ gap: 12 }}><b>{eur(c.total)}</b><span className="small" style={{ width: 36, textAlign: 'right' }}>{Math.round((c.total / total) * 100)}%</span></span>
              </div>
            ))}
          </>
        )}
      </div>


      {current && <Averages m={m} />}

      {current && <Upcoming onPlan={onPlan} spentOf={(id) => m.byCat.find((x) => x.catId === id)?.total || 0} />}
      <div className="card">
        <div className="between"><h2 className="h2">Ultimi movimenti</h2>{m.txs.length > 0 && <button className="link" onClick={onAll}>Tutti</button>}</div>
        {m.txs.length === 0 ? (
          <div className="empty">
            <span>Qui compariranno le tue spese.</span>
            {current && <button className="btn small" onClick={onAdd}>Aggiungi la prima spesa</button>}
          </div>
        ) : m.txs.slice(0, 5).map((t) => <TxRow key={t.id} t={t} onClick={() => onOpen(t)} />)}
      </div>
    </>
  );
}

export function TxRow({ t, onClick }: { t: Tx; onClick: () => void }) {
  const { db } = useStore();
  const c = db.categories.find((x) => x.id === t.catId);
  return (
    <button onClick={onClick} className="row" style={{ border: 0, background: 'transparent', padding: '4px 0', textAlign: 'left', width: '100%' }}>
      <span className="tile" style={{ background: c?.color || '#eee' }} />
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.note || t.sub || c?.name}</span>
        <span className="tiny">{dayLabel(t.date)} · {c?.name}{t.sub && t.note ? ' · ' + t.sub : ''}{t.method ? ' · ' + t.method : ''}</span>
      </span>
      <span className="num" style={{ fontSize: 15, fontWeight: 700, color: t.kind === 'in' ? 'var(--green)' : 'var(--ink)' }}>{eur(t.kind === 'in' ? t.amount : -t.amount, { sign: t.kind === 'in' })}</span>
    </button>
  );
}

function Upcoming({ onPlan, spentOf }: { onPlan: () => void; spentOf: (id: string) => number }) {
  const { db } = useStore();
  const pd = db.settings.payDay;
  const budgets = db.categories.filter((c) => c.kind === 'out' && db.budgets[c.id] > 0)
    .map((c) => ({ c, lim: db.budgets[c.id], sp: spentOf(c.id) })).sort((a, b) => b.sp / b.lim - a.sp / a.lim).slice(0, 3);
  const items: { key: string; when: Date; title: string; note: string; color: string }[] = [];
  for (const f of db.plan.fixed) { if (!f.active) continue; const { due, paid } = fixedDue(f, pd); if (!paid) items.push({ key: f.id, when: due, title: f.name, note: `spesa fissa · ${eur(f.amount)}`, color: '#C7DEF5' }); }
  for (const e of db.plan.events) { const i = eventInfo(e, pd); if (i.days <= 45) items.push({ key: e.id, when: i.next, title: e.name, note: i.left <= 0 ? 'regalo pronto' : `accantonati ${eur(i.saldo)} su ${eur(e.budget)}`, color: e.color }); }
  const mv = moveSummary(db);
  if (!mv.done && mv.total > 0) items.push({ key: 'move', when: new Date(), title: 'Sposta sul conto risparmio', note: `${eur(mv.total)} da spostare`, color: '#CFC6F2' });
  else if (mv.total > 0 || db.plan.piggies.length) items.push({ key: 'move', when: nextPayday(pd), title: 'Spostamento sul conto risparmio', note: 'con lo stipendio', color: '#CFC6F2' });
  items.sort((a, b) => a.when.getTime() - b.when.getTime());
  if (!budgets.length && !items.length) return null;
  return (
    <>
      {budgets.length > 0 && (
        <div className="card">
          <div className="between"><h2 className="h2">Budget</h2><button className="link" onClick={onPlan}>Tutti</button></div>
          {budgets.map(({ c, lim, sp }) => {
            const p = sp / lim;
            return (
              <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="between" style={{ fontSize: 14 }}><span>{c.name}</span><span className="num" style={{ color: p >= 0.8 ? 'var(--amber)' : 'var(--muted)', fontWeight: 600 }}>{eur(sp)} / {eur(lim)}</span></div>
                <div className="bar"><span style={{ width: `${Math.min(100, p * 100)}%`, background: p >= 1 ? '#EE9C9C' : p >= 0.8 ? '#F2B880' : c.color }} /></div>
              </div>
            );
          })}
        </div>
      )}
      {items.length > 0 && (
        <div className="card">
          <div className="between"><h2 className="h2">In arrivo</h2><button className="link" onClick={onPlan}>Pianifica</button></div>
          {items.slice(0, 4).map((x) => (
            <div key={x.key} className="row">
              <span className="tile" style={{ background: x.color, flexDirection: 'column', lineHeight: 1.1 }}>{x.when.getDate()}<span style={{ fontSize: 10, fontWeight: 600 }}>{dateLabel(x.when).split(' ')[1].slice(0, 3).toUpperCase()}</span></span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 15, fontWeight: 600 }}>{x.title}</span><span className="tiny">{x.note}</span></span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Averages({ m }: { m: ReturnType<typeof summarize> }) {
  const { db } = useStore();
  const a = averages(db, m);
  const margin = a.budgetTot ? a.budgetTot - a.forecast : null;
  const boxes: [string, string, string][] = [
    ['Media al giorno', eur(Math.round(a.perDay * 100) / 100), `${eur(Math.round(a.spentVar))} in ${a.elapsed} ${a.elapsed === 1 ? 'giorno' : 'giorni'}`],
    ['Previsione a fine mese', eur(Math.round(a.forecast)), a.budgetTot ? `su ${eur(a.budgetTot)} di budget` : 'spese variabili'],
    ['Giorni rimasti', String(m.period.daysLeft), `circa ${eur(Math.floor(m.perDay))} al giorno`],
  ];
  return (
    <div className="card">
      <h2 className="h2">Medie e previsioni</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {boxes.map(([k, v, n]) => (
          <div key={k} style={{ background: 'var(--soft)', borderRadius: 14, padding: '10px 10px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span className="tiny" style={{ lineHeight: 1.25 }}>{k}</span>
            <span className="num" style={{ fontSize: 18, fontWeight: 800 }}>{v}</span>
            <span className="tiny" style={{ lineHeight: 1.25 }}>{n}</span>
          </div>
        ))}
      </div>
      <span style={{ fontSize: 14, color: '#4A4458' }}>
        {a.spentVar === 0 ? 'Le medie partono dalla prima spesa che segni.'
          : margin === null ? `Al ritmo di oggi spendi circa ${eur(Math.round(a.forecast))} di variabili entro il ${m.period.end.getDate()}.`
          : margin >= 0 ? `Al ritmo di oggi chiudi con circa ${eur(Math.round(margin))} di margine sul budget.`
          : `Al ritmo di oggi sfori il budget di circa ${eur(Math.round(-margin))}: rallenta un po’.`}
      </span>
    </div>
  );
}

function Accounts() {
  const { db, setSettings } = useStore();
  const txs = useTxs();
  const acc = accountsNow(db, txs);
  const [edit, setEdit] = useState(false);
  const [check, setCheck] = useState(false);
  const [bank, setBank] = useState('');
  const b = parseAmount(bank);
  const diff = acc && Number.isFinite(b) ? Math.round((b - acc.corrente) * 100) / 100 : null;

  if (!acc) return (
    <>
      <button className="card" onClick={() => setEdit(true)} style={{ textAlign: 'left', borderStyle: 'dashed' }}>
        <span className="h2">I tuoi conti</span>
        <span className="small">Scrivi quanto hai sul conto corrente e sul conto risparmio: da lì li aggiorno io a ogni movimento.</span>
        <span className="link" style={{ margin: 0, padding: 0 }}>Imposta i saldi</span>
      </button>
      {edit && <AccountsForm onClose={() => setEdit(false)} />}
    </>
  );
  return (
    <div className="card">
      <div className="between"><h2 className="h2">I tuoi conti</h2><button className="link" onClick={() => { setCheck(!check); setBank(''); }}>{check ? 'Chiudi' : 'Controlla con la banca'}</button></div>
      <div className="grid2">
        <button onClick={() => setEdit(true)} style={{ background: 'var(--soft)', border: 0, borderRadius: 14, padding: '10px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="tiny">{acc.names.corrente}</span><span className="num" style={{ fontSize: 20, fontWeight: 800 }}>{eur(acc.corrente)}</span>
        </button>
        <button onClick={() => setEdit(true)} style={{ background: '#C6EBD9', border: 0, borderRadius: 14, padding: '10px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="tiny" style={{ color: '#1F5A42' }}>{acc.names.risparmio}</span><span className="num" style={{ fontSize: 20, fontWeight: 800 }}>{eur(acc.risparmio)}</span>
        </button>
        {acc.extra.map((x) => (
          <button key={x.id} onClick={() => setEdit(true)} style={{ background: '#F1EEFC', border: 0, borderRadius: 14, padding: '10px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="tiny">{x.name}</span><span className="num" style={{ fontSize: 20, fontWeight: 800 }}>{eur(x.balance)}</span>
          </button>
        ))}
      </div>
      <div className="between"><span className="small">In tutto <b className="num" style={{ color: 'var(--ink)' }}>{eur(acc.total)}</b></span><button className="link" onClick={() => setEdit(true)}>Modifica</button></div>
      {check && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #F1ECF5', paddingTop: 10 }}>
          <input className="input num" inputMode="decimal" placeholder="Saldo del conto corrente in banca" value={bank} onChange={(e) => setBank(e.target.value)} aria-label="Saldo in banca" />
          {diff !== null && (
            <span style={{ fontSize: 14, fontWeight: 600, color: diff === 0 ? 'var(--green)' : 'var(--amber)' }}>
              {diff === 0 ? 'Tutto torna: i conti coincidono.' : diff < 0 ? `In banca hai ${eur(-diff)} in meno: forse c’è una spesa non segnata.` : `In banca hai ${eur(diff)} in più: forse c’è un’entrata non segnata.`}
            </span>
          )}
          {diff !== null && diff !== 0 && (
            <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => { setSettings({ accounts: { corrente: b, risparmio: acc.risparmio, at: new Date().toISOString() } }); setCheck(false); }}>Usa il saldo della banca</button>
          )}
        </div>
      )}
      {edit && <AccountsForm onClose={() => setEdit(false)} current={acc} />}
    </div>
  );
}

function AccountsForm({ onClose, current }: { onClose: () => void; current?: { corrente: number; risparmio: number; names: { corrente: string; risparmio: string }; extra: { id: string; name: string; balance: number }[] } }) {
  const { setSettings } = useStore();
  const fmt = (v: number) => String(v).replace('.', ',');
  const [n1, setN1] = useState(current?.names.corrente || 'Conto corrente');
  const [n2, setN2] = useState(current?.names.risparmio || 'Conto risparmio');
  const [c, setC] = useState(current ? fmt(current.corrente) : '');
  const [r, setR] = useState(current ? fmt(current.risparmio) : '');
  const [extra, setExtra] = useState((current?.extra || []).map((x) => ({ ...x, v: fmt(x.balance) })));
  const cv = parseAmount(c), rv = parseAmount(r);
  const ok = Number.isFinite(cv) && (Number.isFinite(rv) || !r.trim()) && extra.every((x) => x.name.trim() && Number.isFinite(parseAmount(x.v)));
  const save = () => {
    setSettings({ accounts: {
      corrente: cv, risparmio: Number.isFinite(rv) ? rv : 0, at: new Date().toISOString(),
      names: { corrente: n1.trim() || 'Conto corrente', risparmio: n2.trim() || 'Conto risparmio' },
      extra: extra.map((x) => ({ id: x.id, name: x.name.trim(), balance: parseAmount(x.v) })),
    } });
    onClose();
  };
  const pair = (name: string, setName: (v: string) => void, val: string, setVal: (v: string) => void, ph: string, extraBtn?: React.ReactNode) => (
    <div className="row" style={{ alignItems: 'flex-end' }}>
      <label className="label" style={{ flex: 1.3 }}>Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="label" style={{ flex: 1 }}>Saldo oggi<input className="input num" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder={ph} /></label>
      {extraBtn}
    </div>
  );
  return (
    <Sheet label="Saldi dei conti" onClose={onClose}>
      <div className="between"><h2 className="h1" style={{ fontSize: 22 }}>I tuoi conti</h2><button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button></div>
      <div className="card">
        <span className="tiny" style={{ fontWeight: 700 }}>Dove arrivano stipendio e spese</span>
        {pair(n1, setN1, c, setC, 'Es. 1.240')}
        <span className="tiny" style={{ fontWeight: 700, paddingTop: 6 }}>Dove sposti i risparmi del mese</span>
        {pair(n2, setN2, r, setR, 'Es. 2.380')}
        {extra.length > 0 && <span className="tiny" style={{ fontWeight: 700, paddingTop: 6 }}>Altri conti (li aggiorni tu)</span>}
        {extra.map((x, i) => (
          <div key={x.id}>{pair(x.name, (v) => setExtra(extra.map((y, k) => (k === i ? { ...y, name: v } : y))), x.v, (v) => setExtra(extra.map((y, k) => (k === i ? { ...y, v } : y))), '€',
            <button className="link" aria-label={`Togli ${x.name}`} onClick={() => setExtra(extra.filter((_, k) => k !== i))} style={{ color: 'var(--red)', marginBottom: 2 }}><Icon name="trash" size={18} /></button>)}</div>
        ))}
        <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setExtra([...extra, { id: uid(), name: '', balance: 0, v: '' }])}>+ Aggiungi un conto (PayPal, contanti, carta prepagata…)</button>
        <span className="tiny">Da adesso aggiorno io il primo con spese ed entrate, e sposto sul secondo i risparmi del mese.</span>
      </div>
      <button className="btn" disabled={!ok} onClick={save}>Salva</button>
    </Sheet>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 40, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  const color = p < 0.15 ? '#E58C8C' : p < 0.35 ? '#F2B880' : 'var(--primary)';
  return (
    <span style={{ position: 'relative', width: 96, height: 96, flex: 'none' }} aria-label={`${Math.round(p * 100)}% ancora libero`}>
      <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="48" cy="48" r={r} fill="none" stroke="#EFEAF6" strokeWidth="10" />
        <circle cx="48" cy="48" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 48 48)" />
      </svg>
      <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span className="num" style={{ fontSize: 18, fontWeight: 800 }}>{Math.round(p * 100)}%</span>
        <span className="tiny" style={{ fontSize: 10 }}>libero</span>
      </span>
    </span>
  );
}

function Inbox({ onConfirm }: { onConfirm: (tx: Partial<Tx>, issue: number) => void }) {
  // Pagamenti arrivati da Apple Pay che aspettano la categoria.
  const { inbox, resolveInbox, db } = useStore();
  const txs = useTxs();
  const items = useMemo(() => inbox.map((i) => parseInbox(i, txs)), [inbox, txs]);
  if (!items.length) return null;
  return (
    <div className="card" style={{ background: 'var(--primary-soft)', border: 0 }}>
      <div className="between"><h2 className="h2">Da confermare</h2><span className="num" style={{ background: '#fff', borderRadius: 999, minWidth: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 }}>{items.length}</span></div>
      <span className="tiny">Pagamenti con Apple Pay: scegli la categoria e sono salvati.</span>
      {items.map((it) => {
        const c = it.guess && db.categories.find((x) => x.id === it.guess!.catId);
        const dup = txs.some((t) => t.kind === 'out' && t.date === it.date && Math.abs(t.amount - it.amount) < 0.005 && t.source !== 'applepay');
        return (
          <div key={it.number} style={{ background: '#fff', borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="row" style={{ gap: 10 }}>
              <span className="tile" style={{ background: c?.color || 'var(--lilac)', width: 38, height: 38, flex: 'none' }}><Icon name="card" size={18} color="#2E2A3B" /></span>
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                <span style={{ fontWeight: 700, fontSize: 15, overflowWrap: 'anywhere' }}>{it.merchant}</span>
                <span className="tiny">{dayLabel(it.date)}{it.card ? ' · ' + it.card : ''}</span>
              </span>
              <span className="num" style={{ fontWeight: 800, fontSize: 17, color: 'var(--red)', flex: 'none' }}>{it.amount ? eur(-it.amount) : ''}</span>
            </div>
            <div className="between" style={{ gap: 8 }}>
              <span className="tiny">{dup ? 'Forse l’hai già segnata' : c ? 'Di solito: ' + c.name : ''}</span>
              <span className="row" style={{ gap: 14 }}>
                <button className="link" style={{ fontSize: 14 }} onClick={() => void resolveInbox(it.number)}>Ignora</button>
                <button className="btn small" style={{ padding: '6px 16px', minHeight: 34 }} onClick={() => onConfirm({ kind: 'out', amount: it.amount || undefined, method: 'Apple Pay', note: it.merchant, date: it.date, catId: it.guess?.catId, sub: it.guess?.sub, source: 'applepay' }, it.number)}>Conferma</button>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReviewBanner({ onReview }: { onReview: () => void }) {
  // la domenica e il lunedì propone la revisione, se non l'hai già fatta
  const { db, inbox } = useStore();
  const txs = useTxs();
  const today = new Date();
  const wd = today.getDay();
  const win = reviewWindow(today);
  const done = db.settings.lastReview && db.settings.lastReview >= isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2));
  const since = db.settings.startPeriod?.at || '';
  const empty = useMemo(() => emptyDays(txs, since, today).length, [txs, since]); // eslint-disable-line react-hooks/exhaustive-deps
  if ((wd !== 0 && wd !== 1) || done || !since || since > isoDate(win.start)) return null;
  const bits = [inbox.length ? `${inbox.length} da confermare` : '', empty ? `${empty} ${empty === 1 ? 'giorno vuoto' : 'giorni vuoti'}` : ''].filter(Boolean).join(', ');
  return (
    <button onClick={onReview} className="row" style={{ background: '#E5D1F0', border: 0, borderRadius: 16, padding: '12px 14px', gap: 10, textAlign: 'left', color: 'var(--ink)' }}>
      <span style={{ width: 34, height: 34, borderRadius: 11, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon name="check" size={18} /></span>
      <span style={{ flex: 1, fontSize: 14 }}><b>Revisione della settimana</b> pronta · 1 minuto{bits ? <span className="tiny" style={{ display: 'block' }}>{bits}</span> : null}</span>
      <span style={{ transform: 'scaleX(-1)', display: 'flex' }}><Icon name="back" size={16} /></span>
    </button>
  );
}
