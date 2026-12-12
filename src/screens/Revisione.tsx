import { useMemo, useState } from 'react';
import { summarize } from '../calc';
import { cap, eur, iso, MONTHS, parseISO, tripForDate, type Tx } from '../model';
import { parseInbox } from '../inbox';
import { useStore, useTxs } from '../store';
import { Icon } from '../ui';

// Revisione della settimana: pagamenti da confermare, giorni vuoti, budget, un consiglio.

const WD = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const longDay = (d: Date) => `${cap(WD[d.getDay()])} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

export function reviewWindow(today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(end); start.setDate(end.getDate() - 6);
  return { start, end, label: start.getMonth() === end.getMonth() ? `dal ${start.getDate()} al ${end.getDate()} ${MONTHS[end.getMonth()]}` : `dal ${start.getDate()} ${MONTHS[start.getMonth()]} al ${end.getDate()} ${MONTHS[end.getMonth()]}` };
}

/** Giorni della settimana senza nessun movimento inserito da te. */
export function emptyDays(txs: Tx[], since: string, today = new Date()) {
  const { start, end } = reviewWindow(today);
  const out: string[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const k = iso(d);
    if (since && k < since) continue;
    if (k === iso(today)) continue; // oggi non è ancora finito
    if (!txs.some((t) => t.date === k && t.source !== 'auto')) out.push(k);
  }
  return out;
}

type Step = 'inbox' | 'days' | 'budget' | 'tip' | 'done';

export default function Revisione({ onClose, onConfirm, onAddFor }: { onClose: () => void; onConfirm: (tx: Partial<Tx>, issue: number) => void; onAddFor: (date: string) => void }) {
  const { db, inbox, resolveInbox, addTx, setSettings, setBudget } = useStore();
  const txs = useTxs();
  const s = db.settings;
  const win = reviewWindow();
  const since = s.startPeriod?.at || (txs.length ? txs[txs.length - 1].date : '');
  const zeroDays = s.zeroDays || [];
  const m = useMemo(() => summarize(db, txs, new Date(), 0), [db, txs]);
  const items = useMemo(() => inbox.map((i) => parseInbox(i, txs)), [inbox, txs]);
  const empty = useMemo(() => emptyDays(txs, since, new Date()), [txs, since]);
  const outCats = db.categories.filter((c) => c.kind === 'out');

  // categorie più usate negli ultimi 60 giorni, per i tocchi rapidi
  const topCats = useMemo(() => {
    const lim = new Date(); lim.setDate(lim.getDate() - 60);
    const n = new Map<string, number>();
    for (const t of txs) if (t.kind === 'out' && parseISO(t.date) >= lim) n.set(t.catId, (n.get(t.catId) || 0) + 1);
    return outCats.slice().sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0)).slice(0, 4).map((c) => c.id);
  }, [txs]); // eslint-disable-line react-hooks/exhaustive-deps

  const budgets = outCats.filter((c) => (db.budgets[c.id] || 0) > 0).map((c) => {
    const lim = db.budgets[c.id]; const sp = m.byCat.find((x) => x.catId === c.id)?.total || 0;
    return { c, lim, sp, p: sp / lim };
  }).sort((a, b) => b.p - a.p);

  // consiglio: sposta budget dalla categoria più tranquilla a quella in difficoltà, altrimenti confronto con la settimana prima
  const tip = useMemo(() => {
    const dayFrac = Math.min(1, (m.period.days - m.period.daysLeft + 1) / m.period.days);
    const hot = budgets.find((b) => b.p >= 0.8 && b.p > dayFrac);
    const calm = budgets.slice().reverse().find((b) => b !== hot && b.lim - b.sp > 20 && b.p < dayFrac * 0.8);
    if (hot && calm) {
      const move = Math.min(Math.max(10, Math.round(((hot.sp - hot.lim * dayFrac) || 10) / 5) * 5), Math.floor((calm.lim - calm.sp) / 2 / 5) * 5) || 10;
      return { title: `${hot.c.name} è al ${Math.round(hot.p * 100)}% del budget.`, text: `${calm.c.name} invece è sotto il ritmo del mese: puoi spostare ${eur(move)} da lì.`, action: { from: calm, to: hot, amount: move } };
    }
    const weekSum = (from: Date, to: Date) => txs.filter((t) => t.kind === 'out' && !t.fixedId && parseISO(t.date) >= from && parseISO(t.date) <= to).reduce((a, t) => a + t.amount, 0);
    const prevEnd = new Date(win.start); prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd); prevStart.setDate(prevEnd.getDate() - 6);
    const now = weekSum(win.start, win.end), before = weekSum(prevStart, prevEnd);
    const byCat = new Map<string, number>();
    for (const t of txs) if (t.kind === 'out' && !t.fixedId && parseISO(t.date) >= win.start && parseISO(t.date) <= win.end) byCat.set(t.catId, (byCat.get(t.catId) || 0) + t.amount);
    const top = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
    const topName = top ? db.categories.find((c) => c.id === top[0])?.name : '';
    if (!now) return { title: 'Settimana tranquilla: nessuna spesa variabile.', text: `Ti restano ${eur(m.available)} fino al ${m.period.end.getDate()}: ottimo momento per mettere qualcosa da parte.` };
    const diff = before ? Math.round(((now - before) / before) * 100) : 0;
    return {
      title: before ? (diff <= 0 ? `Hai speso il ${Math.abs(diff)}% in meno della settimana prima.` : `Hai speso il ${diff}% in più della settimana prima.`) : `Questa settimana hai speso ${eur(now)}.`,
      text: `La voce più pesante è ${topName} con ${eur(top![1])}. ${m.perDay > 0 ? `Per stare nel mese puoi spendere circa ${eur(Math.floor(m.perDay))} al giorno.` : 'Il disponibile del mese è finito: prova a rimandare le spese non necessarie.'}`,
    };
  }, [budgets, txs, m]); // eslint-disable-line react-hooks/exhaustive-deps

  // i passi si decidono all'apertura, così non spariscono mentre li completi
  const [steps] = useState<Step[]>(() => [...(items.length ? ['inbox' as Step] : []), ...(empty.length ? ['days' as Step] : []), 'budget', 'tip']);
  const [i, setI] = useState(0);
  const [tipDone, setTipDone] = useState(false);
  const step: Step = i >= steps.length ? 'done' : steps[i];
  const finish = () => { setSettings({ lastReview: iso(new Date()) }); setI(steps.length); };
  const next = () => (i === steps.length - 1 ? finish() : setI(i + 1));
  const isZero = (d: string) => s.zeroEmptyDays || zeroDays.includes(d);
  const toggle = (d: string) => setSettings({ zeroDays: zeroDays.includes(d) ? zeroDays.filter((x) => x !== d) : [...zeroDays.filter((x) => x >= iso(win.start)), d] });

  const pill = (on: boolean) => ({ height: 36, padding: '0 14px', borderRadius: 999, border: on ? '1px solid var(--ink)' : '1px solid var(--line)', background: on ? 'var(--ink)' : 'var(--card)', color: on ? '#fff' : 'var(--ink)', fontWeight: 600, fontSize: 13 } as const);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'inherit', width: '100%', maxWidth: 680, margin: '0 auto' }}>
      <div className="between">
        <button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)', width: 40, height: 40, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={18} /></button>
        <span className="small">Revisione · {win.label}</span>
        <span style={{ width: 40 }} />
      </div>
      <div className="row" style={{ gap: 6 }}>
        {steps.map((_, k) => <span key={k} style={{ flex: 1, height: 6, borderRadius: 6, background: k < i || step === 'done' ? 'var(--primary)' : k === i ? '#B7AAEE' : '#E6E1EC' }} />)}
      </div>

      {step !== 'done' && <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}>Passo {i + 1} di {steps.length}</span>}

      {step === 'inbox' && <>
        <h1 className="h1" style={{ fontSize: 26 }}>{items.length === 1 ? '1 pagamento da confermare' : `${items.length} pagamenti da confermare`}</h1>
        <span className="small">Arrivati da Apple Pay. Un tocco sulla categoria e sono salvati.</span>
        {items.map((it) => {
          const opts = [...new Set([...(it.guess ? [it.guess.catId] : []), ...topCats])].slice(0, 4);
          return (
            <div key={it.number} className="card" style={{ gap: 10 }}>
              <div className="between" style={{ fontSize: 15 }}><b style={{ fontWeight: 700 }}>{it.merchant}</b><span className="num" style={{ fontWeight: 800, color: 'var(--red)' }}>{it.amount ? eur(-it.amount) : ''}</span></div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {it.amount > 0 && opts.map((cid) => {
                  const c = db.categories.find((x) => x.id === cid); if (!c) return null;
                  return <button key={cid} style={pill(false)} onClick={() => { addTx({ kind: 'out', amount: it.amount, catId: cid, sub: it.guess?.catId === cid ? it.guess.sub : undefined, method: 'Apple Pay', note: it.merchant, date: it.date, source: 'applepay', tripId: tripForDate(db.plan.trips, it.date)?.id }); void resolveInbox(it.number); }}>{c.name}</button>;
                })}
                <button style={pill(false)} onClick={() => onConfirm({ kind: 'out', amount: it.amount || undefined, method: 'Apple Pay', note: it.merchant, date: it.date, catId: it.guess?.catId, sub: it.guess?.sub, source: 'applepay' }, it.number)}>{it.amount ? 'Altro…' : 'Completa'}</button>
                <button className="link" style={{ fontSize: 13, marginLeft: 'auto' }} onClick={() => void resolveInbox(it.number)}>Ignora</button>
              </div>
            </div>
          );
        })}
        {!items.length && <div className="card" style={{ background: '#C6EBD9', border: 0 }}><span style={{ fontWeight: 600 }}>Tutto confermato.</span></div>}
      </>}

      {step === 'days' && <>
        <h1 className="h1" style={{ fontSize: 26 }}>{empty.length === 1 ? '1 giorno senza movimenti' : `${empty.length} giorni senza movimenti`}</h1>
        <span className="small">{s.zeroEmptyDays ? 'Li conto come zero spese, come hai scelto in Impostazioni. Se hai pagato qualcosa in contanti, aggiungilo qui.' : 'Dimmi se non hai speso niente, oppure aggiungi quello che manca.'}</span>
        {empty.map((d) => {
          const on = isZero(d);
          return (
            <div key={d} className="card" style={{ gap: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{longDay(parseISO(d))}</span>
              <div className="row">
                <button onClick={() => { if (!s.zeroEmptyDays) toggle(d); }} aria-pressed={on} style={{ flex: 1, cursor: s.zeroEmptyDays ? 'default' : 'pointer', height: 42, borderRadius: 12, border: on ? '1px solid #9FD9BD' : '1px solid var(--line)', background: on ? '#C6EBD9' : 'var(--card)', fontWeight: 600, fontSize: 13, color: 'var(--ink)' }}>{on ? 'Contato come zero' : 'Segna come zero'}</button>
                <button onClick={() => onAddFor(d)} style={{ flex: 1, height: 42, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--card)', fontWeight: 600, fontSize: 13, color: 'var(--primary)' }}>Aggiungi spesa</button>
              </div>
            </div>
          );
        })}
      </>}

      {step === 'budget' && <>
        <h1 className="h1" style={{ fontSize: 26 }}>Come vanno i budget</h1>
        {budgets.length ? (
          <div className="card" style={{ gap: 14 }}>
            {budgets.map(({ c, lim, sp, p }) => {
              const tone = p >= 1 ? ['#B4443C', 'superato', '#EE9C9C'] : p >= 0.8 ? ['#9A5A1C', 'attenzione', '#F2B880'] : ['#2F7A5B', 'in linea', '#9FD9BD'];
              return (
                <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="between" style={{ fontSize: 14 }}><span>{c.name} <span className="tiny num">{eur(sp)} / {eur(lim)}</span></span><span style={{ color: tone[0], fontWeight: 700 }}>{Math.round(p * 100)}% · {tone[1]}</span></div>
                  <span className="bar" style={{ height: 10 }}><span style={{ width: `${Math.min(100, p * 100)}%`, background: tone[2] }} /></span>
                </div>
              );
            })}
          </div>
        ) : <div className="card"><span className="small">Non hai ancora messo budget. Puoi farlo in Pianifica, scrivendo l’importo accanto a ogni categoria.</span></div>}
        <div className="card" style={{ background: '#C7DEF5', border: 0, color: '#24476B', fontSize: 14 }}>
          <span>Disponibile per il resto del mese: <b className="num">{eur(m.available)}</b>{m.perDay > 0 ? <>, circa <b className="num">{eur(Math.floor(m.perDay))}</b> al giorno.</> : '.'}</span>
        </div>
      </>}

      {step === 'tip' && <>
        <h1 className="h1" style={{ fontSize: 26 }}>Un consiglio per la settimana</h1>
        <div className="card" style={{ background: '#E5D1F0', border: 0, gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>{tip.title}</span>
          <span style={{ fontSize: 14 }}>{tip.text}</span>
        </div>
        {'action' in tip && tip.action && (
          <button className="btn ghost" disabled={tipDone} style={{ background: tipDone ? '#C6EBD9' : undefined }} onClick={() => {
            const a = tip.action!; setBudget(a.from.c.id, a.from.lim - a.amount); setBudget(a.to.c.id, a.to.lim + a.amount); setTipDone(true);
          }}>{tipDone ? `Fatto: ${eur(tip.action.amount)} spostati su ${tip.action.to.c.name}` : `Sposta ${eur(tip.action.amount)} con un tocco`}</button>
        )}
      </>}

      {step === 'done' && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '60px 0 20px', textAlign: 'center' }}>
          <span style={{ width: 72, height: 72, borderRadius: 24, background: '#C6EBD9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={34} color="#2F7A5B" stroke={2.4} /></span>
          <h1 className="h1" style={{ fontSize: 26 }}>Settimana in ordine</h1>
          <span className="small" style={{ maxWidth: 280 }}>Tutto registrato e controllato. Ci vediamo domenica prossima.</span>
        </div>
      )}

      <div className="row" style={{ marginTop: 8 }}>
        {i > 0 && step !== 'done' && <button className="btn ghost" style={{ width: 110 }} onClick={() => setI(i - 1)}>Indietro</button>}
        {step !== 'done'
          ? <button className="btn" style={{ flex: 1 }} onClick={next}>{i === steps.length - 1 ? 'Chiudi la revisione' : 'Avanti'}</button>
          : <button className="btn" style={{ flex: 1 }} onClick={onClose}>Torna alla Home</button>}
      </div>
    </div>
  );
}
