import { useMemo, useState } from 'react';
import { summarize } from '../calc';
import { dayLabel, eur, type Tx } from '../model';
import { useStore, useTxs } from '../store';
import { Icon } from '../ui';

// La Home: quanto resta, dove spendi, ultimi movimenti.

export default function Home({ onAdd, onOpen, onAll }: { onAdd: () => void; onOpen: (t: Tx) => void; onAll: () => void }) {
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
