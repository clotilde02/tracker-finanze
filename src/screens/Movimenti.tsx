import { useMemo, useState } from 'react';
import { dayLabel, eur, inPeriod, periodFor, type Tx } from '../model';
import { useStore, useTxs } from '../store';
import { Icon } from '../ui';
import { TxRow } from './Home';

// Tutti i movimenti, con ricerca (anche per importo) e filtri.

export default function Movimenti({ onOpen }: { onOpen: (t: Tx) => void }) {
  const { db } = useStore();
  const txs = useTxs();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'all' | 'out' | 'in'>('all');
  const [month, setMonth] = useState<number | 'all'>(0);

  const p = month === 'all' ? null : periodFor(new Date(), db.settings.payDay, month);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return txs.filter((t) => {
      if (type !== 'all' && t.kind !== type) return false;
      if (p && !inPeriod(t, p)) return false;
      if (!s) return true;
      const c = db.categories.find((x) => x.id === t.catId)?.name || '';
      const hay = `${t.note || ''} ${t.sub || ''} ${c} ${t.method || ''} ${t.amount.toFixed(2).replace('.', ',')} ${dayLabel(t.date)}`.toLowerCase();
      return hay.includes(s);
    });
  }, [txs, q, type, p?.start.getTime(), db.categories]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g: { day: string; items: Tx[] }[] = [];
    for (const t of list) { const last = g[g.length - 1]; if (last && last.day === t.date) last.items.push(t); else g.push({ day: t.date, items: [t] }); }
    return g;
  }, [list]);
  const sum = list.reduce((a, t) => a + (t.kind === 'in' ? t.amount : -t.amount), 0);
  const monthLabel = month === 'all' ? 'Tutti i mesi' : periodFor(new Date(), db.settings.payDay, month).label;

  return (
    <>
      <div className="between">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <button className="link" style={{ alignSelf: 'flex-start', fontSize: 13 }} onClick={() => setMonth(month === 'all' ? 0 : month <= -11 ? 'all' : month - 1)}>{monthLabel} ▾</button>
          <h1 className="h1">Movimenti</h1>
        </div>
        {month !== 0 && <button className="link" onClick={() => setMonth(0)}>Mese attuale</button>}
      </div>
      <label className="row" style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 14, padding: '0 14px', height: 48 }}>
        <Icon name="search" size={18} color="var(--muted)" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca negozio, nota o importo" aria-label="Cerca" style={{ flex: 1, border: 0, outline: 0, background: 'transparent', fontSize: 16 }} />
      </label>
      <div className="pills">
        {([['all', 'Tutti'], ['out', 'Uscite'], ['in', 'Entrate']] as const).map(([k, l]) => <button key={k} className={`pill ${type === k ? 'on' : ''}`} onClick={() => setType(k)}>{l}</button>)}
      </div>
      {list.length > 0 && <span className="small">{list.length} movimenti · totale <b className="num" style={{ color: sum < 0 ? 'var(--ink)' : 'var(--green)' }}>{eur(sum, { sign: true })}</b></span>}
      {groups.length === 0 ? <div className="card empty">{q ? 'Nessun movimento trovato.' : 'Nessun movimento in questo periodo.'}</div> : groups.map((g) => (
        <div key={g.day} className="card" style={{ gap: 4 }}>
          <span className="tiny" style={{ fontWeight: 700 }}>{dayLabel(g.day)}</span>
          {g.items.map((t) => <TxRow key={t.id} t={t} onClick={() => onOpen(t)} />)}
        </div>
      ))}
    </>
  );
}
