/* Saves everything in this browser. sync.js then shares it with your other devices. Gives store.js the small database interface it expects. */
(() => {
  const KEY = 'goals-pink-2027-data', subs = new Set();
  const read = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  let all = {};
  const copy = v => JSON.parse(JSON.stringify(v)), plain = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { for (const [k, v] of Object.entries(b)) if (plain(v) && plain(a[k])) merge(a[k], v); else a[k] = v; return a; };
  const snap = c => ({ docs: Object.entries(all[c] || {}).map(([id, d]) => ({ id, exists: true, data: () => copy(d) })), metadata: { fromCache: false, hasPendingWrites: false } });
  const tell = c => { for (const s of subs) if (!c || s.name === c) s.next(snap(s.name)); };
  async function change(path, fn) {
    const i = path.indexOf('/'), c = path.slice(0, i), id = path.slice(i + 1), next = read();   // read again so two open tabs never overwrite each other
    next[c] ||= {}; fn(next[c], id);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { throw { code: 'unavailable', message: 'This device is out of space' }; }
    all = next; tell(c); Sync.soon();
  }
  const db = {
    doc: path => ({
      get: async () => { const i = path.indexOf('/'), id = path.slice(i + 1), d = read()[path.slice(0, i)]?.[id]; return { id, exists: !!d, data: () => d, metadata: {} }; },
      set: d => change(path, (c, id) => { c[id] = copy(d); }),
      update: d => change(path, (c, id) => { if (!c[id]) throw { code: 'invalid_argument', message: 'No such record' }; merge(c[id], copy(d)); }),
      delete: () => change(path, (c, id) => { delete c[id]; }),
    }),
    collection: name => ({ onSnapshot(next) { const s = { name, next }; subs.add(s); queueMicrotask(() => next(snap(name))); return () => subs.delete(s); } }),
  };
  const downloads = { async save({ filename, data }) {
    const file = new File([data], filename, { type: 'application/json' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
    const a = Object.assign(document.createElement('a'), { download: filename, href: URL.createObjectURL(file) }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } };
  try { all = read(); } catch { all = {}; }
  addEventListener('storage', e => { if (e.key === KEY) { try { all = read(); tell(); } catch {} } });
  navigator.storage?.persist?.().catch(() => {});
  globalThis.LocalData = { read, replace(next) { localStorage.setItem(KEY, JSON.stringify(next)); all = next; tell(); } };
  globalThis.Cloud = { ready: begin => begin(), use: async n => (n === 'db' ? db : n === 'downloads' ? downloads : null) };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
