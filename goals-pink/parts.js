/* Parts: the shared pieces every view is built from. One row design covers everything you can track:
   a button on the left that logs it, a strip that fills, and what is left on the right. */
const { html, render, useState, useEffect, useLayoutEffect, useRef } = htmPreact;
const M = Model, S = Store;

/* what the page is showing right now (nothing here is saved to the database) */
const ui = { route: 'home', month: null, week: null, q: null, openKey: null, logKey: null, drafts: {}, toast: null, menu: false, sheet: null, notesOf: '', noteFor: '', showDone: {} };

const today = () => M.ymd(new Date());
const inYear = () => M.clampDay(today(), M.yearRange);
const thisMonth = () => inYear().slice(0, 7);
const thisQuarter = () => M.quarterOf(inYear());
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.id < b.id ? -1 : 1);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

const TIERS = ['major', 'accessory', 'other'];
const DYES = ['red', 'blue', 'gold', 'mint', 'sky', 'butter'];
const goalsOf = tier => S.list('goals').filter(g => (g.tier || 'other') === tier).sort(byOrder);
const allGoals = () => TIERS.flatMap(goalsOf);
const goalById = id => (id ? S.doc('goals', id) : null);
/* a goal's liquid: three shades of its colour. Goals without one get the neutral liquid. */
const skin = g => { const k = g && DYES.includes(g.dye) ? g.dye : 'pearl'; return `--c1:var(--${k}1);--c2:var(--${k}2);--c3:var(--${k}3);--t:var(--${k}t);--ft:${k === 'pearl' ? 'var(--pearlt)' : '#fff'}`; };
const shortName = g => g.short || g.title;
const WEIGHT = new Set(['kg', 'lb', 'lbs', 'st']);

const tracker = key => S.doc('trackers', key);
const rangeFor = (col, it) => (col === 'month_goals' ? M.monthRange(it.m) : col === 'week_items' ? M.weekRange(it.w) : col === 'quarter_targets' ? M.quarterRange(it.q) : M.yearRange);
const stateFor = (col, it, asOf) => M.stateOf(it, tracker(it.tracker), rangeFor(col, it), asOf);
/* a to-do pulled into a week points back at the original, so ticking either one ticks both */
function source(col, it) {
  if (it.ref) { const [c, id] = it.ref.split('/'); const d = S.doc(c, id); if (d) return { col: c, it: d }; }
  return { col, it };
}

/* ---------- changes ---------- */
function say(text, undo) {
  clearTimeout(say.timer);
  ui.toast = { text, undo };
  say.timer = setTimeout(() => { ui.toast = null; draw(); }, 7000);
  draw();
}
function commit(list, message) {
  if (!list.length) return;
  const undo = S.change(list);
  if (message) say(message, () => S.change(undo));
}
const patch = (col, id, d) => ({ t: 'patch', col, id, d });
const put = (col, d, id = newId()) => ({ t: 'set', col, id, d });
const drop = (col, id) => ({ t: 'del', col, id });

const toggleTick = (col, it) => commit([patch(col, it.id, { done: !it.done, doneOn: it.done ? null : today() })]);
function logOne(col, it, v = 1, day) {
  const d = day || M.clampDay(today(), rangeFor(col, it));
  const id = it.kind === 'count' ? `${d}-${newId().slice(-6)}` : d;
  commit([patch('trackers', it.tracker, { kind: it.kind, log: { [id]: { d, v } } })]);
}
function unlog(it, entry, message) { commit([patch('trackers', it.tracker, { log: { [entry.id]: null } })], message); }
function toggleDay(it, d) {
  const on = M.entries(tracker(it.tracker)).some(e => e.d === d);
  commit([patch('trackers', it.tracker, { kind: 'daily', log: { [d]: on ? null : { d, v: 1 } } })]);
}
/* add typed or pasted lines to a list, each linked to the goal its words point to */
function addLines(col, lines, extra, noun = 'goal') {
  const last = Math.max(0, ...S.list(col).map(x => x.order || 0));
  const made = lines.map((l, i) => put(col, { ...l, goal: extra.goal || M.linkGoal(l.text, allGoals()) || null, order: last + (i + 1) * 10, ...extra }));
  commit(made, made.length > 1 ? `${made.length} ${noun}s added` : null);
}
/* a fresh copy for another month, quarter or week, without what was logged */
function blank(it) { const { id, done, doneOn, ref, ...rest } = it; return rest; }
function sendToWeek(col, it, w) {
  const name = w === M.monday(today()) ? 'this week' : 'next week';
  if (S.list('week_items').some(x => x.w === w && x.ref === `${col}/${it.id}`)) return say(`Already in ${name}`);
  commit([put('week_items', { w, kind: 'tick', text: it.text, goal: it.goal || null, ref: `${col}/${it.id}`, order: Date.now() })], `Added to ${name}`);
}

