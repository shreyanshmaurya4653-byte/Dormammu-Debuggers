import bcrypt from "bcryptjs";

/* ---------- Pure JS SHA-256 / HMAC (works in any context, no WebCrypto needed) ---------- */
const K: number[] = [];
const H0: number[] = [];
(function init() {
  let n = 2;
  let count = 0;
  while (count < 64) {
    let prime = true;
    for (let i = 2; i * i <= n; i++) {
      if (n % i === 0) {
        prime = false;
        break;
      }
    }
    if (prime) {
      if (count < 8) H0.push(Math.floor((Math.sqrt(n) % 1) * 2 ** 32));
      K.push(Math.floor((Math.cbrt(n) % 1) * 2 ** 32));
      count++;
    }
    n++;
  }
})();

export function sha256(data: Uint8Array): Uint8Array {
  const l = data.length;
  const bitLen = l * 8;
  const padLen = ((l + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(data);
  buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 2 ** 32));
  dv.setUint32(padLen - 4, bitLen >>> 0);
  const h = H0.map((x) => x | 0);
  const w = new Int32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + (K[i] | 0) + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + mj) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0;
    h[1] = (h[1] + b) | 0;
    h[2] = (h[2] + c) | 0;
    h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0;
    h[5] = (h[5] + f) | 0;
    h[6] = (h[6] + g) | 0;
    h[7] = (h[7] + hh) | 0;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  h.forEach((x, i) => odv.setInt32(i * 4, x));
  return out;
}

const enc = new TextEncoder();

export function hmacSha256(key: string, msg: string): Uint8Array {
  let k: Uint8Array = enc.encode(key);
  if (k.length > 64) k = sha256(k);
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const kb = k[i] ?? 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  const m = enc.encode(msg);
  const inner = new Uint8Array(64 + m.length);
  inner.set(ipad);
  inner.set(m, 64);
  const ih = sha256(inner);
  const outer = new Uint8Array(64 + 32);
  outer.set(opad);
  outer.set(ih, 64);
  return sha256(outer);
}

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const hmacHex = (key: string, msg: string) => toHex(hmacSha256(key, msg));

/* ---------- JWT (HS256) ---------- */
const JWT_SECRET = "skybook-sandbox-jwt-secret";

const b64url = (bytes: Uint8Array) => {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const b64urlStr = (s: string) => b64url(enc.encode(s));
const fromB64urlStr = (s: string) => {
  const p = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(p);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

export interface JwtClaims {
  sub: string;
  role: "PASSENGER" | "ADMIN";
  name: string;
  email: string;
  iat: number;
  exp: number;
}

export function signJWT(claims: Omit<JwtClaims, "iat" | "exp">, ttlSec = 8 * 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlStr(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64urlStr(JSON.stringify({ ...claims, iat: now, exp: now + ttlSec }));
  const sig = b64url(hmacSha256(JWT_SECRET, `${header}.${payload}`));
  return `${header}.${payload}.${sig}`;
}

export function verifyJWT(token: string): JwtClaims | null {
  try {
    const [h, p, s] = token.split(".");
    if (!h || !p || !s) return null;
    const expected = b64url(hmacSha256(JWT_SECRET, `${h}.${p}`));
    if (expected !== s) return null;
    const claims = JSON.parse(fromB64urlStr(p)) as JwtClaims;
    if (claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function decodeJWT(token: string): { header: unknown; payload: unknown } | null {
  try {
    const [h, p] = token.split(".");
    return { header: JSON.parse(fromB64urlStr(h)), payload: JSON.parse(fromB64urlStr(p)) };
  } catch {
    return null;
  }
}

/* ---------- bcrypt ---------- */
bcrypt.setRandomFallback((len: number) => Array.from({ length: len }, () => Math.floor(Math.random() * 256)));
export const hashPassword = (pw: string) => bcrypt.hash(pw, 8);
export const comparePassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
