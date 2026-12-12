import { useEffect, useRef, useState } from 'react';
import { eur, iso, periodFor, dayLabel, type Tx } from './model';
import { fixedDue } from './plan';
import { useStore, useTxs } from './store';
import { Icon, Sheet, Toast } from './ui';
import Setup from './screens/Setup';
import Onboarding from './screens/Onboarding';
import Home from './screens/Home';
import Movimenti from './screens/Movimenti';
import Add from './screens/Add';
import Impostazioni from './screens/Impostazioni';
import Pianifica from './screens/Pianifica';
import Analisi from './screens/Analisi';
import Revisione from './screens/Revisione';
import { lockConf, unlock } from './lock';
import { summarize } from './calc';

type Tab = 'home' | 'mov' | 'pia' | 'ana' | 'imp';

// evita doppioni se lo stesso controllo parte due volte di fila
const autoDone = new Set<string>();

export default function App() {
  const { conn, ready, db } = useStore();
  if (!conn) return <Setup />;
  if (!ready) return <div className="main" style={{ justifyContent: 'center', alignItems: 'center', minHeight: '100dvh' }}><span className="small">Carico i tuoi dati…</span></div>;
  if (!db.settings.onboarded) return <Onboarding />;
  return <Locked><Shell /></Locked>;
}

function Locked({ children }: { children: React.ReactNode }) {
  // Face ID: blocca all'apertura e quando torni dopo un po'.
  const [locked, setLocked] = useState(() => !!lockConf());
  const hiddenAt = useRef(0);
  const tried = useRef(false);
  const tryUnlock = async () => { if (await unlock()) setLocked(false); };
  useEffect(() => {
    const onVis = () => {
      const c = lockConf();
      if (!c) return;
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current >= c.after * 60000) { setLocked(true); tried.current = false; }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useEffect(() => { if (locked && !tried.current && document.visibilityState === 'visible') { tried.current = true; void tryUnlock(); } }, [locked]);
  if (!locked) return <>{children}</>;
  return (
    <div className="main" style={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 18 }}>
      <span style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--lilac)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={30} color="#2E2A3B" /></span>
      <h1 className="h1">Le mie finanze</h1>
      <span className="small">L’app è bloccata</span>
      <button className="btn" onClick={() => void tryUnlock()}>Sblocca con Face ID</button>
    </div>
  );
}

function useAutoIncome() {
  // Il giorno dello stipendio aggiunge da sola l'entrata fissa del mese (una volta sola).
  const { db, addTx } = useStore();
  const txs = useTxs();
  useEffect(() => {
    const s = db.settings;
    if (!s.onboarded || !s.incomeFixed) return;
    const p = periodFor(new Date(), s.payDay);
    const start = iso(p.start);
    if (s.startPeriod && s.startPeriod.start === start) return; // primo mese: si parte da "quanto ti resta"
    const has = db.transactions.some((t) => t.catId === 'fissa' && t.source === 'auto' && t.date === start);
    const key = 'in:' + start;
    if (has || autoDone.has(key)) return;
    autoDone.add(key);
    addTx({ kind: 'in', amount: s.incomeFixed, catId: 'fissa', sub: 'Stipendio', method: 'Bonifico', note: 'Entrata fissa', date: start, source: 'auto' });
  }, [db.settings, db.transactions, txs.length]); // eslint-disable-line react-hooks/exhaustive-deps
}