/* ---------- small pieces ---------- */
const PATHS = {
  plus: 'M12 5v14M5 12h14', tick: 'M4.5 12.8l4.8 4.7L19.5 7', dots: 'M5.500 12h.010M12 12h.010M18.500 12h.010', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
  up: 'M12 19V6M6 11l6-6 6 6', down: 'M12 5v13M6 13l6 6 6-6', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', send: 'M4 6h16v14H4zM4 10h16M12 12.5v5M9.5 15h5', copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  home: 'M7 3.5h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM5 12c2.3-1.6 4.7 1.6 7 0s4.7-1.6 7 0', quarters: 'M5.5 4h3.5a1.5 1.5 0 0 1 1.500 1.500v3.500a1.500 1.500 0 0 1-1.500 1.500H5.500A1.500 1.500 0 0 1 4 9V5.500A1.500 1.500 0 0 1 5.500 4zM15 4h3.500A1.500 1.500 0 0 1 20 5.500V9a1.500 1.500 0 0 1-1.500 1.500H15A1.500 1.500 0 0 1 13.500 9V5.500A1.500 1.500 0 0 1 15 4zM5.500 13.500H9A1.500 1.500 0 0 1 10.500 15v3.500A1.500 1.500 0 0 1 9 20H5.500A1.500 1.500 0 0 1 4 18.500V15a1.500 1.500 0 0 1 1.500-1.500zM15 13.500h3.500A1.500 1.500 0 0 1 20 15v3.500a1.500 1.500 0 0 1-1.500 1.500H15a1.500 1.500 0 0 1-1.500-1.500V15a1.500 1.500 0 0 1 1.500-1.500z', months: 'M6.500 5.500h11A2.500 2.500 0 0 1 20 8v9.500a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 17.500V8a2.500 2.500 0 0 1 2.500-2.500zM4 10.500h16M8.500 3.500v4M15.500 3.500v4', weeks: 'M4 6h16M4 12h16M4 18h9',
  actions: 'M12.800 3.500L5.500 13h5.700l-1 7.500 8.300-10.300h-5.900z', notes: 'M7 4h10a2 2 0 0 1 2 2v8.500L13.500 20H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM19 14.500h-3.500a2 2 0 0 0-2 2V20M8.500 8.500h7M8.500 12h4',
};
const Icon = ({ n, s = 20 }) => html`<svg class="ic" viewBox="0 0 24 24" width=${s} height=${s} aria-hidden="true"><path d=${PATHS[n]}/></svg>`;
const Tag = ({ g, plain }) => html`<span class="tag" style=${skin(g)}><i></i>${plain ? null : shortName(g)}</span>`;
const Check = ({ on, label, onClick, off, id }) => html`<button type="button" id=${id} class=${`check${on ? ' on' : ''}`} role="checkbox" aria-checked=${!!on} aria-label=${label} title=${label} disabled=${off} onClick=${onClick}><i><${Icon} n="tick" s=${18}/></i></button>`;
const Plus = ({ label, onClick, on }) => html`<button type="button" class=${`plus${on ? ' on' : ''}`} aria-label=${label} title=${label} onClick=${onClick}><i><${Icon} n=${on ? 'close' : 'plus'} s=${18}/></i></button>`;
const Btn = ({ n, children, onClick, kind = '', label }) => html`<button type="button" class=${`btn ${kind}`} aria-label=${label} title=${label} onClick=${onClick}>${n && html`<${Icon} n=${n} s=${17}/>`}${children}</button>`;

