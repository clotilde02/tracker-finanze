// Blocco con Face ID / Touch ID: usa la chiave del dispositivo (WebAuthn).
// Resta su questo dispositivo: non va su GitHub.

const KEY = 'tf-lock';
export interface LockConf { id: string; after: number } // after: minuti fuori dall'app prima di bloccare (0 = subito)

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function lockConf(): LockConf | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.id ? v : null; } catch { return null; }
}
export function setLockAfter(after: number) {
  const c = lockConf(); if (c) localStorage.setItem(KEY, JSON.stringify({ ...c, after }));
}
export function disableLock() { localStorage.removeItem(KEY); }

export async function lockAvailable(): Promise<boolean> {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

export async function enableLock(name: string): Promise<void> {
  const cred = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Le mie finanze', id: location.hostname },
      user: { id: rand(16), name: name || 'io', displayName: name || 'Le mie finanze' },
      challenge: rand(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
      attestation: 'none',
    },
  }) as PublicKeyCredential | null;
  if (!cred) throw new Error('annullato');
  localStorage.setItem(KEY, JSON.stringify({ id: b64(cred.rawId), after: 1 }));
}

export async function unlock(): Promise<boolean> {
  const c = lockConf(); if (!c) return true;
  try {
    const r = await navigator.credentials.get({
      publicKey: { challenge: rand(32), allowCredentials: [{ type: 'public-key', id: unb64(c.id) }], userVerification: 'required', timeout: 60000, rpId: location.hostname },
    });
    return !!r;
  } catch { return false; }
}
