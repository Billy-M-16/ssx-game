// ============================================================
//  Data sync. Two interchangeable backends:
//   - FirebaseBackend: real classroom use (any devices)
//   - LocalBackend:    demo mode (tabs on one computer)
// ============================================================
const FIREBASE_CONFIG = (typeof window !== 'undefined' && window.SSX_FIREBASE_CONFIG) || null;

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const clean = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

export function isDemo() {
  const q = new URLSearchParams(location.search);
  return q.has('demo') || !FIREBASE_CONFIG;
}

export async function createBackend(role) {
  const b = isDemo() ? new LocalBackend(role) : new FirebaseBackend(role);
  await b.init();
  return b;
}

// ------------------------------------------------------------
class FirebaseBackend {
  constructor(role) { this.role = role; this.mode = 'live'; this.offset = 0; }
  async init() {
    const [{ initializeApp }, auth, db] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-database.js'),
    ]);
    this.f = db;
    // separate app names keep teacher & student identities apart in the same browser
    const app = initializeApp(FIREBASE_CONFIG, 'ssx-' + this.role);
    const a = auth.getAuth(app);
    this.db = db.getDatabase(app);
    this.uid = await new Promise((res, rej) => {
      const stop = auth.onAuthStateChanged(a, u => { if (u) { stop(); res(u.uid); } });
      auth.signInAnonymously(a).catch(rej);
    });
    db.onValue(db.ref(this.db, '.info/serverTimeOffset'), s => { this.offset = s.val() || 0; });
    return this.uid;
  }
  now() { return Date.now() + this.offset; }
  r(p) { return this.f.ref(this.db, p); }
  async get(p) { return (await this.f.get(this.r(p))).val(); }
  set(p, v) { return this.f.set(this.r(p), clean(v)); }
  update(p, obj) { return this.f.update(this.r(p), clean(obj)); }
  remove(p) { return this.f.remove(this.r(p)); }
  async push(p, v) { const ref = this.f.push(this.r(p)); await this.f.set(ref, clean(v)); return ref.key; }
  on(p, cb) { return this.f.onValue(this.r(p), s => cb(s.val()), e => console.warn('listen failed', p, e.message)); }
  onConnection(cb) { return this.f.onValue(this.r('.info/connected'), s => cb(!!s.val())); }
}

// ------------------------------------------------------------
const KEY = 'ssx-demo-db';
class LocalBackend {
  constructor(role) { this.role = role; this.mode = 'demo'; this.listeners = new Set(); }
  async init() {
    const store = this.role === 'teacher' ? localStorage : sessionStorage;
    let id = null;
    try { id = store.getItem('ssx-demo-uid-' + this.role); } catch (e) {}
    if (!id) { id = this.role[0] + Math.random().toString(36).slice(2, 10); try { store.setItem('ssx-demo-uid-' + this.role, id); } catch (e) {} }
    this.uid = id;
    window.addEventListener('storage', e => { if (e.key === KEY) this.emit(); });
    return id;
  }
  now() { return Date.now(); }
  load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return this._mem || {}; } }
  save(t) { this._mem = t; try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) {} this.emit(); }
  segs(p) { return p.split('/').filter(Boolean); }
  read(t, p) { let n = t; for (const s of this.segs(p)) { if (n == null || typeof n !== 'object') return null; n = n[s]; } return n === undefined ? null : n; }
  write(t, p, v) {
    const s = this.segs(p); let n = t;
    for (let i = 0; i < s.length - 1; i++) { if (n[s[i]] == null || typeof n[s[i]] !== 'object') n[s[i]] = {}; n = n[s[i]]; }
    if (v === null || v === undefined) delete n[s[s.length - 1]]; else n[s[s.length - 1]] = clean(v);
  }
  async get(p) { return clean(this.read(this.load(), p)); }
  async set(p, v) { const t = this.load(); this.write(t, p, v); this.save(t); }
  async update(p, obj) { const t = this.load(); for (const [k, v] of Object.entries(obj)) this.write(t, p + '/' + k, v); this.save(t); }
  async remove(p) { return this.set(p, null); }
  async push(p, v) { const k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await this.set(p + '/' + k, v); return k; }
  on(p, cb) {
    const l = { p, cb, last: undefined };
    this.listeners.add(l);
    queueMicrotask(() => this.fire(l, this.load()));
    return () => this.listeners.delete(l);
  }
  fire(l, t) { const v = this.read(t, l.p); const s = JSON.stringify(v ?? null); if (s !== l.last) { l.last = s; l.cb(clean(v)); } }
  emit() { const t = this.load(); this.listeners.forEach(l => this.fire(l, t)); }
  onConnection(cb) { cb(true); return () => {}; }
}

export function resetDemoData() { try { localStorage.removeItem(KEY); } catch (e) {} }