/* one line to type in; pasting several lines adds them all */
function Composer({ id, placeholder, label, onAdd, button = 'Add' }) {
  const add = text => { const lines = M.parseList(text); if (lines.length) onAdd(lines); ui.drafts[id] = ''; draw(); };
  return html`<form class="composer" onSubmit=${e => { e.preventDefault(); add(ui.drafts[id] || ''); }}>
    <input id=${id} value=${ui.drafts[id] || ''} placeholder=${placeholder} aria-label=${label || placeholder} autocomplete="off" enterkeyhint="done"
      onInput=${e => { ui.drafts[id] = e.target.value; }}
      onPaste=${e => { const t = e.clipboardData?.getData('text') || ''; if (/\n/.test(t.trim())) { e.preventDefault(); add(t); } }}/>
    <button type="submit">${button}</button>
  </form>`;
}

/* a line of text you can edit in place; it grows with what you write and saves when you leave it */
function Line({ id, text, label, onSave }) {
  const box = useRef(), fit = () => { const el = box.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } };
  useLayoutEffect(fit, [text]);
  useEffect(() => { addEventListener('resize', fit); document.fonts?.ready.then(fit); return () => removeEventListener('resize', fit); }, []);
  return html`<textarea ref=${box} id=${id} rows="1" aria-label=${label} defaultValue=${text} onInput=${fit} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} onChange=${e => onSave(e.target.value.replace(/\s+/g, ' ').trim())}></textarea>`;
}

/* ---------- the strip: one small glass per session or day, or one long tube for amounts ---------- */
function Strip({ col, it, s }) {
  const range = rangeFor(col, it), now = today();
  if (s.kind === 'count' && s.target !== null && s.target <= (col === 'quarter_targets' ? 14 : 31) && Number.isInteger(s.target) && !it.unit) {
    return html`<div class="strip tap">${Array.from({ length: s.target }, (_, i) => {
      const on = s.done && s.value < s.target ? true : i < s.value, e = s.entries[i];
      return html`<button type="button" key=${i} tabindex="-1" class=${on ? 'on' : ''} title=${on ? (e ? `Logged ${M.day(e.d, true)}. Click to take one off.` : 'Logged') : 'Click to log one'}
        aria-label=${on ? `${i + 1} logged` : `Log number ${i + 1}`} onClick=${() => (i < s.value ? unlog(it, s.entries[s.entries.length - 1], 'Took one off') : logOne(col, it))}></button>`;
    })}</div>`;
  }
  if (s.kind === 'count' && s.target === null) {
    return s.entries.length ? html`<div class="strip open">${s.entries.slice(-31).map(e => html`<i key=${e.id} class="on" title=${M.day(e.d, true)}></i>`)}</div>` : null;
  }
  if (s.kind === 'daily' && M.span(range) <= 31) {
    const week = M.span(range) <= 7;
    return html`<div class="strip tap days">${M.eachDay(range).map(d => {
      const on = s.days.has(d), cls = `${on ? 'on ' : d < now ? 'miss ' : ''}${d === now ? 'now ' : ''}${M.weekday(d) === 'Mon' ? 'mon' : ''}`;
      return html`<button type="button" key=${d} tabindex="-1" class=${cls} title=${`${M.day(d, true)}${on ? ', done' : ''}`} aria-label=${`${M.day(d, true)}, ${on ? 'done' : 'not done'}`} onClick=${() => toggleDay(it, d)}>${week && html`<b>${M.weekday(d)[0]}</b>`}</button>`;
    })}</div>`;
  }
  if (s.kind === 'level' && s.need) {
    return html`<div class="strip weigh">${Array.from({ length: s.base }, (_, i) => { const e = s.entries[i]; return html`<i key=${i} class=${e ? 'on' : ''}><b>${e ? M.amount(e.v, it.unit) : `${WEIGHT.has(it.unit) ? 'Weigh-in' : 'Reading'} ${i + 1}`}</b></i>`; })}</div>`;
  }
  if (s.kind === 'steps') return html`<div class="strip">${s.steps.map((x, i) => html`<i key=${x.id} class=${i < s.value || s.done ? 'on' : ''}></i>`)}</div>`;
  return html`<div class="strip one"><i style=${`--p:${s.pct || 0}`}></i></div>`;
}

