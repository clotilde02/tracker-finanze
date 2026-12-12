// Lettura e scrittura dei dati nel repository privato, tramite le API di GitHub.

const API = 'https://api.github.com';
export const DATA_PATH = 'dati/finanze.json';

export interface Conn { repo: string; token: string }

export class GitHubError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function gh(conn: Conn, path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${conn.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).message || msg; } catch { /* niente */ }
    throw new GitHubError(res.status, msg);
  }
  return res.status === 204 ? null : res.json();
}

const toB64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromB64 = (b64: string) => {
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

/** Controlla che chiave e repository funzionino e che si possa scrivere. */
export async function checkConn(conn: Conn): Promise<string | null> {
  try {
    const r = await gh(conn, `/repos/${conn.repo}`);
    if (!r.permissions?.push) return 'La chiave può leggere ma non scrivere: serve il permesso "Contents: Read and write".';
    if (!r.private) return 'Attenzione: questo repository è pubblico. Per i tuoi dati serve un repository privato.';
    return null;
  } catch (e) {
    const s = e instanceof GitHubError ? e.status : 0;
    if (s === 401) return 'La chiave non è valida o è scaduta.';
    if (s === 404) return 'Non trovo il repository: controlla il nome o che la chiave abbia accesso a quel repository.';
    return 'Non riesco a raggiungere GitHub. Controlla la connessione.';
  }
}

export async function readData<T>(conn: Conn): Promise<{ data: T; sha: string } | null> {
  try {
    const r = await gh(conn, `/repos/${conn.repo}/contents/${DATA_PATH}`);
    return { data: JSON.parse(fromB64(r.content)) as T, sha: r.sha };
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

export async function writeData(conn: Conn, data: unknown, sha: string | null, message: string): Promise<string> {
  const r = await gh(conn, `/repos/${conn.repo}/contents/${DATA_PATH}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: toB64(JSON.stringify(data, null, 1)), ...(sha ? { sha } : {}) }),
  });
  return r.content.sha;
}

export const isConflict = (e: unknown) => e instanceof GitHubError && (e.status === 409 || (e.status === 422 && /sha/i.test(e.message)));

export interface Issue { number: number; title: string; body: string | null; created_at: string }

/** I pagamenti arrivati da Apple Pay: issue aperte con titolo "applepay". */
export async function listInbox(conn: Conn): Promise<Issue[]> {
  const r = await gh(conn, `/repos/${conn.repo}/issues?state=open&per_page=50&sort=created&direction=asc`);
  return (r as Issue[]).filter((i) => i.title.toLowerCase().startsWith('applepay'));
}

export async function closeIssue(conn: Conn, number: number) {
  await gh(conn, `/repos/${conn.repo}/issues/${number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) });
}

export async function createIssue(conn: Conn, title: string, body: string): Promise<Issue> {
  return gh(conn, `/repos/${conn.repo}/issues`, { method: 'POST', body: JSON.stringify({ title, body }) });
}

export async function closeIssueSafe(conn: Conn, number: number) { try { await closeIssue(conn, number); } catch { /* niente */ } }
