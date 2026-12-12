import { useMemo, useState } from 'react';
import { eur, iso, METHODS, PASTELS, parseAmount, uid, type Kind, type Tx, tripForDate } from '../model';
import { useStore, useTxs } from '../store';
import { frequent } from '../calc';
import { Icon } from '../ui';

// Nuova spesa o entrata (e modifica di un movimento esistente).

export default function Add({ edit, prefill, onDone, onClose }: { edit?: Tx; prefill?: Partial<Tx>; onDone: (tx: Tx, isNew: boolean) => void; onClose: () => void }) {
  const src = edit || prefill;
  const { db, addTx, updateTx, setPlan } = useStore();
  const txs = useTxs();
  const [kind, setKind] = useState<Kind>(src?.kind || 'out');
  const [amount, setAmount] = useState(src?.amount ? (Number.isInteger(src.amount) ? String(src.amount) : src.amount.toFixed(2).replace('.', ',')) : '');
  const cats = db.categories.filter((c) => c.kind === kind);
  const [catId, setCatId] = useState(src?.catId || '');
  const [sub, setSub] = useState(src?.sub || '');
  const [method, setMethod] = useState(src?.method || 'Apple Pay');
  const [note, setNote] = useState(src?.note || '');
  const [date, setDate] = useState(src?.date || iso(new Date()));
  // durante un viaggio la spesa va da sola nel viaggio di quei giorni (si può togliere)
  const auto = !edit && kind === 'out' ? tripForDate(db.plan.trips, date) : undefined;
  const [tripPick, setTripPick] = useState<string | null>(edit ? edit.tripId || '' : null);
  const tripId = tripPick ?? auto?.id ?? '';
  const setTripId = (v: string) => setTripPick(v);
  const [newTrip, setNewTrip] = useState<string | null>(null);
  const openTrips = db.plan.trips.filter((t) => !t.done || t.id === edit?.tripId || t.id === auto?.id);
  const favs = useMemo(() => (src ? [] : frequent(txs)), [txs, src]);

  const cat = cats.find((c) => c.id === catId);
  const v = parseAmount(amount);
  const ok = Number.isFinite(v) && v > 0 && !!cat;
  const color = kind === 'out' ? 'var(--red)' : 'var(--green)';

  const pickKind = (k: Kind) => { setKind(k); setCatId(''); setSub(''); if (k === 'in') setMethod('Bonifico'); };
  const useFav = (t: Tx) => { setKind('out'); setAmount(String(t.amount).replace('.', ',')); setCatId(t.catId); setSub(t.sub || ''); setMethod(t.method || 'Apple Pay'); setNote(t.note || ''); };

  const save = () => {
    if (!ok) return;
    const data = { kind, amount: v, catId, sub: sub || undefined, method, note: note.trim() || undefined, date, tripId: kind === 'out' && tripId ? tripId : undefined };
    if (edit) { updateTx(edit.id, data); onDone({ ...edit, ...data }, false); }
    else onDone(addTx({ ...data, source: prefill?.source || 'manual' }), true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="between">
        <button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button>
        <div className="seg" style={{ width: 220 }}>
          <button className={kind === 'out' ? 'on' : ''} onClick={() => pickKind('out')}>Uscita</button>
          <button className={kind === 'in' ? 'on' : ''} onClick={() => pickKind('in')}>Entrata</button>
        </div>
        <span style={{ width: 32 }} />
      </div>
      {prefill?.source === 'applepay' && <span className="small" style={{ textAlign: 'center' }}>Arrivato da Apple Pay: scegli la categoria e salva.</span>}

      {favs.length > 0 && kind === 'out' && (
        <div className="pills">
          <span className="tiny" style={{ alignSelf: 'center', fontWeight: 700, flex: 'none' }}>Frequenti</span>
          {favs.map((t) => (
            <button key={t.id} className="pill" onClick={() => useFav(t)}>{t.note || t.sub || db.categories.find((c) => c.id === t.catId)?.name} {eur(t.amount)}</button>
          ))}
        </div>
      )}

      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '6px 0' }}>
        <span className="num" style={{ fontSize: 44, fontWeight: 800, color }}>{kind === 'out' ? '−' : '+'}</span>
        <span style={{ position: 'relative', display: 'inline-block' }}>
          <span aria-hidden="true" className="num" style={{ visibility: 'hidden', whiteSpace: 'pre', fontSize: 44, fontWeight: 800, padding: '0 2px' }}>{amount || '0,00'}</span>
          <input aria-label="Importo" className="num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.]/g, ''))} placeholder="0,00"
            autoFocus={!src} style={{ position: 'absolute', inset: 0, width: '100%', border: 0, background: 'transparent', outline: 'none', fontSize: 44, fontWeight: 800, color, textAlign: 'center', padding: 0, caretColor: color }} />
        </span>
        <span className="num" style={{ fontSize: 44, fontWeight: 800, color }}>€</span>
      </label>

      <div>
        <div className="between" style={{ marginBottom: 8 }}><span style={{ fontWeight: 700, fontSize: 14 }}>Categoria</span>{cat && <span className="tiny">{cat.name}</span>}</div>
        <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateRows: cats.length > 6 ? 'repeat(2, auto)' : 'auto', gap: 8, overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: 2 }}>
          {cats.map((c) => (
            <button key={c.id} onClick={() => { setCatId(c.id); setSub(''); }}
              style={{ width: 78, height: 60, borderRadius: 16, border: catId === c.id ? '2px solid var(--primary)' : '1px solid var(--line)', background: catId === c.id ? 'var(--primary-soft)' : 'var(--card)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 11, fontWeight: 600, padding: 4 }}>
              <span style={{ width: 18, height: 18, borderRadius: 6, background: c.color }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 70 }}>{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      {cat && cat.subs.length > 0 && (
        <div className="pills">
          {cat.subs.map((s) => <button key={s} className={`pill ${sub === s ? 'on' : ''}`} onClick={() => setSub(sub === s ? '' : s)}>{s}</button>)}
        </div>
      )}

      {kind === 'out' && (catId === 'viaggi' || openTrips.length > 0 || !!auto) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>Viaggio{catId === 'viaggi' ? '' : ' (facoltativo)'}</span>
          {auto && tripPick === null && <span className="tiny">Sei in viaggio: la metto in {auto.name}. Toccalo per toglierla.</span>}
          <div className="pills">
            {openTrips.map((t) => (
              <button key={t.id} className={`pill ${tripId === t.id ? 'on' : ''}`} onClick={() => setTripId(tripId === t.id ? '' : t.id)}>
                <span className="dot" style={{ background: t.color, display: 'inline-block', marginRight: 6, verticalAlign: -1 }} />{t.name}
              </button>
            ))}
            {newTrip === null && <button className="pill" onClick={() => setNewTrip('')}>+ Nuovo viaggio</button>}
          </div>
          {newTrip !== null && (
            <div className="row">
              <input className="input" autoFocus value={newTrip} onChange={(e) => setNewTrip(e.target.value)} placeholder="Nome del viaggio" aria-label="Nome del nuovo viaggio" />
              <button className="btn small" disabled={!newTrip.trim()} onClick={() => {
                const id = uid();
                setPlan((p) => ({ ...p, trips: [...p.trips, { id, name: newTrip.trim(), color: PASTELS[p.trips.length % PASTELS.length], budget: 0, done: false, createdAt: new Date().toISOString() }] }));
                setTripId(id); setNewTrip(null);
              }}>Crea</button>
            </div>
          )}
        </div>
      )}

      <div className="pills">
        {METHODS.map((m) => <button key={m} className={`pill soft ${method === m ? 'on' : ''}`} onClick={() => setMethod(m)}>{m}</button>)}
      </div>

      <div className="grid2">
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Negozio o nota" aria-label="Negozio o nota" />
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data" max={iso(new Date())} />
      </div>

      <button className="btn" disabled={!ok} onClick={save}>{edit ? 'Salva modifiche' : kind === 'out' ? 'Salva spesa' : 'Salva entrata'}</button>
    </div>
  );
}