function Figure({ it, s }) {
  if (s.done) return html`<div class="fig ok"><${Icon} n="tick" s=${19}/><span>Done${s.over ? `, ${M.amount(s.over, it.unit)} over` : ''}</span></div>`;
  if (s.kind === 'count') return s.target === null ? html`<div class="fig"><b>${s.value}</b> <span>logged</span></div>` : html`<div class="fig"><b>${M.amount(s.left, it.unit)}</b> <span>to go</span></div>`;
  if (s.kind === 'daily') return html`<div class="fig"><b>${s.value}</b> <span>of ${s.target} days</span></div>`;
  if (s.kind === 'steps') return html`<div class="fig"><b>${s.left}</b> <span>to go</span></div>`;
  if (s.kind === 'level') return s.left === null ? html`<div class="fig quiet"><span>Aim: ${M.amount(s.target, it.unit)}${it.per || ''}</span></div>` : html`<div class="fig"><b>${M.amount(s.left, it.unit)}</b> <span>to go</span></div>`;
  return null;
}

/* the line of small print under a name: what matters most about it right now */
function hint(col, it, s) {
  const range = rangeFor(col, it), now = today();
  const left = now < range.from ? M.span(range) : M.between(now, range.to) + 1;
  if (s.done) return it.doneOn && s.kind === 'tick' ? `Done ${M.day(it.doneOn)}` : '';
  if (s.kind === 'count' && s.target !== null && col !== 'week_items' && left > 7 && s.left > 0 && !it.unit) return `${Math.ceil(s.left / (left / 7))} a week gets you there`;
  if (s.kind === 'daily') { const n = M.streak(tracker(it.tracker), now); if (n > 1) return `${n} days in a row`; }
  if (s.kind === 'level') {
    if (s.need) return `${plural(s.need, WEIGHT.has(it.unit) ? 'weigh-in' : 'reading')} ${s.need < s.base ? 'left ' : ''}to set your target`;
    if (s.last !== null && s.start !== null) {
      const moved = s.moved ? `${M.amount(Math.abs(s.moved), it.unit)} ${s.down ? (s.moved > 0 ? 'lost' : 'up') : s.moved > 0 ? 'up' : 'down'}, ` : '';
      return `${moved}now ${M.amount(s.last, it.unit)}, target ${M.amount(s.target, it.unit)}`;
    }
  }
  return '';
}

/* number and day, for weigh-ins, amounts and scores */
function LogForm({ col, it, s, onDone }) {
  const box = useRef(), key = `log-${col}-${it.id}`;
  useEffect(() => { box.current?.focus(); }, []);
  const [when, setWhen] = useState(M.clampDay(today(), rangeFor(col, it)));
  const save = e => {
    e.preventDefault();
    const v = M.num(String(ui.drafts[key] || '').replace(/[,£\s]/g, '').replace(/[a-z%]+$/i, ''));
    if (v === null) return box.current?.focus();
    logOne(col, it, v, when); ui.drafts[key] = ''; onDone();
  };
  const money = it.unit === '£';
  return html`<form class="logform" onSubmit=${save} onKeyDown=${e => e.key === 'Escape' && onDone()}>
    <label><span>${it.ask || (s.kind === 'count' ? 'Amount' : it.unit === 'kg' ? 'Weight' : 'Reading')}</span><span class="with">${money && html`<em>£</em>`}<input ref=${box} id=${key} inputmode="decimal" autocomplete="off" value=${ui.drafts[key] || ''} onInput=${e => { ui.drafts[key] = e.target.value; }}/>${!money && it.unit && html`<em>${it.unit}</em>`}</span></label>
    <label><span>Day</span><input type="date" id=${`${key}-day`} value=${when} onChange=${e => e.target.value && setWhen(e.target.value)}/></label>
    <button type="submit" class="btn solid">Save</button>
  </form>`;
}

