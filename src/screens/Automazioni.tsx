import { useEffect, useState } from 'react';
import { NOTIFY_LABELS, type NotifyKey } from '../model';
import { useStore } from '../store';
import { closeIssueSafe, createIssue } from '../github';
import { currentEndpoint, isIOS, isStandalone, pushSupported, subscribePush, unsubscribePush } from '../push';
import { disableLock, enableLock, lockAvailable, lockConf, setLockAfter } from '../lock';
import { Icon, Sheet } from '../ui';
import { Switch } from './Pianifica';

// Impostazioni delle automazioni: notifiche, Face ID, Apple Pay.

export function Notifiche() {
  const { db, conn, setSettings } = useStore();
  const s = db.settings;
  const subs = s.push?.subs || [];
  const [mine, setMine] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void currentEndpoint().then(setMine); }, []);
  const here = !!mine && subs.some((x) => x.endpoint === mine);
  const pref = (k: NotifyKey) => s.notify?.[k] !== false;
  const needsHome = isIOS() && !isStandalone();

  const activate = async () => {
    setBusy(true); setMsg('');
    try {
      const sub = await subscribePush();
      setSettings({ push: { subs: [...subs.filter((x) => x.endpoint !== sub.endpoint), sub] } });
      setMine(sub.endpoint);
      setMsg('Fatto: su questo dispositivo le notifiche sono attive.');
    } catch (e) {
      setMsg((e as Error).message === 'permesso'
        ? 'Hai detto di no alle notifiche. Per cambiare: Impostazioni dell’iPhone, Notifiche, Le mie finanze.'
        : 'Non sono riuscita ad attivarle. Riprova tra poco.');
    }
    setBusy(false);
  };
  const deactivate = async () => {
    await unsubscribePush();
    setSettings({ push: { subs: subs.filter((x) => x.endpoint !== mine) } });
    setMine(null); setMsg('Notifiche spente su questo dispositivo.');
  };
  const test = async () => {
    if (!conn) return;
    setBusy(true);
    try { const i = await createIssue(conn, 'test-notifica', 'Notifica di prova dall’app'); setTimeout(() => void closeIssueSafe(conn, i.number), 4000); setMsg('Prova partita: la notifica arriva entro un paio di minuti.'); }
    catch { setMsg('Non riesco a mandare la prova: controlla la connessione.'); }
    setBusy(false);
  };

  return (
    <div className="card">
      <div className="row"><Icon name="bell" /><h2 className="h2">Notifiche</h2></div>
      {!pushSupported() || needsHome ? (
        <span style={{ fontSize: 14 }}>{needsHome
          ? 'Su iPhone le notifiche funzionano solo con l’app installata: in Safari tocca Condividi, poi “Aggiungi alla schermata Home”, e apri l’app da lì.'
          : 'Questo browser non riceve notifiche. Usa l’app installata sull’iPhone.'}</span>
      ) : here ? (
        <div className="between" style={{ fontSize: 14 }}><span><b>Attive</b> su questo dispositivo</span><button className="link" onClick={() => void deactivate()}>Spegni</button></div>
      ) : (
        <button className="btn" disabled={busy} onClick={() => void activate()}>Attiva le notifiche su questo dispositivo</button>
      )}
      {subs.length > 0 && <span className="tiny">Dispositivi che le ricevono: {subs.map((x) => x.device).join(', ')}</span>}
      {msg && <span style={{ fontSize: 14, color: 'var(--primary)' }}>{msg}</span>}

      {subs.length > 0 && <>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
          {NOTIFY_LABELS.map(([k, label, sub]) => (
            <div key={k} className="between" style={{ gap: 12 }}>
              <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontWeight: 600, fontSize: 14 }}>{label}</span><span className="tiny">{sub}</span></span>
              <Switch on={pref(k)} label={label} onClick={() => setSettings({ notify: { ...(s.notify || {}), [k]: !pref(k) } })} />
            </div>
          ))}
        </div>
        <button className="btn ghost small" disabled={busy} onClick={() => void test()} style={{ alignSelf: 'flex-start' }}>Manda una notifica di prova</button>
        <span className="tiny">Le notifiche partono alle 8 di mattina e alle 20 di sera (alle 9 e alle 21 con l’ora legale), quelle di Apple Pay subito. A volte arrivano con qualche minuto di ritardo.</span>
      </>}
    </div>
  );
}

