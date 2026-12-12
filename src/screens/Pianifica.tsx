import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { summarize } from '../calc';
import { eur, iso, MONTHS, METHODS, PASTELS, parseAmount, uid, type Annual, type Deposit, type Event, type Fixed, type Piggy, type Plan } from '../model';
import { annualInfo, dateLabel, eventInfo, fixedDue, moveSummary, nextPayday, piggyInfo } from '../plan';
import { useStore, useTxs } from '../store';
import { tripStats } from '../analysis';
import { Icon, Sheet, useIsDesktop } from '../ui';

type T = 'budget' | 'fisse' | 'risp';
type Open =
  | { k: 'fixed'; item?: Fixed } | { k: 'annual'; item?: Annual } | { k: 'event'; item?: Event } | { k: 'piggy'; item?: Piggy }
  | { k: 'annualView'; id: string } | { k: 'eventView'; id: string } | { k: 'piggyView'; id: string } | null;

export default function Pianifica({ toast }: { toast: (t: { text: string; action?: string; onAction?: () => void }) => void }) {
  const [tab, setTab] = useState<T>('budget');
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <PeriodLabel />
        <h1 className="h1">Pianifica</h1>
      </div>
      <div className="seg">
        <button className={tab === 'budget' ? 'on' : ''} onClick={() => setTab('budget')}>Budget</button>
        <button className={tab === 'fisse' ? 'on' : ''} onClick={() => setTab('fisse')}>Fisse</button>
        <button className={tab === 'risp' ? 'on' : ''} onClick={() => setTab('risp')}>Feste e risparmi</button>
      </div>
      {tab === 'budget' && <BudgetTab />}
      {tab === 'fisse' && <FisseTab setOpen={setOpen} />}
      {tab === 'risp' && <RispTab setOpen={setOpen} toast={toast} />}

      {open?.k === 'fixed' && <FixedForm item={open.item} onClose={close} />}
      {open?.k === 'annual' && <AnnualForm item={open.item} onClose={close} />}
      {open?.k === 'event' && <EventForm item={open.item} onClose={close} />}
      {open?.k === 'piggy' && <PiggyForm item={open.item} onClose={close} />}
      {open?.k === 'annualView' && <AnnualView id={open.id} onClose={close} onEdit={(item) => setOpen({ k: 'annual', item })} />}
      {open?.k === 'eventView' && <EventView id={open.id} onClose={close} onEdit={(item) => setOpen({ k: 'event', item })} />}
      {open?.k === 'piggyView' && <PiggyView id={open.id} onClose={close} onEdit={(item) => setOpen({ k: 'piggy', item })} />}
    </>
  );
}

function PeriodLabel() {
  const { db } = useStore();
  const txs = useTxs();
  const m = useMemo(() => summarize(db, txs), [db, txs]);
  return <span className="small">{m.period.label}</span>;
}

// ---------------- Budget ----------------

function BudgetTab() {
  const { db, setBudget } = useStore();
  const txs = useTxs();
  const m = useMemo(() => summarize(db, txs), [db, txs]);
  const cats = db.categories.filter((c) => c.kind === 'out');
  const spentOf = (id: string) => m.byCat.find((x) => x.catId === id)?.total || 0;
  const withB = cats.filter((c) => (db.budgets[c.id] || 0) > 0);
  const without = cats.filter((c) => !(db.budgets[c.id] > 0));
  const totLim = withB.reduce((a, c) => a + db.budgets[c.id], 0);
  const totSpent = withB.reduce((a, c) => a + spentOf(c.id), 0);

  const row = (c: { id: string; name: string; color: string }) => (
    <BudgetRow key={c.id} id={c.id} name={c.name} color={c.color} lim={db.budgets[c.id] || 0} spent={spentOf(c.id)}
      onSet={(v) => setBudget(c.id, Math.max(0, Math.round(v * 100) / 100))} />
  );

  return (
    <>
      <div className="card" style={{ background: '#CFC6F2', border: 0, gap: 4 }}>
        <span style={{ fontSize: 13, color: '#3F3373' }}>Budget del mese</span>
        <span className="num" style={{ fontSize: 28, fontWeight: 800 }}>{totLim ? `${eur(totSpent)} su ${eur(totLim)}` : 'Da impostare'}</span>
        <span style={{ fontSize: 13, color: '#3F3373' }}>{totLim ? `Restano ${eur(Math.max(0, totLim - totSpent))} nelle categorie con budget` : 'Usa + e − per dare un tetto alle categorie che vuoi tenere d’occhio.'}</span>
      </div>
      {withB.length > 0 && <div className="card" style={{ gap: 2 }}>{withB.map(row)}</div>}
      <div className="card" style={{ gap: 2 }}>
        <span className="tiny" style={{ fontWeight: 700 }}>Senza budget</span>
        {without.map(row)}
      </div>
      <span className="tiny">Scrivi l’importo o usa + e −. Per togliere il budget a una categoria scorri la riga verso sinistra (sul computer tocca il cestino). Ti avviso quando arriva all’80% e al 100%.</span>
    </>
  );
}