/* ---------- one row ---------- */
function Row({ col, it: mine, week, bare }) {
  const { col: sc, it } = source(col, mine);
  const s = stateFor(mine.ref ? sc : col, it), key = `${col}/${mine.id}`, open = ui.openKey === key, logging = ui.logKey === key;
  const g = goalById(it.goal), range = rangeFor(col, mine), now = today(), sub = hint(mine.ref ? sc : col, it, s);
  const typed = s.kind === 'level' || (s.kind === 'count' && (it.unit || (s.target !== null && (s.target > 31 || !Number.isInteger(s.target)))));
  const d = M.clampDay(now, range), tick = s.kind === 'tick';
  const control = tick ? html`<${Check} on=${s.done} label=${s.done ? `Untick ${it.text}` : `Tick off ${it.text}`} onClick=${() => toggleTick(sc, it)}/>`
    : s.kind === 'daily' ? html`<${Check} on=${s.days.has(d)} label=${`${it.text}, ${d === now ? 'today' : M.day(d, true)}`} onClick=${() => toggleDay(it, d)}/>`
    : html`<${Plus} on=${logging} label=${typed ? `Log ${it.text}` : `Log one: ${it.text}`} onClick=${() => { if (typed) { ui.logKey = logging ? null : key; draw(); } else logOne(col, it); }}/>`;
  return html`<li class=${`row k-${s.kind}${s.done ? ' done' : ''}${open ? ' open' : ''}`} style=${skin(g)}>
    ${control}
    <button type="button" class="what" aria-expanded=${open} onClick=${() => { ui.openKey = open ? null : key; draw(); }}>
      <b>${it.text}</b>${((g && !bare) || (tick && sub)) && html`<span class="sub">${g && !bare && html`<${Tag} g=${g}/>`}${tick && sub && html`<span>${sub}</span>`}</span>`}
    </button>
    ${!tick && html`<div class="gauge"><${Strip} col=${col} it=${it} s=${s}/>${s.kind === 'count' && s.target === null
      ? html`<span class="hint">${!s.done && html`<button type="button" onClick=${() => { ui.openKey = key; draw(); setTimeout(() => document.getElementById(`f-${it.id}-t`)?.focus(), 80); }}>Set a number</button>`}<button type="button" onClick=${() => toggleTick(sc, it)}>${s.done ? 'Not done after all' : 'Tick off'}</button></span>`
      : sub && html`<span class="hint">${sub}</span>`}</div><${Figure} it=${it} s=${s}/>`}
    ${week && tick && html`<select class="dayof" id=${`day-${mine.id}`} aria-label=${`Day for ${it.text}`} value=${mine.day || ''} onChange=${e => commit([patch(col, mine.id, { day: e.target.value || null })])}>
      <option value="">Any day</option>${M.eachDay(range).map(x => html`<option key=${x} value=${x}>${M.weekday(x)} ${M.toDate(x).getDate()}</option>`)}</select>`}
    <button type="button" class="dots" aria-label=${`${open ? 'Close' : 'Edit'} ${it.text}`} aria-expanded=${open} onClick=${() => { ui.openKey = open ? null : key; draw(); }}><${Icon} n=${open ? 'close' : 'dots'}/></button>
    ${logging && html`<${LogForm} key=${key} col=${col} it=${it} s=${s} onDone=${() => { ui.logKey = null; draw(); }}/>`}
    ${open && html`<${Editor} key=${key} col=${col} mine=${mine} sc=${sc} it=${it} s=${s}/>`}
  </li>`;
}
const Rows = ({ col, items, week, bare }) => html`<ul class="rows">${items.map(i => html`<${Row} key=${i.id} col=${col} it=${i} week=${week} bare=${bare}/>`)}</ul>`;

