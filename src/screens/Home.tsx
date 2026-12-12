import { useMemo, useState } from 'react';
import { summarize } from '../calc';
import { dayLabel, eur, type Tx } from '../model';
import { useStore, useTxs } from '../store';
import { Icon } from '../ui';
import { dateLabel, eventInfo, fixedDue, moveSummary, nextPayday } from '../plan';

// La Home: quanto resta, dove spendi, ultimi movimenti.

export default function Home({ onAdd, onOpen, onAll, onPlan }: { onAdd: () => void; onOpen: (t: Tx) => void; onAll: () => void; onPlan: () => void }) {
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

      <button className="card" onClick={() => current && setDaily(!daily)} style={{ textAlign: 'left', cursor: current ? 'pointer' : 'default' }}>
        <span className="small">{current ? (daily ? 'Puoi spendere oggi' : 'Disponibile fino al ' + m.period.end.getDate()) : 'Avanzato a fine mese'}</span>
        <span className="num" style={{ fontSize: 38, fontWeight: 800, letterSpacing: -0.5, color: m.available < 0 ? 'var(--red)' : 'var(--ink)' }}>
          {eur(current && daily ? Math.floor(m.perDay) : m.available)}
        </span>
        {current && <span style={{ fontSize: 14 }}>{daily ? `per ${m.period.daysLeft} giorni · tocca per il mese` : `circa ${eur(Math.floor(m.perDay))} al giorno · ${m.period.daysLeft} giorni`}</span>}
        {m.saved > 0 && <span className="tiny">già tolti {eur(m.saved)} messi sul conto risparmio</span>}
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