function BudgetRow({ id, name, color, lim, spent, onSet }: { id: string; name: string; color: string; lim: number; spent: number; onSet: (v: number) => void }) {
  // Riga del budget: importo scrivibile, + e −, scorri a sinistra per il cestino.
  const desktop = useIsDesktop();
  const [text, setText] = useState(lim ? String(lim).replace('.', ',') : '');
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; base: number; moving: boolean } | null>(null);
  const dragged = useRef(false);
  useEffect(() => { setText(lim ? String(lim).replace('.', ',') : ''); }, [lim]);
  const commit = () => { const v = parseAmount(text || '0'); if (Number.isFinite(v) && v !== lim) onSet(v); else setText(lim ? String(lim).replace('.', ',') : ''); };
  const p = lim ? spent / lim : 0;
  const bar = p >= 1 ? '#EE9C9C' : p >= 0.8 ? '#F2B880' : '#9FD9BD';
  const canSwipe = lim > 0 && !desktop;
  const OPEN = -84;
  const st = { width: 34, height: 36, borderRadius: 11, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 18, lineHeight: 1, flex: 'none' } as const;
  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 12 }}>
      {canSwipe && dx < 0 && (
        <button aria-label={`Togli il budget a ${name}`} onClick={() => { setDx(0); onSet(0); }}
          style={{ position: 'absolute', inset: '0 0 0 auto', width: 76, border: 0, borderRadius: 12, background: 'var(--red)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="trash" size={22} />
        </button>
      )}
      <div
        onPointerDown={(e) => { if (canSwipe && !(e.target as HTMLElement).closest('button,input')) start.current = { x: e.clientX, y: e.clientY, base: dx, moving: false }; }}
        onPointerMove={(e) => {
          const s0 = start.current; if (!s0) return;
          const mx = e.clientX - s0.x, my = e.clientY - s0.y;
          if (!s0.moving) { if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) s0.moving = true; else if (Math.abs(my) > 8) { start.current = null; return; } else return; }
          setDx(Math.max(OPEN - 20, Math.min(0, s0.base + mx)));
        }}
        onPointerUp={() => { dragged.current = !!start.current?.moving; if (dragged.current) setDx(dx < OPEN / 2 ? OPEN : 0); start.current = null; }}
        onPointerCancel={() => { setDx(dx < OPEN / 2 ? OPEN : 0); start.current = null; }}
        onClick={() => { if (dragged.current) { dragged.current = false; return; } if (dx) setDx(0); }}
        className="row"
        style={{ padding: '8px 0', background: 'var(--card)', userSelect: 'none', WebkitUserSelect: 'none', transform: `translateX(${dx}px)`, transition: start.current?.moving ? 'none' : 'transform .2s', touchAction: 'pan-y', position: 'relative' }}>
        <span style={{ width: 8, height: 34, borderRadius: 6, background: color, flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <b style={{ fontWeight: 600, fontSize: 14 }}>{name}</b>
          <span className="tiny num" style={{ color: p >= 0.8 ? 'var(--amber)' : 'var(--muted)' }}>{lim ? `spesi ${eur(spent)} · ${p >= 1 ? 'superato' : 'restano ' + eur(lim - spent)}` : spent ? `${eur(spent)} spesi · nessun budget` : 'nessun budget'}</span>
          {lim > 0 && <span className="bar" style={{ height: 6 }}><span style={{ width: `${Math.min(100, p * 100)}%`, background: bar }} /></span>}
        </span>
        <span className="row" style={{ gap: 5, flex: 'none' }}>
          <button aria-label={`Meno, ${name}`} style={st} onClick={() => onSet(Math.max(0, lim - 10))}>−</button>
          <span style={{ position: 'relative' }}>
            <input aria-label={`Budget ${name}`} className="num" inputMode="decimal" value={text} placeholder="0"
              onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              style={{ width: 64, height: 36, borderRadius: 11, border: '1px solid var(--line)', background: 'var(--bg)', textAlign: 'center', fontWeight: 700, fontSize: 15, paddingRight: 14, color: 'var(--ink)', fontFamily: 'inherit' }} />
            <span style={{ position: 'absolute', right: 8, top: 9, fontSize: 13, color: 'var(--muted)', pointerEvents: 'none' }}>€</span>
          </span>
          <button aria-label={`Più, ${name}`} style={st} onClick={() => onSet(lim + 10)}>+</button>
          {desktop && lim > 0 && <button aria-label={`Togli il budget a ${name}`} className="link" style={{ color: 'var(--red)', padding: 4 }} onClick={() => onSet(0)}><Icon name="trash" size={18} /></button>}
        </span>
      </div>
    </div>
  );
}

// ---------------- Spese fisse e annuali ----------------

function FisseTab({ setOpen }: { setOpen: (o: Open) => void }) {
  const { db, setPlan } = useStore();
  const pd = db.settings.payDay;
  const fixed = db.plan.fixed;
  const monthly = fixed.filter((f) => f.active).reduce((a, f) => a + f.amount, 0);
  const annual = db.plan.annual;
  const annQ = annual.reduce((a, x) => a + x.amount / 12, 0);
  const toggle = (f: Fixed) => setPlan((p) => ({ ...p, fixed: p.fixed.map((x) => (x.id === f.id ? { ...x, active: !x.active } : x)) }));

  return (
    <>
      <div className="card" style={{ background: '#C7DEF5', border: 0, gap: 4 }}>
        <span style={{ fontSize: 13, color: '#24476B' }}>Spese fisse attive</span>
        <span className="num" style={{ fontSize: 28, fontWeight: 800 }}>{eur(monthly)} al mese</span>
        <span style={{ fontSize: 13, color: '#24476B' }}>{eur(monthly * 12)} all’anno · le segno io il giorno della scadenza</span>
      </div>
      <div className="card" style={{ gap: 0 }}>
        <div className="between" style={{ paddingBottom: 6 }}><h2 className="h2">Ogni mese</h2><button className="link" onClick={() => setOpen({ k: 'fixed' })}>+ Aggiungi</button></div>
        {fixed.length === 0 && <span className="small" style={{ padding: '6px 0' }}>Affitto o contributo casa, telefono, abbonamenti, palestra… aggiungile una volta e ci penso io.</span>}
        {fixed.map((f) => {
          const { due, paid } = fixedDue(f, pd);
          return (
            <div key={f.id} className="row" style={{ padding: '10px 0', borderTop: '1px solid #F1ECF5', opacity: f.active ? 1 : 0.5 }}>
              <button onClick={() => setOpen({ k: 'fixed', item: f })} style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', textAlign: 'left', padding: 0, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{f.name}</span>
                <span className="tiny">{f.day === 0 ? 'fine mese' : `il ${f.day}`} · {f.method} · {f.active ? (paid ? `segnata il ${dateLabel(due)}` : `prossima il ${dateLabel(due)}`) : 'sospesa'}</span>
              </button>
              <span className="num" style={{ fontWeight: 700 }}>{eur(f.amount)}</span>
              <Switch on={f.active} onClick={() => toggle(f)} label={`Attiva ${f.name}`} />
            </div>
          );
        })}
      </div>
      <div className="card" style={{ gap: 0 }}>
        <div className="between" style={{ paddingBottom: 6 }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}><h2 className="h2">Spese annuali</h2><span className="tiny">divise in quote · {eur(Math.round(annQ * 100) / 100)} al mese</span></span>
          <button className="link" onClick={() => setOpen({ k: 'annual' })}>+ Aggiungi</button>
        </div>
        {annual.length === 0 && <span className="small" style={{ padding: '6px 0' }}>Bollo, tagliando, assicurazione annuale: le divido in 12 quote così non arrivano di colpo.</span>}
        {annual.map((a) => {
          const info = annualInfo(a, pd);
          return (
            <button key={a.id} onClick={() => setOpen({ k: 'annualView', id: a.id })} style={{ border: 0, borderTop: '1px solid #F1ECF5', background: 'transparent', padding: '10px 0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="between" style={{ fontSize: 14 }}><span><b style={{ fontWeight: 600 }}>{a.name}</b> · {eur(a.amount)}</span><span className="num" style={{ fontWeight: 700, fontSize: 13 }}>{eur(info.quota)} al mese</span></span>
              <span className="tiny">scade a {MONTHS[a.month]} · accantonati {eur(info.saldo)}{info.behind ? ` · servono ${eur(info.needed)} al mese` : ''}</span>
              <span className="bar" style={{ height: 6 }}><span style={{ width: `${Math.min(100, (info.saldo / a.amount) * 100)}%`, background: '#A9C9EE' }} /></span>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------------- Feste e risparmi ----------------

function RispTab({ setOpen, toast }: { setOpen: (o: Open) => void; toast: (t: { text: string; action?: string; onAction?: () => void }) => void }) {
  const { db, setPlan } = useStore();
  const pd = db.settings.payDay;
  const mv = moveSummary(db);
  const nextPd = nextPayday(pd);

  const markMoved = () => {
    const moveId = uid();
    const date = iso(new Date());
    const dep = (q: number): Deposit => ({ id: uid(), date, amount: q, moveId, note: 'Versamento del mese' });
    setPlan((p): Plan => ({
      ...p,
      events: p.events.map((e) => { const x = mv.ev.find((y) => y.e.id === e.id); return x ? { ...e, deposits: [...e.deposits, dep(x.q)] } : e; }),
      annual: p.annual.map((a) => { const x = mv.an.find((y) => y.a.id === a.id); return x ? { ...a, deposits: [...a.deposits, dep(x.q)] } : a; }),
      piggies: p.piggies.map((g) => { const x = mv.pg.find((y) => y.p.id === g.id); return x ? { ...g, deposits: [...g.deposits, dep(x.q)] } : g; }),
      moves: [...p.moves, { id: moveId, createdAt: new Date().toISOString(), period: mv.period, date, total: mv.total, feste: mv.feste, annuali: mv.annuali, salvadanai: mv.salvadanai }],
    }));
    toast({ text: `Segnato: ${eur(mv.total)} sul conto risparmio`, action: 'Annulla', onAction: () => undoMove(moveId) });
  };
  const undoMove = (moveId: string) => setPlan((p) => ({
    ...p,
    events: p.events.map((e) => ({ ...e, deposits: e.deposits.filter((d) => d.moveId !== moveId) })),
    annual: p.annual.map((a) => ({ ...a, deposits: a.deposits.filter((d) => d.moveId !== moveId) })),
    piggies: p.piggies.map((g) => ({ ...g, deposits: g.deposits.filter((d) => d.moveId !== moveId) })),
    moves: p.moves.filter((m) => m.id !== moveId),
  }));

  const nothing = db.plan.events.length + db.plan.piggies.length + db.plan.annual.length === 0;

  return (
    <>
      {!nothing && (
        <div className="card" style={{ background: mv.done ? '#C6EBD9' : '#CFC6F2', border: 0 }}>
          <span style={{ fontSize: 13, color: '#3F3373' }}>{mv.done ? `Fatto il ${dateLabel(new Date(mv.done.date))}` : 'Da spostare con lo stipendio'}</span>
          <span className="num" style={{ fontSize: 26, fontWeight: 800 }}>{eur(mv.done ? mv.done.total : mv.total)} sul conto risparmio</span>
          <span style={{ fontSize: 13, color: '#3F3373' }}>{eur(mv.done?.feste ?? mv.feste)} feste · {eur(mv.done?.annuali ?? mv.annuali)} spese annuali · {eur(mv.done?.salvadanai ?? mv.salvadanai)} salvadanai</span>
          {mv.done
            ? <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => undoMove(mv.done!.id)}>Annulla lo spostamento</button>
            : <button className="btn small" style={{ alignSelf: 'flex-start', background: 'var(--ink)' }} disabled={mv.total <= 0} onClick={markMoved}>Ho spostato i soldi</button>}
          {mv.done && <span className="tiny" style={{ color: '#1F5A42' }}>Il prossimo il {dateLabel(nextPd)}.</span>}
        </div>
      )}

      <div className="card" style={{ gap: 0 }}>
        <div className="between" style={{ paddingBottom: 6 }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}><h2 className="h2">Feste e regali</h2><span className="tiny">compleanni, Natale, anniversari</span></span>
          <button className="link" onClick={() => setOpen({ k: 'event' })}>+ Aggiungi</button>
        </div>
        {db.plan.events.length === 0 && <span className="small" style={{ padding: '6px 0' }}>Aggiungi una festa con il budget del regalo: divido la cifra nei mesi che mancano.</span>}
        {[...db.plan.events].sort((a, b) => eventInfo(a, pd).next.getTime() - eventInfo(b, pd).next.getTime()).map((e) => {
          const i = eventInfo(e, pd);
          return (
            <button key={e.id} onClick={() => setOpen({ k: 'eventView', id: e.id })} className="row" style={{ border: 0, borderTop: '1px solid #F1ECF5', background: 'transparent', padding: '10px 0', textAlign: 'left', width: '100%' }}>
              <span className="tile" style={{ background: e.color, flexDirection: 'column', lineHeight: 1.1, fontSize: 14 }}>{i.next.getDate()}<span style={{ fontSize: 10, fontWeight: 600 }}>{MONTHS[i.next.getMonth()].slice(0, 3).toUpperCase()}</span></span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span className="between" style={{ fontSize: 14 }}><b style={{ fontWeight: 600 }}>{e.name}</b><span className="num">{eur(i.saldo)} / {eur(e.budget)}</span></span>
                <span className="bar" style={{ height: 6 }}><span style={{ width: `${Math.min(100, (i.saldo / e.budget) * 100)}%`, background: i.left <= 0 ? '#7BC6A4' : i.late ? '#EE9C9C' : '#F2B880' }} /></span>
                <span className="tiny">{i.left <= 0 ? 'Pronto' : i.late ? `Mancano ${eur(i.left)}: arriva prima del prossimo stipendio` : `tra ${i.days} giorni · ${eur(e.quota)} al mese`}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="card" style={{ gap: 0 }}>
        <div className="between" style={{ paddingBottom: 6 }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}><h2 className="h2">Salvadanai</h2><span className="tiny">viaggi, fondo emergenze, obiettivi</span></span>
          <button className="link" onClick={() => setOpen({ k: 'piggy' })}>+ Nuovo</button>
        </div>
        {db.plan.piggies.length === 0 && <span className="small" style={{ padding: '6px 0' }}>Un obiettivo con una cifra da raggiungere e una quota al mese. Ti dico quando ci arrivi.</span>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, paddingTop: db.plan.piggies.length ? 6 : 0 }}>
          {db.plan.piggies.map((g) => {
            const i = piggyInfo(g, pd);
            return (
              <button key={g.id} onClick={() => setOpen({ k: 'piggyView', id: g.id })} style={{ background: g.color, border: 0, borderRadius: 18, padding: 14, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{g.name}</span>
                <span className="num" style={{ fontSize: 22, fontWeight: 800 }}>{eur(i.saldo)}</span>
                <span className="bar" style={{ height: 6, background: '#fff' }}><span style={{ width: `${Math.min(100, (i.saldo / g.target) * 100)}%`, background: 'var(--ink)' }} /></span>
                <span className="tiny" style={{ color: '#4A4458' }}>su {eur(g.target)} · {eur(g.quota)} al mese</span>
                {db.plan.trips.some((tr) => tr.piggyId === g.id) && <span className="tiny" style={{ color: '#4A4458', fontWeight: 700 }}>✈ {db.plan.trips.find((tr) => tr.piggyId === g.id)!.name}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

// ---------------- Dettagli ----------------

function Head({ title, onClose, onEdit }: { title: string; onClose: () => void; onEdit?: () => void }) {
  return (
    <div className="between">
      <h2 className="h1" style={{ fontSize: 22 }}>{title}</h2>
      <span className="row" style={{ gap: 14 }}>
        {onEdit && <button className="link" onClick={onEdit}>Modifica</button>}
        <button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button>
      </span>
    </div>
  );
}

function Balance({ bg, saldo, target, note }: { bg: string; saldo: number; target: number; note: string }) {
  return (
    <div className="card" style={{ background: bg, border: 0, gap: 6 }}>
      <span style={{ fontSize: 13, color: '#4A4458' }}>Saldo accantonato</span>
      <span className="num" style={{ fontSize: 32, fontWeight: 800 }}>{eur(saldo)}</span>
      <span className="bar" style={{ background: '#fff' }}><span style={{ width: `${Math.min(100, target ? (saldo / target) * 100 : 0)}%`, background: 'var(--ink)' }} /></span>
      <span style={{ fontSize: 13, color: '#4A4458' }}>su {eur(target)} · {note}</span>
    </div>
  );
}

function Info({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <div className="card" style={{ gap: 0, padding: '4px 16px' }}>
      {rows.map(([k, v], i) => (
        <div key={k} className="between" style={{ minHeight: 50, borderTop: i ? '1px solid #F1ECF5' : 0, fontSize: 14 }}><span className="small">{k}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{v}</span></div>
      ))}
    </div>
  );
}

function Deposits({ deps, onRemove }: { deps: Deposit[]; onRemove: (id: string) => void }) {
  if (!deps.length) return <span className="small">Ancora nessun versamento.</span>;
  return (
    <div className="card" style={{ gap: 0, padding: '4px 16px' }}>
      {deps.map((d, i) => (
        <div key={d.id} className="between" style={{ minHeight: 48, borderTop: i ? '1px solid #F1ECF5' : 0 }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 14, fontWeight: 600 }}>{dateLabel(new Date(d.date + 'T12:00'), true)}</span><span className="tiny">{d.note || 'Versamento'}</span></span>
          <span className="row" style={{ gap: 6 }}><b className="num" style={{ color: 'var(--green)' }}>+{eur(d.amount)}</b>
            {!d.moveId && <button className="link" aria-label="Togli versamento" onClick={() => onRemove(d.id)} style={{ color: 'var(--muted)' }}><Icon name="close" size={16} /></button>}</span>
        </div>
      ))}
    </div>
  );
}

function AddNow({ left, onAdd }: { left: number; onAdd: (v: number) => void }) {
  const [v, setV] = useState('');
  const n = parseAmount(v);
  if (left <= 0) return null;
  return (
    <div className="row">
      <input className="input num" inputMode="decimal" placeholder={`Aggiungi ora, es. ${Math.min(10, left)}`} value={v} onChange={(e) => setV(e.target.value)} aria-label="Importo da aggiungere ora" />
      <button className="btn small" disabled={!(n > 0)} onClick={() => { onAdd(Math.min(n, left)); setV(''); }}>Aggiungi</button>
    </div>
  );
}

const addDep = (amount: number): Deposit => ({ id: uid(), date: iso(new Date()), amount, note: 'Aggiunto a mano' });

function EventView({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (e: Event) => void }) {
  const { db, setPlan } = useStore();
  const e = db.plan.events.find((x) => x.id === id);
  if (!e) return null;
  const pd = db.settings.payDay;
  const i = eventInfo(e, pd);
  const up = (fn: (x: Event) => Event) => setPlan((p) => ({ ...p, events: p.events.map((x) => (x.id === id ? fn(x) : x)) }));
  return (
    <Sheet label={e.name} onClose={onClose}>
      <Head title={e.name} onClose={onClose} onEdit={() => onEdit(e)} />
      <span className="small">{dateLabel(i.next, true)} · {i.days === 0 ? 'oggi' : `tra ${i.days} giorni`}{e.recurring ? ' · ogni anno' : ''}</span>
      <Balance bg={e.color} saldo={i.saldo} target={e.budget} note={i.left <= 0 ? 'completo' : `mancano ${eur(i.left)}`} />
      <Info rows={[
        ['Quota mensile', <span key="q" className="row" style={{ gap: 8 }}><Stepper label="quota" onMinus={() => up((x) => ({ ...x, quota: Math.max(0, x.quota - 5) }))} onPlus={() => up((x) => ({ ...x, quota: x.quota + 5 }))} /><span className="num" style={{ minWidth: 54, textAlign: 'right' }}>{eur(e.quota)}</span></span>],
        ['Prossimo versamento', i.left <= 0 ? 'Nessuno, è pronto' : i.late ? 'Lo stipendio arriva dopo: aggiungi ora' : `${dateLabel(nextPayday(pd))} · ${eur(Math.min(e.quota, i.left))}`],
        ['Per arrivarci', i.left <= 0 ? '—' : i.late ? `${eur(i.left)} subito` : `${eur(i.suggested)} al mese per ${i.paydays} ${i.paydays === 1 ? 'mese' : 'mesi'}`],
      ]} />
      <AddNow left={i.left} onAdd={(v) => up((x) => ({ ...x, deposits: [...x.deposits, addDep(v)] }))} />
      <h3 className="h2" style={{ fontSize: 15 }}>Versamenti</h3>
      <Deposits deps={i.deps} onRemove={(d) => up((x) => ({ ...x, deposits: x.deposits.filter((y) => y.id !== d) }))} />
    </Sheet>
  );
}

function AnnualView({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (a: Annual) => void }) {
  const { db, setPlan } = useStore();
  const a = db.plan.annual.find((x) => x.id === id);
  if (!a) return null;
  const i = annualInfo(a, db.settings.payDay);
  const up = (fn: (x: Annual) => Annual) => setPlan((p) => ({ ...p, annual: p.annual.map((x) => (x.id === id ? fn(x) : x)) }));
  return (
    <Sheet label={a.name} onClose={onClose}>
      <Head title={a.name} onClose={onClose} onEdit={() => onEdit(a)} />
      <span className="small">Scade a {MONTHS[a.month]} {i.due.getFullYear()}</span>
      <Balance bg="#C7DEF5" saldo={i.saldo} target={a.amount} note={i.left <= 0 ? 'coperta' : `mancano ${eur(i.left)}`} />
      <Info rows={[
        ['Quota normale', `${eur(i.quota)} al mese`],
        ['Questo mese', i.left <= 0 ? 'Niente, è coperta' : `${eur(i.quotaNow)}${i.behind ? ' (in ritardo, recupero)' : ''}`],
        ['Prossimo versamento', i.left <= 0 ? '—' : dateLabel(nextPayday(db.settings.payDay))],
      ]} />
      <AddNow left={i.left} onAdd={(v) => up((x) => ({ ...x, deposits: [...x.deposits, addDep(v)] }))} />
      <h3 className="h2" style={{ fontSize: 15 }}>Versamenti</h3>
      <Deposits deps={i.deps} onRemove={(d) => up((x) => ({ ...x, deposits: x.deposits.filter((y) => y.id !== d) }))} />
    </Sheet>
  );
}

function PiggyView({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (g: Piggy) => void }) {
  const { db, setPlan } = useStore();
  const txs = useTxs();
  const trip = db.plan.trips.find((t) => t.piggyId === id);
  const ts = trip ? tripStats(db, txs, trip) : null;
  const g = db.plan.piggies.find((x) => x.id === id);
  if (!g) return null;
  const i = piggyInfo(g, db.settings.payDay);
  const up = (fn: (x: Piggy) => Piggy) => setPlan((p) => ({ ...p, piggies: p.piggies.map((x) => (x.id === id ? fn(x) : x)) }));
  return (
    <Sheet label={g.name} onClose={onClose}>
      <Head title={g.name} onClose={onClose} onEdit={() => onEdit(g)} />
      <Balance bg={g.color} saldo={i.saldo} target={g.target} note={i.left <= 0 ? 'raggiunto' : `mancano ${eur(i.left)}`} />
      <Info rows={[
        ['Quota mensile', <span key="q" className="row" style={{ gap: 8 }}><Stepper label="quota" onMinus={() => up((x) => ({ ...x, quota: Math.max(0, x.quota - 10) }))} onPlus={() => up((x) => ({ ...x, quota: x.quota + 10 }))} /><span className="num" style={{ minWidth: 54, textAlign: 'right' }}>{eur(g.quota)}</span></span>],
        ['Previsione', i.eta],
        ['Prossimo versamento', i.left <= 0 || g.quota <= 0 ? '—' : `${dateLabel(nextPayday(db.settings.payDay))} · ${eur(i.quotaNow)}`],
      ]} />
      {trip && ts && (
        <div className="card" style={{ background: 'var(--primary-soft)', border: 0, gap: 6 }}>
          <span className="row" style={{ gap: 8, fontWeight: 700 }}><span className="dot" style={{ background: trip.color }} />Viaggio collegato: {trip.name}</span>
          <span style={{ fontSize: 14 }}>{ts.spent > 0 ? `Speso finora ${eur(Math.round(ts.spent))}: il salvadanaio ne copre il ${Math.min(100, Math.round((i.saldo / ts.spent) * 100))}%.` : 'Nessuna spesa ancora: quando parti, scegli il viaggio in Nuova spesa.'}</span>
          {ts.spent > i.saldo && <span className="tiny">Mancano {eur(Math.round(ts.spent - i.saldo))} per coprire tutto con il salvadanaio.</span>}
          <span className="tiny">Lo trovi in Analisi, scheda Viaggi.</span>
        </div>
      )}
      <AddNow left={i.left} onAdd={(v) => up((x) => ({ ...x, deposits: [...x.deposits, addDep(v)] }))} />
      <h3 className="h2" style={{ fontSize: 15 }}>Versamenti</h3>
      <Deposits deps={i.deps} onRemove={(d) => up((x) => ({ ...x, deposits: x.deposits.filter((y) => y.id !== d) }))} />
    </Sheet>
  );
}

// ---------------- Moduli ----------------

function FormShell({ title, children, onClose, onSave, canSave, onDelete }: { title: string; children: ReactNode; onClose: () => void; onSave: () => void; canSave: boolean; onDelete?: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Sheet label={title} onClose={onClose}>
      <Head title={title} onClose={onClose} />
      <div className="card">{children}</div>
      <button className="btn" disabled={!canSave} onClick={() => { onSave(); onClose(); }}>Salva</button>
      {onDelete && (sure
        ? <div className="row"><button className="btn ghost small" onClick={() => setSure(false)}>Annulla</button><button className="btn small" style={{ background: 'var(--red)' }} onClick={() => { onDelete(); onClose(); }}>Elimina davvero</button></div>
        : <button className="link" style={{ color: 'var(--red)', alignSelf: 'center' }} onClick={() => setSure(true)}>Elimina</button>)}
    </Sheet>
  );
}

const DAY_OPTS = Array.from({ length: 28 }, (_, i) => i + 1);

function FixedForm({ item, onClose }: { item?: Fixed; onClose: () => void }) {
  const { db, setPlan } = useStore();
  const out = db.categories.filter((c) => c.kind === 'out');
  const [name, setName] = useState(item?.name || '');
  const [amount, setAmount] = useState(item ? String(item.amount).replace('.', ',') : '');
  const [day, setDay] = useState(item?.day ?? 1);
  const [catId, setCatId] = useState(item?.catId || 'casa');
  const [method, setMethod] = useState(item?.method || 'Bonifico');
  const v = parseAmount(amount);
  const save = () => setPlan((p) => {
    const f: Fixed = { id: item?.id || uid(), name: name.trim(), amount: v, day, catId, method, active: item?.active ?? true, since: item?.since || iso(new Date()) };
    return { ...p, fixed: item ? p.fixed.map((x) => (x.id === f.id ? f : x)) : [...p.fixed, f] };
  });
  return (
    <FormShell title={item ? 'Modifica spesa fissa' : 'Nuova spesa fissa'} onClose={onClose} onSave={save} canSave={!!name.trim() && v > 0}
      onDelete={item ? () => setPlan((p) => ({ ...p, fixed: p.fixed.filter((x) => x.id !== item.id) })) : undefined}>
      <label className="label">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Telefono" /></label>
      <div className="grid2">
        <label className="label">Importo al mese<input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="€" /></label>
        <label className="label">Giorno<select className="input" value={day} onChange={(e) => setDay(Number(e.target.value))}>{DAY_OPTS.map((d) => <option key={d} value={d}>Il {d}</option>)}<option value={0}>Fine mese</option></select></label>
      </div>
      <div className="grid2">
        <label className="label">Categoria<select className="input" value={catId} onChange={(e) => setCatId(e.target.value)}>{out.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="label">Pagamento<select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}<option>Addebito</option></select></label>
      </div>
      <span className="tiny">Il giorno della scadenza la segno io tra i movimenti, così il disponibile è sempre giusto.</span>
    </FormShell>
  );
}

function AnnualForm({ item, onClose }: { item?: Annual; onClose: () => void }) {
  const { setPlan } = useStore();
  const [name, setName] = useState(item?.name || '');
  const [amount, setAmount] = useState(item ? String(item.amount).replace('.', ',') : '');
  const [month, setMonth] = useState(item?.month ?? new Date().getMonth());
  const v = parseAmount(amount);
  const save = () => setPlan((p) => {
    const a: Annual = { id: item?.id || uid(), name: name.trim(), amount: v, month, deposits: item?.deposits || [] };
    return { ...p, annual: item ? p.annual.map((x) => (x.id === a.id ? a : x)) : [...p.annual, a] };
  });
  return (
    <FormShell title={item ? 'Modifica spesa annuale' : 'Nuova spesa annuale'} onClose={onClose} onSave={save} canSave={!!name.trim() && v > 0}
      onDelete={item ? () => setPlan((p) => ({ ...p, annual: p.annual.filter((x) => x.id !== item.id) })) : undefined}>
      <label className="label">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Bollo auto" /></label>
      <div className="grid2">
        <label className="label">Importo all’anno<input className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="€" /></label>
        <label className="label">Scade a<select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
      </div>
      <span className="tiny">{v > 0 ? `Quota: ${eur(Math.round((v / 12) * 100) / 100)} al mese, da spostare con lo stipendio.` : 'La divido in 12 quote mensili.'}</span>
    </FormShell>
  );
}

function ColorPick({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
      {PASTELS.map((c) => <button key={c} aria-label="Colore" onClick={() => onChange(c)} style={{ width: 34, height: 34, borderRadius: '50%', background: c, border: value === c ? '3px solid var(--ink)' : '1px solid var(--line)' }} />)}
    </div>
  );
}

function EventForm({ item, onClose }: { item?: Event; onClose: () => void }) {
  const { db, setPlan } = useStore();
  const now = new Date();
  const [name, setName] = useState(item?.name || '');
  const [date, setDate] = useState(item ? iso(new Date(item.year || now.getFullYear(), item.month, item.day)) : '');
  const [recurring, setRecurring] = useState(item?.recurring ?? true);
  const [budget, setBudget] = useState(item ? String(item.budget) : '');
  const [quota, setQuota] = useState(item ? String(item.quota) : '');
  const [color, setColor] = useState(item?.color || PASTELS[4]);
  const b = parseAmount(budget);
  const d = date ? new Date(date + 'T12:00') : null;
  const draft: Event | null = d && b > 0 ? { id: 'x', name, day: d.getDate(), month: d.getMonth(), recurring, year: d.getFullYear(), budget: b, quota: 0, color, deposits: item?.deposits || [] } : null;
  const dInfo = draft ? eventInfo(draft, db.settings.payDay) : null;
  const late = !!dInfo?.late;
  const sugg = !dInfo ? 0 : late ? (recurring ? Math.ceil(b / 12) : 0) : dInfo.suggested;
  const q = quota.trim() ? parseAmount(quota) : sugg;
  const save = () => setPlan((p) => {
    const e: Event = { ...(draft as Event), id: item?.id || uid(), name: name.trim(), quota: Number.isFinite(q) ? q : sugg };
    return { ...p, events: item ? p.events.map((x) => (x.id === e.id ? e : x)) : [...p.events, e] };
  });
  return (
    <FormShell title={item ? 'Modifica festa' : 'Nuova festa o persona'} onClose={onClose} onSave={save} canSave={!!name.trim() && !!draft}
      onDelete={item ? () => setPlan((p) => ({ ...p, events: p.events.filter((x) => x.id !== item.id) })) : undefined}>
      <label className="label">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Compleanno della mamma" /></label>
      <div className="grid2">
        <label className="label">Data<input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="label">Budget regalo<input className="input num" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="€" /></label>
      </div>
      <div className="between"><span style={{ fontSize: 14, fontWeight: 600 }}>Si ripete ogni anno</span><Switch on={recurring} onClick={() => setRecurring(!recurring)} label="Ogni anno" /></div>
      <label className="label">Quota al mese<input className="input num" inputMode="decimal" value={quota} onChange={(e) => setQuota(e.target.value)} placeholder={sugg ? `Consigliata: ${sugg} €` : '€'} /></label>
      {draft && <span className="tiny">{late ? `Arriva prima del prossimo stipendio: i soldi li aggiungi subito dal dettaglio.${recurring && sugg ? ` Da gennaio metto da parte ${eur(sugg)} al mese per l’anno prossimo.` : ''}` : `Con ${eur(sugg)} al mese ci arrivi in tempo.`}</span>}
      <span style={{ fontSize: 13, fontWeight: 600 }}>Colore</span>
      <ColorPick value={color} onChange={setColor} />
    </FormShell>
  );
}

function PiggyForm({ item, onClose }: { item?: Piggy; onClose: () => void }) {
  const { db, setPlan } = useStore();
  const linkedNow = item ? db.plan.trips.find((t) => t.piggyId === item.id)?.id || '' : '';
  const [link, setLink] = useState<string>(linkedNow);
  const [name, setName] = useState(item?.name || '');
  const [target, setTarget] = useState(item ? String(item.target) : '');
  const [quota, setQuota] = useState(item ? String(item.quota) : '');
  const [start, setStart] = useState('');
  const [color, setColor] = useState(item?.color || PASTELS[5]);
  const t = parseAmount(target);
  const q = parseAmount(quota);
  const s0 = parseAmount(start);
  const save = () => setPlan((p) => {
    const deposits = item?.deposits || (s0 > 0 ? [{ id: uid(), date: iso(new Date()), amount: s0, note: 'Saldo iniziale' }] : []);
    const g: Piggy = { id: item?.id || uid(), name: name.trim(), target: t, quota: Number.isFinite(q) ? q : 0, color, deposits };
    let trips = p.trips.map((tr) => (tr.piggyId === g.id && tr.id !== link ? { ...tr, piggyId: undefined } : tr));
    if (link === 'new') trips = [...trips, { id: uid(), name: name.trim().replace(/^viaggio (a|in|per)\s+/i, ''), color, budget: t, done: false, createdAt: new Date().toISOString(), piggyId: g.id }];
    else if (link) trips = trips.map((tr) => (tr.id === link ? { ...tr, piggyId: g.id, budget: t } : tr));
    return { ...p, piggies: item ? p.piggies.map((x) => (x.id === g.id ? g : x)) : [...p.piggies, g], trips };
  });
  const freeTrips = db.plan.trips.filter((tr) => !tr.done && (!tr.piggyId || tr.piggyId === item?.id));
  return (
    <FormShell title={item ? 'Modifica salvadanaio' : 'Nuovo salvadanaio'} onClose={onClose} onSave={save} canSave={!!name.trim() && t > 0}
      onDelete={item ? () => setPlan((p) => ({ ...p, piggies: p.piggies.filter((x) => x.id !== item.id), trips: p.trips.map((tr) => (tr.piggyId === item.id ? { ...tr, piggyId: undefined } : tr)) })) : undefined}>
      <label className="label">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Viaggio a Lanzarote" /></label>
      <div className="grid2">
        <label className="label">Obiettivo<input className="input num" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="€" /></label>
        <label className="label">Quota al mese<input className="input num" inputMode="decimal" value={quota} onChange={(e) => setQuota(e.target.value)} placeholder="€" /></label>
      </div>
      {!item && <label className="label">Hai già qualcosa da parte? (facoltativo)<input className="input num" inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} placeholder="€" /></label>}
      <label className="label">È per un viaggio?
        <select className="input" value={link} onChange={(e) => {
          const v = e.target.value; setLink(v);
          const tr = db.plan.trips.find((x) => x.id === v);
          if (tr) { if (tr.budget > 0) setTarget(String(tr.budget)); if (!name.trim()) setName(`Viaggio: ${tr.name}`); setColor(tr.color); }
        }}>
          <option value="">No</option>
          {freeTrips.map((tr) => <option key={tr.id} value={tr.id}>Collega a: {tr.name}</option>)}
          <option value="new">Sì, crea anche il viaggio</option>
        </select>
      </label>
      {link && <span className="tiny">Obiettivo del salvadanaio e budget del viaggio restano uguali: se cambi uno, si aggiorna anche l’altro.</span>}
      <span style={{ fontSize: 13, fontWeight: 600 }}>Colore</span>
      <ColorPick value={color} onChange={setColor} />
    </FormShell>
  );
}

// ---------------- Piccoli comandi ----------------

export function Stepper({ onMinus, onPlus, label }: { onMinus: () => void; onPlus: () => void; label: string }) {
  const st = { width: 36, height: 36, borderRadius: 11, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 18, lineHeight: 1 } as const;
  return (
    <span className="row" style={{ gap: 6, flex: 'none' }}>
      <button aria-label={`Meno, ${label}`} style={st} onClick={onMinus}>−</button>
      <button aria-label={`Più, ${label}`} style={st} onClick={onPlus}>+</button>
    </span>
  );
}

export function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={onClick} style={{ width: 50, height: 30, borderRadius: 999, border: 0, background: on ? 'var(--primary)' : '#D9D4E2', position: 'relative', padding: 0, flex: 'none' }}>
      <span style={{ position: 'absolute', top: 4, left: on ? 24 : 4, width: 22, height: 22, borderRadius: '50%', background: '#fff', transition: 'left .15s' }} />
    </button>
  );
}