/* ---------- editing ---------- */
const GoalSelect = ({ id, value, onChange, none = 'No goal' }) => html`<select id=${id} value=${value || ''} onChange=${e => onChange(e.target.value || null)}>
  <option value="">${none}</option>${TIERS.map(t => { const list = goalsOf(t); return list.length ? html`<optgroup key=${t} label=${{ major: 'Major goals', accessory: 'Accessory goals', other: 'Other goals' }[t]}>${list.map(g => html`<option key=${g.id} value=${g.id}>${shortName(g)}</option>`)}</optgroup>` : null; })}</select>`;

/* the fields that belong to each way of tracking */
function KindFields({ col, it, set }) {
  const id = `f-${it.id}`, n = e => M.num(e.target.value);
  if (it.kind === 'count') return html`<label>Target<input id=${`${id}-t`} type="number" min="0" step="any" inputmode="decimal" placeholder="None" defaultValue=${it.target ?? ''} onChange=${e => set({ target: n(e) })}/></label>
    <label>Unit, if it's an amount<input id=${`${id}-u`} defaultValue=${it.unit || ''} placeholder="Such as £ or km" onChange=${e => set({ unit: e.target.value.trim() || null })}/></label>`;
  if (it.kind === 'daily') return html`<label>Days needed<input id=${`${id}-d`} type="number" min="1" inputmode="numeric" placeholder=${`All ${M.span(rangeFor(col, it))}`} defaultValue=${it.days ?? ''} onChange=${e => set({ days: n(e) })}/></label>`;
  if (it.kind !== 'level') return null;
  const by = M.num(it.change), aim = by !== null ? (by < 0 ? 'lose' : 'gain') : it.dir === 'down' ? 'down' : 'up', size = by !== null ? Math.abs(by) : it.target ?? '';
  const save = (a, v) => set(a === 'lose' || a === 'gain' ? { change: v === null ? null : (a === 'lose' ? -1 : 1) * Math.abs(v), target: null, dir: null } : { change: null, target: v, dir: a });
  return html`<label>Aim<select id=${`${id}-a`} value=${aim} onChange=${e => save(e.target.value, M.num(size))}><option value="lose">Lose</option><option value="gain">Gain</option><option value="up">Get up to</option><option value="down">Get down to</option></select></label>
    <label>How much<input id=${`${id}-h`} type="number" step="any" inputmode="decimal" defaultValue=${size} onChange=${e => save(aim, n(e))}/></label>
    <label>Unit<input id=${`${id}-u`} defaultValue=${it.unit || ''} onChange=${e => set({ unit: e.target.value.trim() || null })}/></label>
    <label>Start from<input id=${`${id}-s`} type="number" step="any" inputmode="decimal" placeholder=${it.base ? `Average of first ${it.base}` : 'First reading'} defaultValue=${it.start ?? ''} onChange=${e => set({ start: n(e) })}/></label>
    <label>Readings to average first<input id=${`${id}-b`} type="number" min="0" max="14" inputmode="numeric" placeholder="None" defaultValue=${it.base || ''} onChange=${e => set({ base: n(e) })}/></label>`;
}
const KINDS = [['tick', 'Tick once'], ['count', 'Countdown'], ['daily', 'Every day'], ['level', 'Measure']];

