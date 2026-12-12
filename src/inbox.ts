import type { Issue } from './github';
import { iso, parseAmount, type Tx } from './model';

// Un pagamento arrivato da Apple Pay, pronto da confermare.

export interface InboxItem { number: number; merchant: string; amount: number; card: string; date: string; guess?: { catId: string; sub?: string } }

export function parseInbox(i: Issue, history: Tx[]): InboxItem {
  const parts = (i.body || '').split('|').map((x) => x.trim());
  const merchant = parts[0] || 'Pagamento Apple Pay';
  const raw = (parts[1] || '').replace(/[^\d.,-]/g, '');
  // "23,40", "23.40", "1.234,56": l'ultimo separatore è quello dei decimali
  const lastSep = Math.max(raw.lastIndexOf(','), raw.lastIndexOf('.'));
  const norm = lastSep > -1 && raw.length - lastSep - 1 <= 2
    ? raw.slice(0, lastSep).replace(/[.,]/g, '') + '.' + raw.slice(lastSep + 1)
    : raw.replace(/[.,]/g, '');
  const amount = Math.abs(parseAmount(norm.replace('.', ',')));
  const prev = history.find((t) => t.kind === 'out' && (t.note || '').toLowerCase() === merchant.toLowerCase());
  return {
    number: i.number, merchant, amount: Number.isFinite(amount) ? amount : 0, card: parts[2] || '',
    date: iso(new Date(i.created_at)),
    guess: prev ? { catId: prev.catId, sub: prev.sub } : undefined,
  };
}
