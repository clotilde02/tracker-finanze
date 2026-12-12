import { useState } from 'react';
import { PASTELS, uid, type Category, type Kind } from '../model';
import { useStore } from '../store';
import { Icon, Sheet } from '../ui';

// Impostazioni: categorie e sottocategorie, da aggiungere, rinominare e togliere.

export function Categorie() {
  const { db } = useStore();
  const [kind, setKind] = useState<Kind>('out');
  const [open, setOpen] = useState<Category | 'new' | null>(null);
  const list = db.categories.filter((c) => c.kind === kind);
  return (
    <div className="card">
      <div className="between"><h2 className="h2">Categorie</h2><button className="link" onClick={() => setOpen('new')}>+ Nuova</button></div>
      <div className="seg">
        <button className={kind === 'out' ? 'on' : ''} onClick={() => setKind('out')}>Uscite</button>
        <button className={kind === 'in' ? 'on' : ''} onClick={() => setKind('in')}>Entrate</button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {list.map((c, i) => (
          <button key={c.id} onClick={() => setOpen(c)} className="row" style={{ border: 0, borderTop: i ? '1px solid #F1ECF5' : 0, background: 'transparent', padding: '10px 0', textAlign: 'left', gap: 12 }}>
            <span className="tile" style={{ background: c.color, width: 32, height: 32, flex: 'none' }} />
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
              <span style={{ fontWeight: 600, fontSize: 15 }}>{c.name}</span>
              <span className="tiny" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.subs.length ? c.subs.join(' · ') : 'nessuna sottocategoria'}</span>
            </span>
            <span style={{ transform: 'scaleX(-1)', color: 'var(--muted)', display: 'flex' }}><Icon name="back" size={16} /></span>
          </button>
        ))}
      </div>
      {open && <CatForm cat={open === 'new' ? undefined : open} kind={kind} onClose={() => setOpen(null)} />}
    </div>
  );
}

function CatForm({ cat, kind, onClose }: { cat?: Category; kind: Kind; onClose: () => void }) {
  const { db, setCategories, setBudget } = useStore();
  const [name, setName] = useState(cat?.name || '');
  const [color, setColor] = useState(cat?.color || PASTELS[db.categories.length % PASTELS.length]);
  const [subs, setSubs] = useState<string[]>(cat?.subs || []);
  const [newSub, setNewSub] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const used = cat ? db.transactions.filter((t) => !t.deleted && t.catId === cat.id).length : 0;
  const addSub = () => { const v = newSub.trim(); if (v && !subs.some((x) => x.toLowerCase() === v.toLowerCase())) setSubs([...subs, v]); setNewSub(''); };
  const ok = name.trim().length > 0;
  const save = () => {
    const pending = newSub.trim() && !subs.includes(newSub.trim()) ? [...subs, newSub.trim()] : subs;
    const data = { name: name.trim(), color, subs: pending };
    if (cat) setCategories(db.categories.map((c) => (c.id === cat.id ? { ...c, ...data } : c)));
    else setCategories([...db.categories, { id: uid(), kind, ...data }]);
    onClose();
  };
  const remove = () => {
    if (!cat) return;
    setCategories(db.categories.filter((c) => c.id !== cat.id));
    if (db.budgets[cat.id]) setBudget(cat.id, 0);
    onClose();
  };
  return (
    <Sheet label={cat ? 'Modifica categoria' : 'Nuova categoria'} onClose={onClose}>
      <div className="between"><h2 className="h2">{cat ? 'Modifica categoria' : `Nuova categoria di ${kind === 'out' ? 'uscita' : 'entrata'}`}</h2><button className="link" aria-label="Chiudi" onClick={onClose} style={{ color: 'var(--ink)' }}><Icon name="close" /></button></div>
      <label className="label">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Animali" autoFocus={!cat} /></label>
      <span className="label">Colore</span>
      <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>
        {PASTELS.map((p) => <button key={p} aria-label={`Colore ${p}`} onClick={() => setColor(p)} style={{ width: 36, height: 36, borderRadius: 12, background: p, border: color === p ? '3px solid var(--primary)' : '1px solid var(--line)' }} />)}
      </div>
      <span className="label">Sottocategorie</span>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {subs.map((x) => (
          <span key={x} className="pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{x}
            <button aria-label={`Togli ${x}`} onClick={() => setSubs(subs.filter((y) => y !== x))} style={{ border: 0, background: 'transparent', padding: 0, display: 'flex', color: 'var(--muted)' }}><Icon name="close" size={14} /></button>
          </span>
        ))}
        {!subs.length && <span className="tiny">Nessuna: aggiungine una qui sotto.</span>}
      </div>
      <div className="row">
        <input className="input" style={{ flex: 1 }} value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Nuova sottocategoria" onKeyDown={(e) => { if (e.key === 'Enter') addSub(); }} />
        <button className="btn ghost small" disabled={!newSub.trim()} onClick={addSub}>Aggiungi</button>
      </div>
      <span className="tiny">Togliere una sottocategoria non cambia i movimenti già salvati.</span>
      <button className="btn" disabled={!ok} onClick={save}>{cat ? 'Salva' : 'Crea categoria'}</button>
      {cat && (used > 0
        ? <span className="tiny" style={{ textAlign: 'center' }}>Non la puoi eliminare: ci sono {used} movimenti in questa categoria.</span>
        : !confirmDel
          ? <button className="link" style={{ color: 'var(--red)' }} onClick={() => setConfirmDel(true)}>Elimina categoria</button>
          : <div className="row"><button className="btn ghost small" style={{ flex: 1 }} onClick={() => setConfirmDel(false)}>Annulla</button><button className="btn small" style={{ flex: 1, background: 'var(--red)' }} onClick={remove}>Elimina</button></div>)}
    </Sheet>
  );
}
