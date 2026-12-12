import { useMemo, useState } from 'react';
import { iso, parseAmount, periodFor, MONTHS, eur } from '../model';
import { useStore } from '../store';

// Configurazione iniziale: l'app parte vuota e chiede solo il necessario.

const DAYS = [1, 5, 10, 15, 20, 25, 26, 27, 28, 0];

export default function Onboarding() {
  const { db, setSettings, setCategories } = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(db.settings.name || '');
  const [income, setIncome] = useState(db.settings.incomeFixed ? String(db.settings.incomeFixed) : '');
  const [payDay, setPayDay] = useState(db.settings.payDay ?? 26);
  const [left, setLeft] = useState('');
  const [cats, setCats] = useState<Record<string, boolean>>(() => Object.fromEntries(db.categories.map((c) => [c.id, true])));

  const period = useMemo(() => periodFor(new Date(), payDay), [payDay]);
  const endLabel = `${period.end.getDate()} ${MONTHS[period.end.getMonth()]}`;
  const incomeV = parseAmount(income);
  const leftV = parseAmount(left);

  const finish = () => {
    const keepIds = Object.entries(cats).filter(([, v]) => v).map(([k]) => k);
    const now = new Date();
    setCategories(db.categories.filter((c) => c.kind === 'in' || keepIds.includes(c.id)));
    setSettings({
      name: name.trim(),
      incomeFixed: Number.isFinite(incomeV) ? incomeV : 0,
      payDay,
      onboarded: true,
      startPeriod: Number.isFinite(leftV) ? { start: iso(period.start), available: leftV, at: iso(now) } : undefined,
    });
  };

  const steps = [
    {
      title: 'Ciao! Come ti chiami?',
      text: 'Lo uso solo per salutarti nella Home.',
      body: <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Il tuo nome" autoFocus />,
      ok: true,
    },
    {
      title: 'La tua entrata fissa',
      text: 'Quanto ti arriva ogni mese e in che giorno. Il "mese" dell’app va da uno stipendio al successivo.',
      body: (
        <>
          <label className="label">Importo al mese
            <input className="input num" inputMode="decimal" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="Es. 800" />
          </label>
          <label className="label">Giorno di accredito
            <select className="input" value={payDay} onChange={(e) => setPayDay(Number(e.target.value))}>
              {DAYS.map((d) => <option key={d} value={d}>{d === 0 ? 'Ultimo giorno del mese' : d === 1 ? '1 (mese di calendario)' : `Il ${d} del mese`}</option>)}
            </select>
          </label>
        </>
      ),
      ok: Number.isFinite(incomeV) && incomeV >= 0,
    },
    {
      title: `Quanto ti resta fino al ${endLabel}?`,
      text: 'Le spese fatte prima di oggi non sono nell’app. Scrivi quanto puoi ancora spendere fino al prossimo stipendio: parto da lì. Se non lo sai, salta.',
      body: <input className="input num" inputMode="decimal" value={left} onChange={(e) => setLeft(e.target.value)} placeholder="Es. 320" />,
      ok: true,
    },
    {
      title: 'Le tue categorie',
      text: 'Sono quelle del progetto. Le sottocategorie e i colori li cambierai dalle Impostazioni.',
      body: (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {db.categories.filter((c) => c.kind === 'out').map((c) => (
            <button key={c.id} className={`pill soft ${cats[c.id] ? 'on' : ''}`} onClick={() => setCats({ ...cats, [c.id]: !cats[c.id] })}>
              <span className="dot" style={{ background: c.color, display: 'inline-block', marginRight: 6, verticalAlign: -1 }} />{c.name}
            </button>
          ))}
        </div>
      ),
      ok: true,
    },
  ];

  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="main" style={{ maxWidth: 520, minHeight: '100dvh', paddingBottom: 40 }}>
      <div className="row" style={{ gap: 6 }}>
        {steps.map((_, i) => <span key={i} style={{ flex: 1, height: 5, borderRadius: 5, background: i <= step ? 'var(--primary)' : 'var(--line)' }} />)}
      </div>
      <h1 className="h1" style={{ marginTop: 12 }}>{s.title}</h1>
      <p className="small" style={{ margin: 0 }}>{s.text}</p>
      <div className="card">{s.body}</div>
      {step === 2 && Number.isFinite(leftV) && period.daysLeft > 0 && (
        <span className="small">Vuol dire circa {eur(Math.floor(leftV / period.daysLeft))} al giorno per {period.daysLeft} giorni.</span>
      )}
      <div style={{ flex: 1 }} />
      <div className="row">
        {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>Indietro</button>}
        <button className="btn" style={{ flex: 1 }} disabled={!s.ok} onClick={() => (last ? finish() : setStep(step + 1))}>
          {last ? 'Inizia' : step === 2 && !left.trim() ? 'Salta' : 'Avanti'}
        </button>
      </div>
    </div>
  );
}
