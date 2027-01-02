/* Model: dates, reading a typed line, and working out progress. Nothing here touches the page or the saved data. */
(() => {
  const YEAR = 2027;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /* ---------- dates: plain 'YYYY-MM-DD' text in the viewer's own time zone, so they sort and compare as text ---------- */
  const two = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1, 12); };
  const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
  const between = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const monday = s => addDays(s, -((toDate(s).getDay() + 6) % 7));
  const clampDay = (s, r) => (s < r.from ? r.from : s > r.to ? r.to : s);
  const monthRange = m => { const [y, n] = m.split('-').map(Number); return { from: `${m}-01`, to: ymd(new Date(y, n, 0, 12)) }; };
  const quarterRange = q => ({ from: `${YEAR}-${two(q * 3 - 2)}-01`, to: monthRange(`${YEAR}-${two(q * 3)}`).to });
  const weekRange = w => ({ from: w, to: addDays(w, 6) });
  const yearRange = { from: `${YEAR}-01-01`, to: `${YEAR}-12-31` };
  const monthKeys = MONTHS.map((_, i) => `${YEAR}-${two(i + 1)}`);
  const monthName = m => MONTHS[Number(m.slice(5, 7)) - 1];
  const quarterOf = s => Math.ceil(Number(s.slice(5, 7)) / 3);
  const span = r => between(r.from, r.to) + 1;
  const eachDay = r => Array.from({ length: span(r) }, (_, i) => addDays(r.from, i));
  const day = (s, weekday) => { const d = toDate(s); return `${weekday ? DAYS[d.getDay()] + ' ' : ''}${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
  const weekday = s => DAYS[toDate(s).getDay()];
  /* how far through a range a day is, 0 to 1, counting the day itself as gone */
  const elapsed = (s, r) => Math.min(1, Math.max(0, (between(r.from, s) + 1) / span(r)));

  /* ---------- numbers ---------- */
  const round = (n, p = 2) => { const k = 10 ** p; return Math.round((n + Number.EPSILON) * k) / k; };
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const unit01 = n => Math.min(1, Math.max(0, n || 0));
  const num = v => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const amount = (n, u) => {
    if (n === null || n === undefined) return '';
    const t = Math.abs(n) >= 1000 ? n.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : String(round(n, 2));
    return u === '£' || u === '$' || u === '€' ? (n < 0 ? '-' : '') + u + t.replace('-', '') : u && u.length <= 3 ? `${t}${u === '%' ? '' : ' '}${u}` : t;
  };

  /* ---------- logs ----------
     A tracker holds one log for the whole year: { id: { d: day, v: value } }. Weeks, months, quarters and the year
     each count the entries that fall inside their own dates, so one tick shows up everywhere it belongs. */
  const entries = tracker => Object.entries(tracker?.log || {})
    .filter(([, e]) => e && num(e.v) !== null && e.d)
    .map(([id, e]) => ({ id, d: e.d, v: Number(e.v) }))
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1));

  /* Progress of one thing over a range, as it stood at the end of `asOf`. */
  function stateOf(it, tracker, range, asOf = '9999-12-31') {
    const to = asOf < range.to ? asOf : range.to;
    const forced = !!it.done && (it.doneOn || '0000') <= asOf;
    const kind = it.kind || 'tick';
    if (kind === 'tick') return { kind, done: forced, pct: forced ? 1 : 0 };
    if (kind === 'steps') {
      const steps = Object.entries(it.steps || {}).filter(([, s]) => s && s.text).map(([id, s]) => ({ id, ...s })).sort((a, b) => (a.order || 0) - (b.order || 0));
      const got = steps.filter(s => s.done && (s.doneOn || '0000') <= asOf).length;
      const done = forced || (steps.length > 0 && got === steps.length);
      return { kind, steps, value: got, target: steps.length, left: steps.length - got, done, pct: done ? 1 : steps.length ? got / steps.length : 0 };
    }
    const all = entries(tracker).filter(e => e.d <= to);
    const inside = all.filter(e => e.d >= range.from);
    if (kind === 'count') {
      const value = round(inside.reduce((n, e) => n + e.v, 0));
      const target = num(it.target);
      const done = forced || (target !== null && value >= target);
      return { kind, value, target, entries: inside, left: target === null ? null : Math.max(0, round(target - value)), over: target === null ? 0 : Math.max(0, round(value - target)),
        done, pct: done ? 1 : target ? unit01(value / target) : null };
    }
    if (kind === 'daily') {
      const target = num(it.days) || span(range);
      const days = new Set(inside.map(e => e.d));
      const done = forced || days.size >= target;
      return { kind, value: days.size, target, days, entries: inside, left: Math.max(0, target - days.size), done, pct: done ? 1 : unit01(days.size / target) };
    }
    /* level: a reading that moves from a start towards a target, such as body weight, savings or a score */
    const before = all.filter(e => e.d < range.from).pop();
    const base = num(it.base) || 0;
    let start = num(it.start), need = 0;
    if (start === null && base) {
      if (inside.length >= base) start = round(mean(inside.slice(0, base).map(e => e.v)), 1);
      else need = base - inside.length;
    } else if (start === null) start = before ? before.v : inside.length ? inside[0].v : null;
    const change = num(it.change);
    const target = change !== null ? (start === null ? null : round(start + change, 2)) : num(it.target);
    const last = inside.length ? inside[inside.length - 1].v : before ? before.v : null;
    const down = change !== null ? change < 0 : it.dir === 'down';
    const goalSpan = target === null || start === null ? null : target - start;
    const moved = start === null || last === null ? 0 : round(down ? start - last : last - start, 2);
    const left = target === null || last === null ? (change !== null ? Math.abs(change) : null) : Math.max(0, round(down ? last - target : target - last, 2));
    const hit = !need && last !== null && target !== null && (down ? last <= target : last >= target) && !(change !== null && inside.length <= base);
    const done = forced || hit;
    const pct = done ? 1 : need || last === null || goalSpan === null ? 0 : goalSpan === 0 ? 1 : unit01((last - start) / goalSpan);
    return { kind, base, need, start, target, last, moved, left, down, entries: inside, done, pct };
  }

  /* days in a row up to today (or yesterday, if today is still open) */
  function streak(tracker, today) {
    const got = new Set(entries(tracker).map(e => e.d));
    let d = got.has(today) ? today : addDays(today, -1), n = 0;
    while (got.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }

  /* A quarter's targets for one goal. The stripe is earned when every target is done. */
  function quarterState(items, trackers, q, asOf) {
    const range = quarterRange(q);
    const states = items.map(i => stateOf(i, trackers(i.tracker), range, asOf));
    const got = states.filter(s => s.done).length;
    return { n: items.length, got, pct: mean(states.map(s => s.pct || 0)), done: items.length > 0 && got === items.length };
  }
  /* Monthly follow-through inside a quarter: each month is worth a third, so planning a new month never lowers it. */
  function washState(monthItems, trackers, q) {
    return mean([0, 1, 2].map(k => {
      const m = monthKeys[q * 3 - 3 + k];
      return mean(monthItems.filter(i => i.m === m).map(i => stateOf(i, trackers(i.tracker), monthRange(m)).pct).filter(p => p !== null));
    }));
  }
  function pace(pct, today) {
    const due = today < yearRange.from ? 0 : elapsed(today, yearRange);
    const gap = Math.round((pct - due) * 100);
    return { due, gap, word: Math.abs(gap) <= 3 ? 'On pace' : gap > 0 ? `${gap}% ahead of pace` : `${-gap}% behind pace` };
  }

  /* ---------- reading a typed or pasted line ----------
     "Gym sessions x12" counts down, "No added sugars" and "... daily" track days, "Lose 2kg" is measured, the rest is a tick. */
  const SMALL = new Set('session sessions time times class classes daily achieved every day days each consistently regularly across month week quarter the a an of this my in to and'.split(' '));
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  function baseName(text) {
    const words = text.toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/£?\d[\d,.]*\s?(kg|kgs|g|lbs?|k|km|%|hrs?|mins?|h)?\+?/g, ' ').split(/[^a-z']+/).filter(w => w && !SMALL.has(w));
    return slug(words.join(' ')) || slug(text) || 'item';
  }
  const LETTER = { count: 'c', daily: 'd', level: 'l' };
  const trackerKey = (kind, text) => (LETTER[kind] ? `${LETTER[kind]}-${baseName(text)}` : null);

  function parseLine(raw) {
    let s = String(raw).replace(/^["'“”\s>]*(?:[-–—•*·▪◦‣☐□✔✅]+|\d{1,2}[.)](?=\s))?\s*/, '').replace(/["”]\s*$/, '').trim();
    let note = '';
    const br = s.match(/\s*\[([^\]]+)\]\s*$/);
    if (br) { note = br[1].trim(); s = s.slice(0, br.index).trim(); }
    if (!s) return null;
    const out = { text: s, kind: 'tick' };
    if (note) out.note = note;
    let m;
    if ((m = s.match(/^(lose|drop|cut|shed|gain|add|put on)\s+(\d+(?:\.\d+)?)\s*(kgs?|lbs?|%)(?![a-z])/i))) {
      const down = /lose|drop|cut|shed/i.test(m[1]);
      out.kind = 'level'; out.unit = m[3].toLowerCase().replace(/s$/, ''); out.change = (down ? -1 : 1) * Number(m[2]);
      const f = note.match(/first\s+(\d+)\s+(?:days?|weigh|readings?)/i);
      if (f) out.base = Number(f[1]);
      out.tracker = out.unit === '%' ? 'l-body-fat' : 'l-weight';
    } else if ((m = s.match(/^(.+?)\s+[x×]\s?(\d{1,4}(?:\.\d+)?)$/i))) {
      out.kind = 'count'; out.text = m[1]; out.target = Number(m[2]);
    } else if ((m = s.match(/^(\d{1,4})\s?[x×]\s+(.+)$/i))) {
      out.kind = 'count'; out.text = m[2]; out.target = Number(m[1]);
    } else if ((m = s.match(/^(?:save|earn|make|invest|pay off)\s+£\s?(\d[\d,]*(?:\.\d+)?)(k)?(?![a-z])/i))) {
      out.kind = 'count'; out.unit = '£'; out.target = Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1);
    } else if (/\b(daily|every ?day|each day|per day|a day)\b/i.test(s) || /^no\s+\S/i.test(s)) out.kind = 'daily';
    else if (/\b(consistently|regularly)\b/i.test(s)) out.kind = 'count';
    if (!out.tracker) { const k = trackerKey(out.kind, out.text); if (k) out.tracker = k; }
    return out;
  }
  /* a pasted list: one goal per line, skipping blank lines and headings that end in a colon */
  const parseList = text => String(text).split(/\r?\n/).filter(l => l.trim() && !/:\s*$/.test(l) && !/^["'\s]+$/.test(l)).map(parseLine).filter(Boolean);

  /* a goal nobody has given words to goes by the telling words in its own name */
  const DULL = new Set('the and for with from into that this your mine more most less better best get got getting have having make making made start starting become becoming build building achieve achieving finish complete goal goals new year years month monthly week weekly day days daily every time times own first next big good great can will all out our work working'.split(' '));
  const ownWords = g => [...new Set(`${g.title || ''} ${g.short || ''}`.toLowerCase().split(/[^a-z']+/).filter(w => w.length > 2 && !DULL.has(w)))].flatMap(w => (w.endsWith('s') && w.length > 4 ? [w, w.slice(0, -1)] : [w, `${w}s`]));
  /* which goal a line belongs to, from the words each goal lists; the longest matching word wins */
  function linkGoal(text, goals) {
    const words = new Set(text.toLowerCase().replace(/\d+/g, ' ').split(/[^a-z£']+/).filter(Boolean));
    if (/£/.test(text)) words.add('£');
    let best = null, len = 0;
    for (const g of goals) for (const w of String(g.words || ownWords(g).join(',')).toLowerCase().split(/[,\n]+/).map(x => x.trim()).filter(Boolean)) {
      if (words.has(w) && w.length > len) { best = g.id; len = w.length; }
    }
    return best;
  }

  /* one week's fair share of a month's goal, for planning */
  function weekShare(it, s, week, month) {
    const from = week.from > month.from ? week.from : month.from;
    const weeks = Math.max(1, Math.round((between(from, month.to) + 1) / 7));
    if (s.kind === 'count' && s.target !== null) return { kind: 'count', text: it.text, target: Math.max(1, Math.ceil(s.left / weeks)), tracker: it.tracker, unit: it.unit || null };
    if (s.kind === 'daily') return { kind: 'daily', text: it.text, tracker: it.tracker };
    if (s.kind === 'level' && !s.need && s.left) {
      const c = Math.max(0.1, round(s.left / weeks, 1)) * (s.down ? -1 : 1);
      return { kind: 'level', text: `${s.down ? 'Lose' : 'Gain'} ${Math.abs(c)}${it.unit || ''}`, change: c, unit: it.unit || null, tracker: it.tracker };
    }
    return null;
  }

  globalThis.Model = { YEAR, MONTHS, ymd, toDate, addDays, between, monday, clampDay, monthRange, quarterRange, weekRange, yearRange, monthKeys, monthName, quarterOf, span, eachDay,
    day, weekday, elapsed, round, mean, num, amount, entries, stateOf, streak, quarterState, washState, pace, trackerKey, parseLine, parseList, linkGoal, ownWords, weekShare };
})();