/* every entry behind a number, each one removable, with a way to add one for another day */
function LogList({ col, it, s }) {
  const range = rangeFor(col, it);
  if (s.kind === 'daily') {
    const now = today(), list = M.span(range) <= 31 ? M.eachDay(range) : M.eachDay(M.monthRange(M.clampDay(now, range).slice(0, 7)));
    const gap = (M.toDate(list[0]).getDay() + 6) % 7;
    return html`<div class="wide"><span class="lab">Tap a day to change it</span><div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => html`<span key=${i}>${x}</span>`)}
      ${list.map((d, i) => html`<button type="button" key=${d} style=${i ? '' : `grid-column:${gap + 1}`} class=${`${s.days.has(d) ? 'on' : ''}${d === now ? ' now' : ''}`} aria-pressed=${s.days.has(d)} aria-label=${M.day(d, true)} onClick=${() => toggleDay(it, d)}>${M.toDate(d).getDate()}</button>`)}</div></div>`;
  }
  if (!s.entries) return null;
  const also = [['week_items', 'this week'], ['month_goals', 'the month'], ['quarter_targets', 'the quarter']].filter(([c]) => c !== col && S.list(c).some(x => x.tracker === it.tracker && x.kind === it.kind)).map(([, n]) => n);
  const [d, setD] = useState(M.clampDay(today(), range)), [v, setV] = useState('');
  const plainCount = s.kind === 'count' && !it.unit;
  return html`<div class="wide"><span class="lab">Logged so far</span><div class="logs">
      ${s.entries.length ? s.entries.map(e => html`<span key=${e.id}>${M.day(e.d, true)}${plainCount && e.v === 1 ? '' : html` <b>${M.amount(e.v, it.unit)}</b>`}<button type="button" aria-label=${`Remove ${M.day(e.d, true)}`} onClick=${() => unlog(it, e, 'Entry removed')}><${Icon} n="close" s=${14}/></button></span>`) : html`<em>Nothing yet</em>`}</div>${also.length > 0 && html`<p class="also">Also counts in ${also.join(' and ')}.</p>`}
    <form class="logform" onSubmit=${e => { e.preventDefault(); const x = plainCount && v === '' ? 1 : M.num(v); if (x === null) return; logOne(col, it, x, d); setV(''); }}>
      <label><span>Day</span><input id=${`ld-${it.id}`} type="date" value=${d} onChange=${e => e.target.value && setD(e.target.value)}/></label>
      ${!plainCount && html`<label><span>Value</span><input id=${`lv-${it.id}`} inputmode="decimal" autocomplete="off" value=${v} onInput=${e => setV(e.target.value)}/></label>`}
      <button type="submit" class="btn">Add to that day</button></form></div>`;
}