function useAutoFixed() {
  // Le spese fisse attive diventano un movimento il giorno in cui scadono.
  const { db, addTx } = useStore();
  useEffect(() => {
    const s = db.settings;
    if (!s.onboarded) return;
    const since = s.startPeriod?.at || '';
    for (const f of db.plan.fixed) {
      if (!f.active) continue;
      const { due, paid } = fixedDue(f, s.payDay);
      const d = iso(due);
      if (!paid || d < f.since || d < since) continue;
      if (db.transactions.some((t) => t.fixedId === f.id && t.date === d) || autoDone.has(f.id + d)) continue;
      autoDone.add(f.id + d);
      addTx({ kind: 'out', amount: f.amount, catId: f.catId, note: f.name, method: f.method, date: d, source: 'auto', fixedId: f.id });
    }
  }, [db.plan.fixed, db.transactions, db.settings]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Shell() {
  const { sync, syncMsg, removeTx, restoreTx, resolveInbox, loadInbox, db } = useStore();
  const txsAll = useTxs();
  const [tab, setTab] = useState<Tab>('home');
  const [adding, setAdding] = useState(false);
  const [prefill, setPrefill] = useState<{ tx: Partial<Tx>; issue?: number } | null>(null);
  const [review, setReview] = useState(false);
  useEffect(() => {
    // aperta da una notifica: ?add=1, ?tab=pia, ?inbox=1
    const q = new URLSearchParams(location.search);
    if (!q.toString()) return;
    const t = q.get('tab');
    if (t === 'pia' || t === 'mov' || t === 'ana') setTab(t);
    if (q.get('add')) setAdding(true);
    if (q.get('inbox')) { setTab('home'); void loadInbox(); }
    if (q.get('review')) setReview(true);
    history.replaceState(null, '', location.pathname);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const budgetNote = (tx: Tx) => {
    // dopo una spesa: avviso se la categoria supera l'80% o il 100% del budget
    const lim = db.budgets[tx.catId];
    if (tx.kind !== 'out' || !lim) return '';
    const m = summarize(db, [...txsAll.filter((x) => x.id !== tx.id), tx], new Date(), 0);
    const spent = m.byCat.find((c) => c.catId === tx.catId)?.total || 0;
    const before = spent - tx.amount;
    const name = db.categories.find((c) => c.id === tx.catId)?.name || '';
    if (spent > lim && before <= lim) return ` · ${name}: budget superato`;
    if (spent >= lim * 0.8 && before < lim * 0.8) return ` · ${name} all’${Math.round((spent / lim) * 100)}% del budget`;
    return '';
  };
  const [editing, setEditing] = useState<Tx | null>(null);
  const [open, setOpen] = useState<Tx | null>(null);
  const [toast, setToast] = useState<{ text: string; action?: string; onAction?: () => void } | null>(null);
  useAutoIncome();
  useAutoFixed();

  const tabs: { id: Tab | 'add'; label: string; icon: string }[] = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'mov', label: 'Movimenti', icon: 'list' },
    { id: 'add', label: 'Aggiungi', icon: 'plus' },
    { id: 'pia', label: 'Pianifica', icon: 'cal' },
    { id: 'ana', label: 'Analisi', icon: 'chart' },
  ];
  const go = (id: Tab | 'add') => (id === 'add' ? setAdding(true) : (setReview(false), setTab(id)));
  const statusClass = sync === 'error' ? 'err' : sync === 'offline' || sync === 'saving' || sync === 'loading' ? 'warn' : '';
  const statusText = { idle: 'Pronto', loading: 'Aggiorno…', saving: 'Salvo…', saved: 'Salvato su GitHub', offline: 'Offline', error: 'Errore di salvataggio' }[sync];

  return (
    <div className="app">
      <nav className="side" aria-label="Menu">
        <div className="row" style={{ padding: '0 12px 18px', fontWeight: 800, fontSize: 18 }}>
          <span style={{ width: 32, height: 32, borderRadius: 10, background: 'var(--lilac)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="chart" size={18} color="#2E2A3B" /></span>
          Le mie finanze
        </div>
        <button className="btn small" style={{ marginBottom: 10 }} onClick={() => setAdding(true)}><Icon name="plus" size={18} /> Nuovo movimento</button>
        {tabs.filter((t) => t.id !== 'add').map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => go(t.id)}><Icon name={t.icon} />{t.label}</button>
        ))}
        <div style={{ flex: 1 }} />
        <button className={`tab ${tab === 'imp' ? 'on' : ''}`} onClick={() => go('imp')}><Icon name="gear" />Impostazioni</button>
        <span className={`status ${statusClass}`} style={{ padding: '8px 12px' }}>{statusText}</span>
      </nav>

      <main className="main">
        <div className="between" style={{ minHeight: 20 }}>
          <span className={`status ${statusClass}`} title={syncMsg}>{statusText}</span>
          {tab !== 'imp' && <button className="link" aria-label="Impostazioni" onClick={() => go('imp')} style={{ color: 'var(--ink)' }}><Icon name="gear" /></button>}
        </div>
        {syncMsg && <div className="card" style={{ background: '#F6E7B0', border: 0, fontSize: 14 }}>{syncMsg}</div>}
        <InstallHint />
        {review && <Revisione onClose={() => { setReview(false); setTab('home'); }} onConfirm={(tx, issue) => setPrefill({ tx, issue })} onAddFor={(date) => setPrefill({ tx: { kind: 'out', date } })} />}
        {!review && tab === 'home' && <Home onReview={() => setReview(true)} onConfirm={(tx, issue) => setPrefill({ tx, issue })} onAdd={() => setAdding(true)} onOpen={setOpen} onAll={() => setTab('mov')} onPlan={() => setTab('pia')} />}
        {!review && tab === 'mov' && <Movimenti onOpen={setOpen} />}
        {!review && tab === 'pia' && <Pianifica toast={setToast} />}
        {!review && tab === 'ana' && <Analisi />}
        {!review && tab === 'imp' && <Impostazioni onBack={() => setTab('home')} onReview={() => setReview(true)} />}
      </main>

      <nav className="tabbar" aria-label="Menu">
        {tabs.map((t) => (
          <button key={t.id} aria-label={t.label} className={`tab ${t.id === 'add' ? 'plus' : ''} ${tab === t.id ? 'on' : ''}`} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={t.id === 'add' ? 26 : 22} />{t.id !== 'add' && t.label}
          </button>
        ))}
      </nav>

      {(adding || editing || prefill) && (
        <Sheet label="Nuovo movimento" onClose={() => { setAdding(false); setEditing(null); setPrefill(null); }}>
          <Add key={prefill ? 'p' + (prefill.issue ?? prefill.tx.date) : editing ? editing.id : 'new'} edit={editing || undefined} prefill={prefill?.tx} onClose={() => { setAdding(false); setEditing(null); setPrefill(null); }}
            onDone={(tx, isNew) => {
              if (prefill?.issue) void resolveInbox(prefill.issue);
              setAdding(false); setEditing(null); setPrefill(null);
              setToast(isNew
                ? { text: `${tx.kind === 'out' ? 'Spesa' : 'Entrata'} salvata: ${eur(tx.amount)}${budgetNote(tx)}`, action: 'Annulla', onAction: () => removeTx(tx.id) }
                : { text: 'Modifiche salvate' + budgetNote(tx) });
            }} />
        </Sheet>
      )}

      {open && <Detail t={open} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null); }}
        onDelete={() => { removeTx(open.id); const id = open.id; setOpen(null); setToast({ text: 'Movimento eliminato', action: 'Annulla', onAction: () => restoreTx(id) }); }} />}

      {toast && <Toast key={toast.text + Date.now()} text={toast.text} action={toast.action} onAction={toast.onAction} onClose={() => setToast(null)} />}
    </div>
  );
}

