import { useMemo, useState } from 'react';
import { accountsNow, averages, summarize } from '../calc';
import { dayLabel, eur, parseAmount, type Tx } from '../model';
import { useStore, useTxs } from '../store';
import { Icon, Sheet } from '../ui';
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
          <span className="tiny">Conto corrente</span><span className="num" style={{ fontSize: 20, fontWeight: 800 }}>{eur(acc.corrente)}</span>
        </button>
        <button onClick={() => setEdit(true)} style={{ background: '#C6EBD9', border: 0, borderRadius: 14, padding: '10px 12px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="tiny" style={{ color: '#1F5A42' }}>Conto risparmio</span><span className="num" style={{ fontSize: 20, fontWeight: 800 }}>{eur(acc.risparmio)}</span>
        </button>
      </div>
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

function AccountsForm({ onClose, current }: { onClose: () => void; current?: { corrente: number; risparmio: number } }) {
  const { setSettings } = useStore();
  const [c, setC] = useState(current ? String(current.corrente).replace('.', ',') : '');
  const [r, setR] = useState(current ? String(current.risparmio).replace('.', ',') : '');
  const cv = parseAmount(c), rv = parseAmount(r);
  const ok = Number.isFinite(cv) && (Number.isFinite(rv) || !r.trim());
  return (
    <Sheet label="Saldi dei conti" onClose={onClose}>
      <div className="between"><h2 className="h1" style={{ fontSize: 22 }}>I tuoi conti</h2><button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button></div>
      <div className="card">
        <label className="label">Conto corrente, oggi<input className="input num" inputMode="decimal" value={c} onChange={(e) => setC(e.target.value)} placeholder="Es. 1.240" /></label>
        <label className="label">Conto risparmio, oggi<input className="input num" inputMode="decimal" value={r} onChange={(e) => setR(e.target.value)} placeholder="Es. 2.380" /></label>
        <span className="tiny">Da adesso li aggiorno io: spese ed entrate cambiano il corrente, lo spostamento del mese passa dal corrente al risparmio.</span>
      </div>
      <button className="btn" disabled={!ok} onClick={() => { setSettings({ accounts: { corrente: cv, risparmio: Number.isFinite(rv) ? rv : 0, at: new Date().toISOString() } }); onClose(); }}>Salva</button>
    </Sheet>
  );
}
