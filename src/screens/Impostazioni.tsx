import { useState } from 'react';
import { eur, parseAmount } from '../model';
import { useStore } from '../store';
import { Icon } from '../ui';
import { ApplePay, FaceId, Notifiche } from './Automazioni';
import { Categorie } from './Categorie';

const DAYS = [1, 5, 10, 15, 20, 25, 26, 27, 28, 0];

export default function Impostazioni({ onBack, onReview }: { onBack: () => void; onReview: () => void }) {
  const { db, conn, setSettings, disconnect, refresh, sync } = useStore();
  const s = db.settings;
  const [income, setIncome] = useState(String(s.incomeFixed).replace('.', ','));
  const [confirmOut, setConfirmOut] = useState(false);
  const toggle = (on: boolean, fn: () => void, label: string) => (
    <button role="switch" aria-checked={on} aria-label={label} onClick={fn} style={{ width: 50, height: 30, borderRadius: 999, border: 0, background: on ? 'var(--primary)' : '#D9D4E2', position: 'relative', padding: 0, flex: 'none' }}>
      <span style={{ position: 'absolute', top: 4, left: on ? 24 : 4, width: 22, height: 22, borderRadius: '50%', background: '#fff', transition: 'left .15s' }} />
    </button>
  );

  return (
    <>
      <div className="row"><button className="link" aria-label="Indietro" onClick={onBack} style={{ color: 'var(--ink)' }}><Icon name="back" /></button><h1 className="h1">Impostazioni</h1></div>

      <div className="card">
        <h2 className="h2">Entrate</h2>
        <label className="label">Entrata fissa al mese
          <input className="input num" inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)}
            onBlur={() => { const v = parseAmount(income); if (Number.isFinite(v) && v !== s.incomeFixed) setSettings({ incomeFixed: v }); }} />
        </label>
        <label className="label">Giorno di accredito
          <select className="input" value={s.payDay} onChange={(e) => setSettings({ payDay: Number(e.target.value) })}>
            {DAYS.map((d) => <option key={d} value={d}>{d === 0 ? 'Ultimo giorno del mese' : d === 1 ? '1 (mese di calendario)' : `Il ${d} del mese`}</option>)}
          </select>
        </label>
        <span className="tiny">Il giorno dello stipendio l’app aggiunge da sola l’entrata fissa di {eur(s.incomeFixed)}. I mesi passati non cambiano.</span>
      </div>

      <div className="card">
        <h2 className="h2">Abitudini</h2>
        <div className="between"><span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontWeight: 600, fontSize: 14 }}>Giorno senza movimenti = zero spese</span><span className="tiny">{s.zeroEmptyDays ? 'Nella revisione li conto da soli come zero' : 'Nella revisione ti chiedo di confermarli'}</span></span>
          {toggle(s.zeroEmptyDays, () => setSettings({ zeroEmptyDays: !s.zeroEmptyDays }), 'Giorno senza movimenti uguale zero spese')}</div>
        <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={onReview}>Fai la revisione della settimana</button>
        <span className="tiny">Te la propongo in Home la domenica e il lunedì{s.lastReview ? `; l’ultima l’hai chiusa il ${s.lastReview.split('-').reverse().slice(0, 2).join('/')}` : ''}.</span>
      </div>

      <Categorie />

      <Notifiche />
      <ApplePay />
      <FaceId />

      <div className="card">
        <h2 className="h2">Dati</h2>
        <div className="between" style={{ fontSize: 14 }}><span className="small">Repository</span><span style={{ fontWeight: 600 }}>{conn?.repo}</span></div>
        <div className="between" style={{ fontSize: 14 }}><span className="small">Movimenti salvati</span><span style={{ fontWeight: 600 }}>{db.transactions.filter((t) => !t.deleted).length}</span></div>
        <div className="row">
          <button className="btn ghost small" disabled={sync === 'loading'} onClick={() => void refresh()}><Icon name="sync" size={16} /> Aggiorna i dati</button>
          <button className="btn ghost small" onClick={async () => { try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch { /* niente */ } window.location.reload(); }}>Ricarica l’app</button>
        </div>
        {!confirmOut ? (
          <button className="link" style={{ color: 'var(--red)', alignSelf: 'flex-start' }} onClick={() => setConfirmOut(true)}>Scollega questo dispositivo</button>
        ) : (
          <div className="card" style={{ background: '#FDF1EE', border: 0 }}>
            <span style={{ fontSize: 14 }}>Tolgo la chiave e la copia dei dati da questo dispositivo. I dati su GitHub restano tutti.</span>
            <div className="row"><button className="btn ghost small" onClick={() => setConfirmOut(false)}>Annulla</button><button className="btn small" style={{ background: 'var(--red)' }} onClick={disconnect}>Scollega</button></div>
          </div>
        )}
      </div>
      <span className="tiny" style={{ textAlign: 'center' }}>Le mie finanze · versione 0.11</span>
    </>
  );
}