function Detail({ t, onClose, onEdit, onDelete }: { t: Tx; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const { db } = useStore();
  const c = db.categories.find((x) => x.id === t.catId);
  const rows: [string, string | undefined][] = [
    ['Data', dayLabel(t.date)], ['Categoria', c?.name], ['Sottocategoria', t.sub], ['Pagamento', t.method], ['Nota', t.note],
    ['Inserita', t.source === 'auto' ? 'in automatico (entrata fissa)' : t.source === 'applepay' ? 'da Apple Pay' : 'a mano'],
  ];
  return (
    <Sheet label="Dettaglio movimento" onClose={onClose}>
      <div className="between"><span className="small">{t.kind === 'out' ? 'Uscita' : 'Entrata'}</span><button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button></div>
      <div className="row"><span className="tile" style={{ background: c?.color, width: 52, height: 52 }} /><span style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 18, fontWeight: 700 }}>{t.note || t.sub || c?.name}</span>
        <span className="num" style={{ fontSize: 30, fontWeight: 800, color: t.kind === 'out' ? 'var(--red)' : 'var(--green)' }}>{eur(t.kind === 'out' ? -t.amount : t.amount, { sign: true })}</span>
      </span></div>
      <div className="card" style={{ gap: 0, padding: '4px 16px' }}>
        {rows.filter(([, v]) => v).map(([k, v], i) => (
          <div key={k} className="between" style={{ minHeight: 46, borderTop: i ? '1px solid #F1ECF5' : 0, fontSize: 14 }}><span className="small">{k}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{v}</span></div>
        ))}
      </div>
      <div className="row">
        <button className="btn ghost" style={{ flex: 1, color: 'var(--red)' }} onClick={onDelete}><Icon name="trash" size={18} /> Elimina</button>
        <button className="btn" style={{ flex: 1 }} onClick={onEdit}>Modifica</button>
      </div>
    </Sheet>
  );
}

function InstallHint() {
  const [hide, setHide] = useState(() => localStorage.getItem('tf-hint') === '1');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
  if (hide || !ios || standalone) return null;
  return (
    <div className="card" style={{ background: 'var(--primary-soft)', border: 0 }}>
      <span style={{ fontWeight: 700 }}>Installa l’app sulla Home</span>
      <span style={{ fontSize: 14 }}>In Safari tocca Condividi, poi “Aggiungi alla schermata Home”. Così si apre a tutto schermo e potrà mandarti le notifiche.</span>
      <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { localStorage.setItem('tf-hint', '1'); setHide(true); }}>Ho capito</button>
    </div>
  );
}