function Editor({ col, mine, sc, it, s }) {
  const set = d => commit([patch(sc, it.id, d)]), id = `e-${mine.id}`, close = () => { ui.openKey = null; draw(); };
  const tw = M.monday(today()), nw = M.addDays(tw, 7);
  const peers = S.list(col).filter(x => (col === 'month_goals' ? x.m === mine.m : col === 'week_items' ? x.w === mine.w : x.q === mine.q && x.goal === mine.goal)).sort(byOrder);
  const same = peers.filter(x => (x.kind === 'tick') === (mine.kind === 'tick') && (x.kind === 'daily') === (mine.kind === 'daily')), at = same.findIndex(x => x.id === mine.id);
  const swap = to => { const other = same[at + to]; commit([patch(col, mine.id, { order: other.order || 0 }), patch(col, other.id, { order: mine.order || 0 })]); };
  const later = col === 'month_goals' ? M.monthKeys[M.monthKeys.indexOf(mine.m) + 1] : null;
  return html`<div class="edit" onKeyDown=${e => e.key === 'Escape' && close()}>
    <label class="wide">Name<input id=${`${id}-n`} defaultValue=${it.text} onChange=${e => e.target.value.trim() && set({ text: e.target.value.trim() })}/></label>
    ${!mine.ref && html`<div class="wide"><span class="lab">How to track it</span><div class="seg" role="group" aria-label="How to track it">${KINDS.map(([k, name]) => html`<button type="button" key=${k} aria-pressed=${(it.kind || 'tick') === k} onClick=${() => (it.kind || 'tick') !== k && set({ kind: k, tracker: M.trackerKey(k, it.text), done: false, doneOn: null })}>${name}</button>`)}</div></div>
    <${KindFields} key=${it.kind} col=${col} it=${it} set=${set}/>`}
    <label>Goal it serves<${GoalSelect} id=${`${id}-g`} value=${it.goal} onChange=${g => set({ goal: g })}/></label>
    <label class="wide">Note<textarea id=${`${id}-o`} rows="2" defaultValue=${it.note || ''} onChange=${e => set({ note: e.target.value.trim() || null })}></textarea></label>
    ${!mine.ref && html`<${LogList} key=${`log-${it.kind}`} col=${col} it=${it} s=${s}/>`}
    <div class="wide acts">
      ${col !== 'week_items' && s.kind === 'tick' && !s.done && html`<${Btn} n="send" onClick=${() => sendToWeek(col, it, tw)}>This week</${Btn}><${Btn} n="send" onClick=${() => sendToWeek(col, it, nw)}>Next week</${Btn}>`}
      ${later && html`<${Btn} n="copy" onClick=${() => commit([put('month_goals', { ...blank(it), m: later })], `Copied to ${M.monthName(later)}`)}>Copy to ${M.monthName(later)}</${Btn}>`}
      ${s.kind !== 'tick' && html`<${Btn} n="tick" onClick=${() => toggleTick(sc, it)}>${it.done ? 'Not done after all' : 'Mark as done'}</${Btn}>`}
      ${at > 0 && html`<${Btn} n="up" label="Move up" onClick=${() => swap(-1)}/>`}
      ${at > -1 && at < same.length - 1 && html`<${Btn} n="down" label="Move down" onClick=${() => swap(1)}/>`}
      <${Btn} n="bin" onClick=${() => { ui.openKey = null; commit([drop(col, mine.id)], mine.ref ? 'Taken out of this week' : `Deleted "${it.text}"`); }}>${mine.ref ? 'Take out of week' : 'Delete'}</${Btn}>
      <span class="grow"></span><${Btn} kind="solid" onClick=${close}>Close</${Btn}>
    </div>
  </div>`;
}

/* ---------- notes ---------- */
function NoteBox({ id, on, label, placeholder }) {
  const save = () => { const text = (ui.drafts[id] || '').trim(); if (!text) return; commit([put('notes', { on: on || '', text, at: Date.now() })]); ui.drafts[id] = ''; draw(); };
  return html`<form class="notebox" onSubmit=${e => { e.preventDefault(); save(); }}><textarea id=${id} rows="3" aria-label=${label} placeholder=${placeholder} value=${ui.drafts[id] || ''} onInput=${e => { ui.drafts[id] = e.target.value; }}
    onKeyDown=${e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}></textarea><button type="submit" class="btn solid">Save note</button></form>`;
}
const noteWhen = at => { const d = new Date(at), t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return `${M.day(M.ymd(d), true)}, ${t}`; };
function Note({ n, showGoal }) {
  const [edit, setEdit] = useState(false);
  const [kind, id] = String(n.on || '').split(':'), g = kind === 'goal' ? goalById(id) : null;
  return html`<li class="note"><div class="sub">${showGoal && g && html`<a href=${`#goal-${g.id}`}><${Tag} g=${g}/></a>`}${showGoal && kind === 'month' && html`<span>${M.monthName(id)}</span>`}<span>${noteWhen(n.at)}</span>
      <span class="grow"></span><button type="button" onClick=${() => setEdit(!edit)}>${edit ? 'Cancel' : 'Edit'}</button><button type="button" onClick=${() => commit([drop('notes', n.id)], 'Note deleted')}>Delete</button></div>
    ${edit ? html`<form class="notebox" onSubmit=${e => { e.preventDefault(); const t = e.target.elements[0].value.trim(); if (t) commit([patch('notes', n.id, { text: t })]); setEdit(false); }}><textarea id=${`n-${n.id}`} rows="4" aria-label="Edit note" defaultValue=${n.text}></textarea><button type="submit" class="btn solid">Save</button></form>` : html`<p>${n.text}</p>`}</li>`;
}
const notesFor = on => S.list('notes').filter(n => (on === null ? true : (n.on || '') === on)).sort((a, b) => b.at - a.at);
