/* Keeps this device in step with your others through one file, goals.json, in your own private GitHub repository.
   Every change is worked out against the version both sides last agreed on, so two devices can both log and neither is overwritten. */
(() => {
  const REPO = 'goals-pink-data', FILE = 'goals.json', API = 'https://api.github.com', LINK = 'goals-pink-2027-sync', BASE = 'goals-pink-2027-synced';
  const plain = v => v && typeof v === 'object' && !Array.isArray(v), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const eq = (a, b) => { if (a === b) return true; if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => eq(v, b[i])); if (!plain(a) || !plain(b)) return false; const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => has(b, x) && eq(a[x], b[x])); };
  /* what changed on each side since `was`; if both changed the same thing, `mine` wins, and an edit beats a deletion */
  function blend(was, mine, theirs) {
    if (eq(mine, theirs) || eq(theirs, was)) return mine;
    if (eq(mine, was)) return theirs;
    if (plain(mine) && plain(theirs)) {
      const o = {}, w = plain(was) ? was : {};
      for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) { const v = blend(w[k], mine[k], theirs[k]); if (v !== undefined) o[k] = v; }
      return o;
    }
    return mine === undefined ? theirs : mine;
  }
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const pack = o => { const b = new TextEncoder().encode(JSON.stringify(o, null, 1)); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const open = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0))));

  async function call(key, path, body) {
    let r;
    try { r = await fetch(API + path, { method: body ? 'PUT' : 'GET', cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${key}`, 'X-GitHub-Api-Version': '2022-11-28' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(20000) }); } catch { throw { why: 'offline' }; }
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status === 409 || r.status === 422) throw { why: 'clash' };
    if (r.status === 401) throw { why: 'key' };
    if (r.status === 403 && !r.headers.get('retry-after') && r.headers.get('x-ratelimit-remaining') !== '0') throw { why: 'rights' };
    throw { why: 'offline' };
  }

  const Sync = { state: get(LINK) ? 'syncing' : 'off', last: 0, repo: REPO };
  let data, tell = () => {}, timer = 0, busy = false, again = false;
  const mark = s => { if (Sync.state !== s) { Sync.state = s; tell(); } };

  async function round(link) {
    const at = `/repos/${link.owner}/${REPO}/contents/${FILE}`;
    for (let n = 0; n < 5; n++) {
      const found = await call(link.key, at); let old = get(BASE); const far = found ? open(found.content) : { rev: 0, data: {} };
      if (!get(LINK)) return;                                             // disconnected meanwhile
      if (old && !found) {                                                // nothing saved there yet, or the file or repository was deleted and made again
        if (old.rev && n < 3) { await new Promise(z => setTimeout(z, 1500)); continue; }
        if (!await call(link.key, `/repos/${link.owner}/${REPO}`)) throw { why: 'gone' };
        old = null;                                                       // start it again from what this device has
      }
      if (old && far.rev < old.rev) { await new Promise(z => setTimeout(z, 1500)); continue; }   // GitHub briefly served an older copy
      const mine = data.read(), both = old ? blend(old.data, mine, far.data) : blend({}, far.data, mine);   // joining for the first time: what is already synced wins
      if (!eq(both, mine)) data.replace(both);
      if (eq(both, far.data)) { if (!old || old.rev !== far.rev) put(BASE, { rev: far.rev, data: both }); return; }
      const next = { rev: far.rev + 1, data: both };
      try {
        if (!await call(link.key, at, { message: 'Update goals', content: pack(next), sha: found?.sha })) throw { why: 'rights' };
        put(BASE, next); return;
      } catch (e) { if (e.why !== 'clash') throw e; await new Promise(z => setTimeout(z, 300 + Math.random() * 900)); }   // another device saved first: take its version in and try again
    }
    throw { why: 'offline' };
  }
  async function run() {
    clearTimeout(timer);
    const link = get(LINK);
    if (!link) return mark('off');
    if (busy) { again = true; return; }
    busy = true; again = false;
    const work = () => round(link);
    try { await (navigator.locks ? navigator.locks.request('goals-pink-sync', work) : work()); Sync.last = Date.now(); if (get(LINK)) mark('synced'); }
    catch (e) { console.info('sync', e?.why || e); mark(['key', 'rights', 'gone'].includes(e?.why) ? 'stopped' : 'offline'); }
    busy = false;
    timer = setTimeout(run, again ? 1200 : document.hidden ? 300000 : Sync.state === 'synced' ? 10000 : 20000);
  }
  Sync.soon = () => { if (!get(LINK)) return; if (Sync.state === 'synced') mark('syncing'); if (busy) { again = true; return; } clearTimeout(timer); timer = setTimeout(run, 1200); };
  Sync.now = run;
  Sync.start = (d, t) => { data = d; tell = t; run(); document.addEventListener('visibilitychange', () => { if (get(LINK)) run(); }); addEventListener('online', run); };
  const SAY = { offline: "Can't reach GitHub. Check your connection and try again.", key: "GitHub didn't accept that key. Copy it again, or make a new one.", rights: 'That key can\'t save. Make a new one with Contents set to "Read and write".', gone: `That key can't open a repository called ${REPO}. Check the name, and that you picked it under "Only select repositories".` };
  /* returns a message if it did not work */
  Sync.connect = async key => {
    key = key.trim();
    try {
      const me = await call(key, '/user'); if (!me) return SAY.key;
      const repo = await call(key, `/repos/${me.login}/${REPO}`);
      if (!repo) return SAY.gone;
      if (!repo.private) return `${REPO} is public, so anyone could read your goals. Make it private on GitHub first.`;
      const before = get(LINK); if (!before || before.owner !== me.login) localStorage.removeItem(BASE);
      put(LINK, { key, owner: me.login });
      try { await round(get(LINK)); } catch (e) { if (before) put(LINK, before); else { localStorage.removeItem(LINK); mark('off'); } throw e; }
      Sync.last = Date.now(); mark('synced'); run();
    } catch (e) { return SAY[e?.why] || SAY.offline; }
  };
  Sync.leave = () => { localStorage.removeItem(LINK); localStorage.removeItem(BASE); clearTimeout(timer); mark('off'); };
  Sync.blend = blend;
  globalThis.Sync = Sync;
})();
