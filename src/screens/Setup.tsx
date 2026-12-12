import { useState } from 'react';
import { checkConn } from '../github';
import { useStore } from '../store';

// Primo passo su ogni dispositivo: collegare l'app al repository privato dei dati.

export default function Setup() {
  const { connect } = useStore();
  const [repo, setRepo] = useState('clotilde02/tracker-finanze-dati');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = async () => {
    setBusy(true); setErr('');
    const c = { repo: repo.trim(), token: token.trim() };
    const problem = await checkConn(c);
    setBusy(false);
    if (problem) setErr(problem); else connect(c);
  };

  return (
    <div className="main" style={{ maxWidth: 480, justifyContent: 'center', minHeight: '100dvh', paddingBottom: 40 }}>
      <div style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--lilac)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#2E2A3B" strokeWidth="2.2" strokeLinecap="round"><path d="M6 20V11M12 20V5M18 20v-7" /></svg>
      </div>
      <h1 className="h1">Collega i tuoi dati</h1>
      <p className="small" style={{ margin: 0 }}>Le tue spese restano nel tuo repository privato su GitHub. Questo passaggio si fa una volta per dispositivo.</p>
      <div className="card">
        <label className="label">Repository dei dati
          <input className="input" value={repo} onChange={(e) => setRepo(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </label>
        <label className="label">Chiave di accesso (token)
          <input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
        </label>
        {err && <span style={{ color: 'var(--red)', fontSize: 14, fontWeight: 600 }}>{err}</span>}
        <button className="btn" disabled={busy || !token.trim() || !repo.includes('/')} onClick={go}>{busy ? 'Controllo…' : 'Collega'}</button>
      </div>
      <p className="tiny" style={{ margin: 0 }}>La chiave resta solo su questo dispositivo. Se perdi il telefono, puoi revocarla da GitHub in un attimo.</p>
    </div>
  );
}