export function FaceId() {
  const { db } = useStore();
  const [conf, setConf] = useState(lockConf());
  const [ok, setOk] = useState<boolean | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { void lockAvailable().then(setOk); }, []);
  const turnOn = async () => {
    setMsg('');
    try { await enableLock(db.settings.name); setConf(lockConf()); setMsg('Face ID attivo: lo chiedo quando apri l’app.'); }
    catch { setMsg('Face ID non attivato. Riprova.'); }
  };
  return (
    <div className="card">
      <div className="row"><Icon name="lock" /><h2 className="h2">Face ID</h2></div>
      {ok === false ? <span style={{ fontSize: 14 }}>Su questo dispositivo Face ID non è disponibile per l’app.</span> : <>
        <div className="between" style={{ gap: 12 }}>
          <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontWeight: 600, fontSize: 14 }}>Blocca l’app con Face ID</span><span className="tiny">Vale solo per questo dispositivo</span></span>
          <Switch on={!!conf} label="Blocca con Face ID" onClick={() => { if (conf) { disableLock(); setConf(null); setMsg(''); } else void turnOn(); }} />
        </div>
        {conf && (
          <label className="label">Chiedi Face ID quando torni dopo
            <select className="input" value={conf.after} onChange={(e) => { setLockAfter(Number(e.target.value)); setConf(lockConf()); }}>
              <option value={0}>Subito</option><option value={1}>1 minuto</option><option value={5}>5 minuti</option><option value={30}>30 minuti</option>
            </select>
          </label>
        )}
        {msg && <span style={{ fontSize: 14, color: 'var(--primary)' }}>{msg}</span>}
      </>}
    </div>
  );
}

export function ApplePay() {
  const [open, setOpen] = useState(false);
  return (
    <div className="card">
      <div className="row"><Icon name="card" /><h2 className="h2">Spese Apple Pay automatiche</h2></div>
      <span style={{ fontSize: 14 }}>Ogni volta che paghi con l’iPhone, la spesa arriva qui in “Da confermare”: scegli la categoria e basta.</span>
      <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>Come si attiva</button>
      {open && <ApplePayGuide onClose={() => setOpen(false)} />}
    </div>
  );
}

function CopyRow({ label, value, shown }: { label: string; value: string; shown?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="row" style={{ background: 'var(--bg)', borderRadius: 12, padding: '8px 10px', gap: 8 }}>
      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
        <span className="tiny">{label}</span>
        <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shown ?? value}</span>
      </span>
      <button className="btn ghost small" style={{ minHeight: 34, padding: '4px 10px' }} onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* niente */ } }}>
        <Icon name={done ? 'check' : 'copy'} size={16} />{done ? 'Copiato' : 'Copia'}
      </button>
    </div>
  );
}

function ApplePayGuide({ onClose }: { onClose: () => void }) {
  const { conn } = useStore();
  if (!conn) return null;
  const url = `https://api.github.com/repos/${conn.repo}/issues`;
  const step = (n: number, title: string, body: React.ReactNode) => (
    <div style={{ display: 'flex', gap: 12 }}>
      <span style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--primary)', color: '#fff', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1, fontSize: 14 }}><b>{title}</b>{body}</span>
    </div>
  );
  return (
    <Sheet label="Attiva Apple Pay automatico" onClose={onClose}>
      <div className="between"><h2 className="h2">Apple Pay automatico</h2><button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button></div>
      <span className="small">Si fa una volta sola nell’app Comandi dell’iPhone. Tieni aperta questa pagina per copiare i valori.</span>
      {step(1, 'Crea l’automazione', <span>Apri <b>Comandi</b>, tab <b>Automazione</b>, tocca <b>+</b> e scegli <b>Transazione</b>. Seleziona le tue carte, scegli <b>Esegui immediatamente</b> e tocca <b>Avanti</b>, poi <b>Nuova automazione vuota</b>.</span>)}
      {step(2, 'Aggiungi “Testo”', <span>Cerca l’azione <b>Testo</b> e scrivi, inserendo le variabili dell’automazione (tocca sopra la tastiera): <b>Esercente</b> | <b>Importo</b> | <b>Nome</b> della carta. Con la barra verticale in mezzo, così: <i>Esercente | Importo | Carta</i>.</span>)}
      {step(3, 'Aggiungi “Ottieni contenuto dell’URL”', <>
        <span>Nel campo URL incolla:</span>
        <CopyRow label="URL" value={url} />
        <span>Tocca la freccia per aprire le opzioni. Metodo: <b>POST</b>. In <b>Intestazioni</b> aggiungi due righe:</span>
        <CopyRow label="Chiave 1" value="Authorization" />
        <CopyRow label="Valore 1: la tua chiave, già con “Bearer” davanti" value={`Bearer ${conn.token}`} shown="Bearer ••••••••••••" />
        <CopyRow label="Chiave 2" value="Accept" />
        <CopyRow label="Valore 2" value="application/vnd.github+json" />
        <span>In <b>Corpo richiesta</b> scegli <b>JSON</b> e aggiungi due campi di tipo Testo:</span>
        <CopyRow label="Campo 1: chiave" value="title" />
        <CopyRow label="Campo 1: valore" value="applepay" />
        <CopyRow label="Campo 2: chiave" value="body" />
        <span>Come valore del campo 2 scegli la variabile <b>Testo</b> del passo 2.</span>
      </>)}
      {step(4, 'Prova', <span>Tocca <b>Fine</b>. Al prossimo pagamento con Apple Pay ti arriva la notifica e la spesa compare in Home, in “Da confermare”.</span>)}
      <span className="tiny">La chiave resta solo nell’iPhone e nell’app Comandi. Non incollarla in chat o in altri posti.</span>
    </Sheet>
  );
}

