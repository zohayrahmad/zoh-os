/* Store: a local copy of the saved documents. A change shows at once, then goes to the database in the
   background, a few at a time and one per document. Changes are sent as merges, so a phone and a laptop never wipe each other out.
   Anything not yet saved is also kept in this browser and sent again next time the page opens. */
(() => {
  const COLS = ['app', 'goals', 'quarter_targets', 'month_goals', 'week_items', 'actions', 'trackers', 'notes'];
  const BOX = 'goals-pink-unsent-v1';
  const saved = Object.fromEntries(COLS.map(c => [c, new Map()]));   // as the database last gave it
  const waiting = new Map(), sending = new Map();                    // 'collection/id' -> change
  const answered = new Set();
  let cache = {}, db = null, state = 'loading', slow = false, failed = 0, retry = 0, tell = () => {};
  const S = { version: 0 };

  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = plain(b[k]) && plain(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
  const tidy = v => { if (!plain(v)) return v; const o = {}; for (const k in v) if (v[k] !== null && v[k] !== undefined) o[k] = tidy(v[k]); return o; };
  const grows = col => col === 'trackers' || col === 'app';             // these two are made by their first change
  const apply = (doc, c, col) => (c.t === 'set' ? c.d : c.t === 'del' ? undefined : doc || grows(col) ? merge(doc || {}, c.d) : undefined);
  const join = (a, b) => (!a || b.t !== 'patch' ? b : a.t === 'del' ? a : { ...a, d: merge(a.d, b.d) });

  const split = key => { const i = key.indexOf('/'); return [key.slice(0, i), key.slice(i + 1)]; };
  function touch(col) { delete cache[col]; S.version++; tell(); }

  function all(col) {
    if (cache[col]) return cache[col];
    const m = new Map(saved[col]);
    for (const box of [sending, waiting]) for (const [key, c] of box) {
      const [cl, id] = split(key);
      if (cl !== col) continue;
      const v = apply(m.get(id), c, col);
      if (v === undefined) m.delete(id); else m.set(id, v);
    }
    return (cache[col] = m);
  }
  S.list = col => [...all(col)].map(([id, d]) => ({ id, ...d }));
  S.doc = (col, id) => { const d = id && all(col).get(id); return d ? { id, ...d } : null; };

  function keep() {
    try {
      const rows = [...new Set([...sending.keys(), ...waiting.keys()])].map(k => [k, waiting.has(k) ? (sending.has(k) ? join(sending.get(k), waiting.get(k)) : waiting.get(k)) : sending.get(k)]);
      if (rows.length) localStorage.setItem(BOX, JSON.stringify(rows)); else localStorage.removeItem(BOX);
    } catch { /* private window: the change is still on its way to the database */ }
  }

  /* changes: {t:'set'|'patch'|'del', col, id, d}. Returns the changes that undo them. */
  S.change = list => {
    const undo = [];
    for (const { t, col, id, d } of list) {
      const key = `${col}/${id}`, now = all(col).get(id);
      if (t === 'patch' && now) undo.unshift({ t: 'patch', col, id, d: before(now, d) });
      else undo.unshift(now ? { t: 'set', col, id, d: now } : { t: 'del', col, id });
      waiting.set(key, join(waiting.get(key), { t, d }));
      touch(col);
    }
    keep(); push();
    return undo;
  };
  const before = (now, d) => { const o = {}; for (const k in d) o[k] = plain(d[k]) && plain(now?.[k]) ? before(now[k], d[k]) : now?.[k] === undefined ? null : now[k]; return o; };

  async function send(key, c) {
    const [col, id] = split(key), ref = db.doc(key);
    if (c.t === 'del') return ref.delete();
    if (c.t === 'set') return ref.set(tidy(c.d));
    if (saved[col].has(id)) return ref.update(c.d);
    const there = await ref.get();                                    // never replace a document this page has not seen yet
    return there.exists ? ref.update(c.d) : grows(col) ? ref.set(tidy(c.d)) : null;
  }
  function push() {
    if (!db || retry) return;
    for (const [key, c] of [...waiting]) {
      if (sending.size >= 4) break;
      if (sending.has(key)) continue;
      waiting.delete(key); sending.set(key, c);
      send(key, c).then(() => {
        const [col, id] = split(key), v = apply(saved[col].get(id), c, col);
        if (v === undefined) saved[col].delete(id); else saved[col].set(id, v);
        failed = 0;
      }, e => {
        const code = e?.code || 'unavailable';
        if (code === 'invalid_argument' || code === 'transform_error') { S.lost = true; setTimeout(() => { S.lost = false; tell(); }, 15000); return; }   // it can never save: drop it and say so
        waiting.set(key, waiting.has(key) ? join(c, waiting.get(key)) : c);
        failed++;
        if (code === 'revoked' || code === 'not_granted') state = 'lost';
        retry = setTimeout(() => { retry = 0; push(); }, Math.min(30000, 1500 * 2 ** Math.min(failed, 5)) * (0.7 + Math.random() * 0.6));
      }).finally(() => { sending.delete(key); keep(); touch(split(key)[0]); push(); });
    }
  }

  S.status = () => {
    if (state === 'none') return 'none';
    if (state === 'lost') return 'lost';
    if (failed) return 'retrying';
    if (state === 'loading') return slow ? 'slow' : 'loading';
    return sending.size || waiting.size ? 'saving' : 'saved';
  };
  S.loaded = () => saved.goals.size > 0 || answered.has('goals');
  S.empty = () => answered.has('goals') && all('goals').size === 0;
  S.everything = () => Object.fromEntries(COLS.map(c => [c, Object.fromEntries(all(c))]));

  S.start = async listener => {
    tell = listener;
    try { for (const [k, c] of JSON.parse(localStorage.getItem(BOX) || '[]')) if (COLS.includes(split(k)[0])) waiting.set(k, c); } catch { /* nothing kept */ }
    const timer = setTimeout(() => { slow = true; tell(); }, 10000);
    try { db = await Cloud.use('db') || null; } catch { db = null; }
    if (!db) { clearTimeout(timer); state = 'none'; tell(); return; }
    for (const col of COLS) db.collection(col).onSnapshot(snap => {
      saved[col] = new Map(snap.docs.map(d => [d.id, d.data()]));
      if (!snap.metadata.fromCache) answered.add(col);
      if (answered.size === COLS.length && state === 'loading') { clearTimeout(timer); slow = false; state = 'ready'; }
      touch(col);
    }, () => { state = 'lost'; tell(); });
    push();
  };
  globalThis.Store = S;
})();
