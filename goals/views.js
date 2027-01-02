/* Views: home, quarters, months, weeks, actions, notes and a page for each goal. Uses the pieces in parts.js. */

/* ---------- reading the plan ---------- */
const targetsOf = (g, q) => S.list('quarter_targets').filter(x => x.goal === g.id && x.q === q).sort(byOrder);
const monthItems = m => S.list('month_goals').filter(x => x.m === m).sort(byOrder);
const weekItems = w => S.list('week_items').filter(x => x.w === w).sort((a, b) => ((a.day || '9') < (b.day || '9') ? -1 : (a.day || '9') > (b.day || '9') ? 1 : byOrder(a, b)));
const actionsOf = g => S.list('actions').filter(x => x.goal === g.id).sort(byOrder);
function quartersOf(g) {
  const months = S.list('month_goals').filter(x => x.goal === g.id);
  return [1, 2, 3, 4].map(q => ({ q, ...M.quarterState(targetsOf(g, q), tracker, q), wash: M.washState(months, tracker, q) }));
}
const goalPct = (g, asOf) => (g.done && (g.doneOn || '0') <= (asOf || '9') ? 1 : M.mean([1, 2, 3, 4].map(q => M.quarterState(targetsOf(g, q), tracker, q, asOf).pct)));
function scoreOf(items, col) {
  const states = items.map(i => { const x = source(col, i); return stateFor(i.ref ? x.col : col, x.it); });
  return { n: items.length, got: states.filter(s => s.done).length, pct: M.mean(states.map(s => s.pct || 0)) };
}
const listOf = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const setting = () => S.doc('app', 'settings') || {};

/* ---------- the vessels: a goal fills with liquid as its targets are done ---------- */
const WAVE = 'M0 14C75 2 150 2 300 14S525 26 600 14S825 2 900 14S1125 26 1200 14V44H0Z', CREST = 'M0 14C75 2 150 2 300 14S525 26 600 14S825 2 900 14S1125 26 1200 14';
const Wave = ({ back }) => html`<svg class=${`wave${back ? ' back' : ''}`} viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true"><path d=${WAVE}/>${!back && html`<path class="crest" d=${CREST}/>`}</svg>`;
/* how full a goal is, and how far its monthly goals have carried it */
function fillOf(g) {
  if (g.tier === 'major') return { level: goalPct(g), pale: g.done ? 0 : M.mean(quartersOf(g).map(q => q.wash)) };
  return { level: stateFor('goals', { ...g, text: g.title, kind: g.kind === 'quarters' ? 'tick' : g.kind || 'tick' }).pct || 0, pale: 0 };
}
function marksOf(g) {
  if (g.tier === 'major') return [1, 2, 3, 4].map(q => ({ at: q / 4, text: `Q${q}` }));
  const t = M.num(g.target), from = M.num(g.start) || 0;
  return g.kind === 'level' && t !== null && M.num(g.start) !== null ? [1, 2, 3, 4].map(k => ({ at: k / 4, text: M.amount(M.round(from + (t - from) * k / 4, 1), g.unit) })) : [0.25, 0.5, 0.75, 1].map(at => ({ at, text: '' }));
}
function Vessel({ g, still }) {
  const { level, pale } = fillOf(g), now = today(), due = now < M.yearRange.from ? null : M.elapsed(now, M.yearRange), pct = Math.round(level * 100), was = useRef(level), [drip, setDrip] = useState(0);
  useEffect(() => { if (level > was.current + 0.0005) setDrip(n => n + 1); was.current = level; }, [level]);
  const inside = level > 0.72, major = g.tier === 'major';
  const body = html`<span class="chamber">
      ${pale > level + 0.004 && html`<i class="pale" style=${`--lv:${pale}`}></i>`}
      <span class=${`liquid${level > 0 ? '' : ' dry'}`}><${Wave} back=${true}/><${Wave}/><i class="body"></i></span>
      ${drip > 0 && html`<i key=${drip} class="drip"></i>`}
      <span class="scale">${marksOf(g).map(m => html`<span key=${m.at} class=${`${m.at <= level + 0.001 ? 'in' : ''}${major && due !== null && Math.abs(m.at - due) < 0.045 ? ' hide' : ''}`} style=${`--at:${m.at}`}>${m.text}</span>`)}
        ${major && due !== null && due < 1 && html`<span class=${`today${due <= level ? ' in' : ''}`} style=${`--at:${Math.max(due, 0.03)}`}>Today</span>`}</span>
      <span class=${`read${inside ? ' in' : ''}`}>${pct}<small>%</small></span>
    </span>
    <span class="foot"><b>${g.title}</b><b class="mini" aria-hidden="true">${shortName(g)}</b></span><i class="shine"></i>`;
  const label = `${g.title}: ${pct}% full`, look = `${skin(g)};--lv:${level}`;
  return still ? html`<div class="vessel" style=${look} role="img" aria-label=${label}>${body}</div>` : html`<a class="vessel" href=${`#goal-${g.id}`} style=${look} aria-label=${label}>${body}</a>`;
}
function verdict(g) {
  if (g.done) return 'Achieved';
  if (!S.list('quarter_targets').some(x => x.goal === g.id)) return 'No targets yet';
  if (today() < M.yearRange.from) return 'Ready to start';
  return M.pace(goalPct(g), today()).word;
}
function quarterWhen(q) {
  const now = today(), r = M.quarterRange(q), wait = M.between(now, r.from), left = M.between(now, r.to) + 1;
  return wait > 0 ? (wait === 1 ? 'starts tomorrow' : `starts ${M.day(r.from)}`) : left > 0 ? `${plural(left, 'day')} left` : 'finished';
}
/* this quarter's targets for the three major goals, ready to tick, lined up under their vessels */
function QuarterShelf() {
  const q = thisQuarter();
  return html`<div class="sheet shelf"><div class="shelfhead"><h2>Q${q}</h2><p>${quarterWhen(q)}</p><a class="btn" href="#quarters">All quarters</a></div>
    <div class="shelfcols">${goalsOf('major').map(g => { const items = targetsOf(g, q); return html`<div key=${g.id} class="shelfcol" style=${skin(g)}><p class="verdict"><i class="bead"></i><span><span class="who">${shortName(g)}: </span>${verdict(g)}</span></p>
      ${items.map(it => { const s = stateFor('quarter_targets', it);
        return s.kind === 'tick' ? html`<button type="button" key=${it.id} class=${`chip${s.done ? ' on' : ''}`} role="checkbox" aria-checked=${s.done} onClick=${() => toggleTick('quarter_targets', it)}><i><${Icon} n="tick" s=${14}/></i><span>${it.text}</span></button>`
          : html`<a key=${it.id} class=${`chip${s.done ? ' on' : ''}`} href=${`#goal-${g.id}`}><i class="gaugelet" style=${`--p:${s.pct || 0}`}></i><span>${it.text} <em>${s.kind === 'level' ? (s.left === null ? '' : `${M.amount(s.left, it.unit)} to go`) : s.target === null ? s.value : `${s.value}/${s.target}`}</em></span></a>`; })}
      ${!items.length && !g.done && html`<a class="chip add" href="#quarters" onClick=${() => { ui.q = q; setTimeout(() => document.getElementById(`q-${g.id}-${q}`)?.focus(), 80); }}><i><${Icon} n="plus" s=${14}/></i><span>Set Q${q} targets</span></a>`}
      ${g.num && (() => { const it = { ...g.num, kind: 'level' }, s = stateFor('goals', it); return html`<a class=${`chip${s.done ? ' on' : ''}`} href=${`#goal-${g.id}`}><i class="gaugelet" style=${`--p:${s.pct || 0}`}></i><span>${g.num.label} <em>${M.amount(s.last ?? s.start ?? 0, it.unit)} of ${M.amount(s.target, it.unit)}</em></span></a>`; })()}</div>`; })}</div></div>`;
}

/* ---------- home ---------- */
function Home() {
  const majors = goalsOf('major'), m = thisMonth(), w = M.monday(today()), set = setting(), rest = [['accessory', 'Accessory goals'], ['other', 'Other goals']];
  return html`<section class="hero" aria-label="Major goals"><div class="hello"><h1>${set.motto || `Your ${M.YEAR} goals`}</h1>${set.vision && html`<p>${set.vision}</p>`}${majors.length > 2 && html`<div class="step"><${Btn} n="plus" onClick=${openMajor}>Add a major goal</${Btn}></div>`}</div>
      ${majors.length > 0 ? html`<div class="vessels">${majors.map(g => html`<${Vessel} key=${g.id} g=${g}/>`)}${Array.from({ length: Math.max(0, 3 - majors.length) }, (_, i) => html`<${Slot} key=${`slot${i}`}/>`)}</div>` : html`<div class="sheet first"><h2>Name your first major goal</h2><p>Each one gets its own vessel to fill. You can add more after this one.</p><${AddGoal} tier="major"/><p>Already have your goals somewhere?</p><div class="step"><${Btn} onClick=${openSync}>Sync from another device</${Btn}><${Btn} onClick=${pickBackup}>Import a backup</${Btn}></div></div>`}</section>
    ${majors.length > 0 && html`<${QuarterShelf}/>`}
    <div class="split"><section class="sheet lead" aria-label=${M.monthName(m)}><${MonthHead} m=${m} link=${true}/><${MonthGoals} m=${m}/></section>
      <aside class="side"><${Week} w=${w}/><${Week} w=${M.addDays(w, 7)} pull=${!weekItems(M.addDays(w, 7)).length}/><${Now}/></aside><${Year}/></div>
    <div class="pair">${rest.map(([tier, title]) => html`<section key=${tier} class="sheet" aria-label=${title}><div class="head"><h2>${title}</h2></div><ul class="rows">${goalsOf(tier).map(g => html`<${GoalRow} key=${g.id} g=${g}/>`)}</ul><${AddGoal} tier=${tier}/></section>`)}</div>`;
}
/* every open action, in goal order, so Home shows what to do as well as how it is going */
function Now() {
  const open = allGoals().flatMap(g => actionsOf(g).filter(a => !a.done).map(a => ({ a, g })));
  return html`<section class="sheet week nowlist" aria-label="Current actions"><div class="head"><h2>Current actions</h2><a class="btn" href="#actions">${open.length ? 'All goals' : 'Add actions'}</a></div>
    ${open.length ? html`<ul class="rows">${open.slice(0, 7).map(({ a, g }) => html`<li key=${a.id} class="row k-tick" style=${skin(g)}><${Check} on=${false} label=${`Tick off ${a.text}`} onClick=${() => toggleTick('actions', a)}/><a class="what" href=${`#goal-${g.id}`}><b>${a.text}</b><span class="sub"><${Tag} g=${g}/></span></a></li>`)}</ul>` : html`<p class="none">What are you doing right now for each goal? List it once and it shows up here.</p>`}</section>`;
}
/* an empty vessel, waiting for a major goal */
const openMajor = () => { ui.menu = false; ui.sheet = 'major'; draw(); };
const Slot = () => html`<button type="button" class="vessel slot" aria-label="Add a major goal" onClick=${openMajor}><span class="chamber"><${Icon} n="plus" s=${30}/></span><span class="foot"><b>Add a major goal</b><b class="mini" aria-hidden="true">Add</b></span><i class="shine"></i></button>`;
function MajorSheet() {
  const box = useRef(), shut = () => { ui.sheet = null; draw(); };
  useEffect(() => { box.current?.querySelector('input')?.focus(); }, []);
  const save = e => { e.preventDefault(); const [title, short, why] = ['title', 'short', 'why'].map(n => e.target.elements[n].value.trim()); if (!title) return e.target.elements.title.focus(); addGoals([{ text: title, short, why }], 'major'); shut(); };
  return html`<div class="veil" onClick=${e => e.target === e.currentTarget && shut()} onKeyDown=${e => e.key === 'Escape' && shut()}><form class="sheet dialog" role="dialog" aria-modal="true" aria-label="Add a major goal" ref=${box} onSubmit=${save}><h2>Add a major goal</h2>
    <label>Goal<input id="major-title" name="title" autocomplete="off"/></label><label>Short name, if the goal is long<input id="major-short" name="short" autocomplete="off"/></label><label>In your words<textarea id="major-why" name="why" rows="2"></textarea></label>
    <div class="step"><button type="submit" class="btn solid">Add goal</button><${Btn} onClick=${shut}>Cancel</${Btn}></div></form></div>`;
}
function addGoals(lines, tier) {
  const major = tier === 'major', used = goalsOf('major').map(g => g.dye), free = DYES.filter(d => !used.includes(d)), last = Math.max(0, ...S.list('goals').map(g => g.order || 0));
  commit(lines.map((l, i) => put('goals', { title: l.text, short: l.short || null, why: l.why || null, tier, order: last + (i + 1) * 10, dye: major ? free[i] || null : null,
    ...(major ? { kind: 'quarters' } : { kind: l.kind, tracker: l.tracker || null, target: l.target ?? null, change: l.change ?? null, base: l.base ?? null, unit: l.unit || null }) })), `Added ${lines.map(l => l.text).join(', ')}`);
}
const AddGoal = ({ tier }) => html`<${Composer} id=${`new-${tier}`} placeholder="Add a goal" onAdd=${lines => addGoals(lines, tier)}/>`;

/* an accessory or other goal: the same row, measured over the whole year */
function GoalRow({ g }) {
  const it = { ...g, text: g.title, kind: g.kind === 'quarters' ? 'tick' : g.kind || 'tick' }, s = stateFor('goals', it), key = `goals/${g.id}`, logging = ui.logKey === key;
  const typed = s.kind === 'level' || (s.kind === 'count' && it.unit);
  const next = actionsOf(g).find(a => !a.done);
  const control = s.kind === 'tick' || s.kind === 'steps' ? html`<${Check} on=${s.done} label=${s.done ? `${g.title}: not achieved after all` : `Mark ${g.title} as achieved`} onClick=${() => toggleTick('goals', g)}/>`
    : s.kind === 'daily' ? html`<${Check} on=${s.days.has(inYear())} label=${`${g.title}, today`} onClick=${() => toggleDay(it, inYear())}/>`
    : html`<${Plus} on=${logging} label=${typed ? `Log ${it.ask || g.title}` : `Add one: ${g.title}`} onClick=${() => { if (typed) { ui.logKey = logging ? null : key; draw(); } else logOne('goals', it); }}/>`;
  return html`<li class=${`row k-${s.kind}${s.done ? ' done' : ''}`} style=${skin(g)}>${control}
    <a class="what" href=${`#goal-${g.id}`}><b>${g.title}</b><span class="sub"><span>${next ? `Now: ${next.text}` : s.kind === 'steps' ? '' : g.why || ''}</span></span></a>
    ${s.kind !== 'tick' && html`${s.kind !== 'steps' && html`<div class="gauge"><${Strip} col="goals" it=${it} s=${s}/></div>`}<${Figure} it=${it} s=${s}/>`}
    <a class="dots" href=${`#goal-${g.id}`} aria-label=${`Open ${g.title}`}><${Icon} n="right"/></a>
    ${s.kind === 'steps' && !g.done && html`<div class="steplist">${s.steps.map(x => html`<button type="button" key=${x.id} class=${`chip${x.done ? ' on' : ''}`} role="checkbox" aria-checked=${!!x.done} onClick=${() => commit([patch('goals', g.id, { steps: { [x.id]: { done: !x.done, doneOn: x.done ? null : today() } } })])}><i><${Icon} n="tick" s=${14}/></i>${x.text}</button>`)}</div>`}
    ${logging && html`<${LogForm} col="goals" it=${it} s=${s} onDone=${() => { ui.logKey = null; draw(); }}/>`}</li>`;
}

/* ---------- months ---------- */
function MonthHead({ m, link }) {
  const sc = scoreOf(monthItems(m), 'month_goals'), now = today(), r = M.monthRange(m), left = M.between(now, r.to) + 1;
  const when = now < r.from ? (M.between(now, r.from) === 1 ? 'starts tomorrow' : `starts ${M.day(r.from)}`) : left > 0 ? `${plural(left, 'day')} left` : 'finished';
  return html`<div class="head">${link ? html`<h2>${M.monthName(m)}</h2>` : html`<h1>${M.monthName(m)}</h1>`}<p>${sc.n ? `${sc.got} of ${sc.n} done, ${when}` : when}</p>${link && html`<a class="btn" href="#months" onClick=${() => { ui.month = m; }}>Open month</a>`}</div>`;
}
function MonthGoals({ m, full }) {
  const items = monthItems(m), nums = items.filter(i => i.kind === 'count' || i.kind === 'level'), daily = items.filter(i => i.kind === 'daily'), ticks = items.filter(i => !i.kind || i.kind === 'tick');
  if (!items.length && !full) return html`<p class="none">Nothing planned for ${M.monthName(m)} yet. <a href="#months">Add this month's goals</a></p>`;
  const monday = M.eachDay(M.monthRange(m)).find(d => M.weekday(d) === 'Mon');
  const mark = d => (M.weekday(d) === 'Mon' || (d.endsWith('-01') && M.between(d, monday) > 2) ? M.toDate(d).getDate() : '');
  return html`<div class="mg">${nums.length > 0 && html`<h3>Numbers to hit</h3><${Rows} col="month_goals" items=${nums}/>`}
    ${daily.length > 0 && html`<div class="dayhead" aria-hidden="true"><h3>Every day</h3><div class="strip days">${M.eachDay(M.monthRange(m)).map(d => html`<span key=${d} class=${M.weekday(d) === 'Mon' ? 'mon' : ''}>${mark(d)}</span>`)}</div></div><${Rows} col="month_goals" items=${daily}/>`}
    ${ticks.length > 0 && html`<h3>To get done</h3><div class="two"><${Rows} col="month_goals" items=${ticks}/></div>`}</div>`;
}
function YearStrip({ sel, onPick }) {
  const box = useRef();
  useLayoutEffect(() => { const el = box.current, on = el?.querySelector('[aria-pressed=true]'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [sel]);
  return html`<div class="ystrip" ref=${box} role="group" aria-label="Choose a month">${M.monthKeys.map(m => { const sc = scoreOf(monthItems(m), 'month_goals');
    return html`<button type="button" key=${m} aria-pressed=${m === sel} class=${m === thisMonth() ? 'cur' : ''} onClick=${() => onPick(m)}><b>${M.monthName(m).slice(0, 3)}</b><i class="glass"><i style=${`--p:${sc.pct}`}></i></i><span>${sc.n ? `${sc.got}/${sc.n}` : 'Empty'}</span></button>`; })}</div>`;
}
function Months() {
  const m = ui.month || thisMonth(), at = M.monthKeys.indexOf(m), prev = M.monthKeys[at - 1], items = monthItems(m), before = prev ? monthItems(prev) : [];
  const pick = x => { ui.month = x; ui.openKey = null; draw(); };
  const open = before.filter(i => !stateFor('month_goals', i).done);
  const have = new Set(items.map(i => i.text.toLowerCase())), bring = list => { const add = list.filter(i => !have.has(i.text.toLowerCase())); commit(add.map(i => put('month_goals', { ...blank(i), m })), `${plural(add.length, 'goal')} copied to ${M.monthName(m)}`); };
  return html`<div class="sheet"><${YearStrip} sel=${m} onPick=${pick}/></div>
    <section class="sheet tall" aria-label=${M.monthName(m)}><${MonthHead} m=${m}/>
    <${Composer} id=${`month-${m}`} label=${`Add a goal for ${M.monthName(m)}`} placeholder="Add a goal, or paste a list" onAdd=${lines => addLines('month_goals', lines, { m })}/>
    <p class="tip">End a line with x12 for a countdown, use “daily” or “No …” for a day tracker, or “Lose 2kg” for a measured goal. Anything else is a tick.</p>
    ${before.length > 0 && (items.length === 0 || open.some(i => !have.has(i.text.toLowerCase()))) && html`<div class="carry">
      ${items.length === 0 && html`<${Btn} n="copy" onClick=${() => bring(before)}>Copy all ${before.length} from ${M.monthName(prev)}</${Btn}>`}
      ${open.length > 0 && M.monthRange(prev).to < today() && html`<${Btn} n="send" onClick=${() => bring(open)}>Bring over ${open.length} unfinished</${Btn}>`}</div>`}
    ${items.length === 0 && html`<p class="none">Nothing planned for ${M.monthName(m)} yet.</p>`}
    <${MonthGoals} m=${m} full=${true}/>
    </section><section class="sheet"><div class="head"><h2>${M.monthName(m)} notes</h2></div><${NoteBox} id=${`note-${m}`} on=${`month:${m}`} label=${`Note for ${M.monthName(m)}`} placeholder="What worked, what slipped, what changes next month"/>
      <ul class="notelist">${notesFor(`month:${m}`).map(n => html`<${Note} key=${n.id} n=${n}/>`)}</ul></section>`;
}

/* ---------- weeks ---------- */
const weekName = w => { const k = M.between(M.monday(today()), w) / 7; return k === 0 ? 'This week' : k === 1 ? 'Next week' : k === -1 ? 'Last week' : `Week of ${M.day(w)}`; };
function Week({ w, pull }) {
  const items = weekItems(w), nums = items.filter(i => i.kind && i.kind !== 'tick'), ticks = items.filter(i => !i.kind || i.kind === 'tick'), r = M.weekRange(w), sc = scoreOf(items, 'week_items');
  return html`<section class="sheet week" aria-label=${weekName(w)}><div class="head"><h2>${weekName(w)}</h2><p>${M.day(r.from)} to ${M.day(r.to)}${sc.n ? `, ${sc.got} of ${sc.n} done` : ''}</p></div>
    ${nums.length > 0 && html`<h3>Targets</h3><${Rows} col="week_items" items=${nums} week=${true}/>`}
    ${ticks.length > 0 && html`<h3>To do</h3><${Rows} col="week_items" items=${ticks} week=${true}/>`}
    ${!items.length && html`<p class="none">${r.to < today() ? 'Nothing was planned.' : 'Nothing planned yet.'}</p>`}
    <${Composer} id=${`week-${w}`} label=${`Add to ${weekName(w).toLowerCase()}`} placeholder="Gym x3, or any to-do" onAdd=${lines => addLines('week_items', lines, { w }, 'item')}/>
    ${pull && html`<${Pull} w=${w}/>`}</section>`;
}
/* what could go in this week: leftovers from the week before, and a fair share of the month's goals */
function Pull({ w }) {
  const r = M.weekRange(w), have = weekItems(w), now = today();
  if (r.to < now) return null;
  const m = (r.from < M.yearRange.from ? M.yearRange.from : r.from > M.yearRange.to ? M.yearRange.to : r.from).slice(0, 7), month = M.monthRange(m);
  const old = r.from > now || M.monday(now) === w ? weekItems(M.addDays(w, -7)).filter(i => (!i.kind || i.kind === 'tick') && !source('week_items', i).it.done && !have.some(h => h.text === i.text)) : [];
  const picks = monthItems(m).map(it => { const s = stateFor('month_goals', it); if (s.done) return null;
    if (s.kind === 'tick') return have.some(h => h.ref === `month_goals/${it.id}`) ? null : { it, d: { kind: 'tick', text: it.text, ref: `month_goals/${it.id}` } };
    if (have.some(h => h.tracker && h.tracker === it.tracker)) return null;
    const d = M.weekShare(it, s, r, month); return d && { it, d }; }).filter(Boolean);
  if (!old.length && !picks.length) return null;
  const make = p => put('week_items', { ...p.d, goal: p.it.goal || null, w, order: Date.now() + picks.indexOf(p) });
  return html`<div class="pull">${old.length > 0 && html`<${Btn} n="send" onClick=${() => commit(old.map(i => patch('week_items', i.id, { w, day: null })), `${plural(old.length, 'to-do')} moved here`)}>Bring over ${old.length} unfinished</${Btn}>`}
    ${picks.length > 0 && html`<h3>Pull in from ${M.monthName(m)}</h3><div class="picks">${picks.map(p => html`<button type="button" class="pick" key=${p.it.id} style=${skin(goalById(p.it.goal))} onClick=${() => commit([make(p)])}><${Icon} n="plus" s=${16}/>${p.d.text}${p.d.kind === 'count' ? ` x${p.d.target}` : p.d.kind === 'daily' && !/\bdaily\b|\bday\b|^no\s/i.test(p.d.text) ? ', every day' : ''}</button>`)}
      ${picks.length > 1 && html`<button type="button" class="pick all" onClick=${() => commit(picks.map(make), `${picks.length} added`)}>Add all ${picks.length}</button>`}</div>`}</div>`;
}
function Weeks() {
  const w = ui.week || M.monday(today()), go = n => { ui.week = M.addDays(w, n * 7); ui.openKey = null; draw(); }, home = w === M.monday(today());
  return html`<div class="title"><h1>Weekly plan</h1><p>Tick a session here and it counts in the month and the quarter too.</p>
      <div class="step"><${Btn} n="left" label="Earlier week" onClick=${() => go(-1)}/>${!home && html`<${Btn} onClick=${() => { ui.week = null; draw(); }}>This week</${Btn}>`}<${Btn} n="right" label="Later week" onClick=${() => go(1)}/></div></div>
    <div class="pair"><${Week} key=${w} w=${w} pull=${true}/><${Week} key=${`${w}n`} w=${M.addDays(w, 7)} pull=${true}/></div>`;
}

/* ---------- quarters ---------- */
function Quarters() {
  const majors = goalsOf('major'), cur = thisQuarter(), sel = ui.q || cur;
  return html`<div class="title"><h1>Quarterly targets</h1><p>Each quarter you finish fills another quarter of the vessel.</p></div>
    <div class="qpick seg" role="group" aria-label="Choose a quarter">${[1, 2, 3, 4].map(q => html`<button type="button" key=${q} aria-pressed=${q === sel} onClick=${() => { ui.q = q; draw(); }}>Q${q}</button>`)}</div>
    ${majors.map(g => html`<section class="sheet lane" key=${g.id} style=${skin(g)} aria-label=${g.title}><div class="lanevessel"><${Vessel} g=${g}/><p class="verdict">${verdict(g)}</p></div>
      <div class="cols">${[1, 2, 3, 4].map(q => { const items = targetsOf(g, q), st = M.quarterState(items, tracker, q);
        return html`<div key=${q} class=${`cell${q === sel ? ' sel' : ''}${q === cur ? ' cur' : ''}`}><div class="cellhead"><b>Q${q}</b><span>${items.length ? (st.done ? 'Filled' : `${st.got} of ${st.n} done`) : q === cur ? quarterWhen(q) : `${M.MONTHS[q * 3 - 3].slice(0, 3)} to ${M.MONTHS[q * 3 - 1].slice(0, 3)}`}</span></div>
          <div class="strip one"><i style=${`--p:${st.pct}`}></i></div>
          ${items.length > 0 && html`<${Rows} col="quarter_targets" items=${items} bare=${true}/>`}
          <${Composer} id=${`q-${g.id}-${q}`} label=${`Add a Q${q} target for ${shortName(g)}`} placeholder="Add a target" onAdd=${lines => addLines('quarter_targets', lines, { q, goal: g.id }, 'target')}/></div>`; })}</div></section>`)}
    ${majors.length ? html`<div class="step addline"><${Btn} n="plus" onClick=${openMajor}>Add a major goal</${Btn}></div>` : html`<section class="sheet first"><p>Quarterly targets belong to your major goals. Add one to start.</p><div class="step"><${Btn} n="plus" onClick=${openMajor}>Add a major goal</${Btn}></div></section>`}`;
}

/* ---------- current actions ---------- */
function ActionList({ g }) {
  const all = actionsOf(g), open = all.filter(a => !a.done), done = all.filter(a => a.done), tw = M.monday(today()), shown = ui.showDone[g.id];
  const line = a => html`<li key=${a.id} class=${`act${a.done ? ' done' : ''}`} style=${skin(g)}><${Check} on=${a.done} label=${`${a.done ? 'Untick' : 'Tick off'} ${a.text}`} onClick=${() => toggleTick('actions', a)}/>
    <${Line} id=${`a-${a.id}`} label="Action" text=${a.text} onSave=${t => commit([t ? patch('actions', a.id, { text: t }) : drop('actions', a.id)], t ? null : 'Action deleted')}/>
    ${!a.done && html`<button type="button" class="dots" title="Add to this week" aria-label=${`Add to this week: ${a.text}`} onClick=${() => sendToWeek('actions', a, tw)}><${Icon} n="send"/></button>`}
    <button type="button" class="dots" title="Delete" aria-label=${`Delete ${a.text}`} onClick=${() => commit([drop('actions', a.id)], 'Action deleted')}><${Icon} n="close" s=${18}/></button></li>`;
  return html`${open.length > 0 && html`<ul class="acts-list">${open.map(line)}</ul>`}
    <${Composer} id=${`act-${g.id}`} label=${`Add an action for ${shortName(g)}`} placeholder=${open.length ? 'Add another action' : 'What are you doing on this now?'} onAdd=${lines => { const last = Math.max(0, ...all.map(a => a.order || 0)); commit(lines.map((l, i) => put('actions', { goal: g.id, text: l.kind === 'count' && l.target ? `${l.text} x${l.target}` : l.text, order: last + (i + 1) * 10 }))); }}/>
    ${done.length > 0 && html`<button type="button" class="more" aria-expanded=${!!shown} onClick=${() => { ui.showDone[g.id] = !shown; draw(); }}>${shown ? 'Hide' : 'Show'} ${plural(done.length, 'finished action')}</button>${shown && html`<ul class="acts-list">${done.map(line)}</ul>`}`}`;
}
/* the month's goals that serve this goal, so nothing in motion is missed */
function InMotion({ g }) {
  const m = thisMonth(), items = monthItems(m).filter(i => i.goal === g.id);
  if (!items.length) return null;
  return html`<div class="motion"><h4>In ${M.monthName(m)}</h4><ul>${items.map(it => { const s = stateFor('month_goals', it);
    return html`<li key=${it.id} class=${s.done ? 'done' : ''}><span>${it.text}</span><b>${s.done ? 'Done' : s.kind === 'tick' ? 'To do' : s.kind === 'daily' ? `${s.value} of ${s.target} days` : s.kind === 'level' ? (s.need ? `${s.need} to weigh in` : `${M.amount(s.left, it.unit)} to go`) : s.target === null ? `${s.value} logged` : `${M.amount(s.left, it.unit)} to go`}</b></li>`; })}</ul></div>`;
}
const ActionCard = ({ g, big }) => html`<section class=${`sheet card${big ? ' big' : ''}`} style=${skin(g)} aria-label=${g.title}><a class="cardhead" href=${`#goal-${g.id}`}><b>${g.title}</b><${Icon} n="right" s=${18}/></a><${ActionList} g=${g}/><${InMotion} g=${g}/></section>`;
function Actions() {
  return html`<div class="title"><h1>Current actions</h1><p>What you're doing right now for every goal.</p></div>
    ${!allGoals().length && html`<section class="sheet first"><p>Actions belong to your goals. Add one to start.</p><div class="step"><${Btn} n="plus" onClick=${openMajor}>Add a major goal</${Btn}></div></section>`}
    <div class="cards three">${goalsOf('major').map(g => html`<${ActionCard} key=${g.id} g=${g} big=${true}/>`)}</div>
    ${[['accessory', 'Accessory goals'], ['other', 'Other goals']].map(([t, title]) => goalsOf(t).length > 0 && html`<div key=${t}><h2 class="gap">${title}</h2><div class="cards">${goalsOf(t).map(g => html`<${ActionCard} key=${g.id} g=${g}/>`)}</div></div>`)}`;
}

/* ---------- notes ---------- */
function Notes() {
  const on = ui.notesOf, list = notesFor(null).filter(n => !on || n.on === on), used = new Set(S.list('notes').map(n => n.on));
  const pick = v => { ui.notesOf = v; if (!v || v.startsWith('goal:')) ui.noteFor = v.slice(5); draw(); };
  return html`<div class="narrow"><div class="title"><h1>Notes</h1></div><section class="sheet">
    <label class="notegoal">Which goal is it about?<${GoalSelect} id="note-goal" value=${ui.noteFor} none="No goal in particular" onChange=${g => { ui.noteFor = g || ''; draw(); }}/></label>
    <${NoteBox} id="note-all" on=${ui.noteFor ? `goal:${ui.noteFor}` : ''} label="New note" placeholder="Write a note"/></section>
    ${used.size > 1 && html`<div class="filters" role="group" aria-label="Show notes for"><button type="button" aria-pressed=${!on} onClick=${() => pick('')}>All notes</button>
      ${allGoals().filter(g => used.has(`goal:${g.id}`)).map(g => html`<button type="button" key=${g.id} aria-pressed=${on === `goal:${g.id}`} onClick=${() => pick(`goal:${g.id}`)}><${Tag} g=${g}/></button>`)}
      ${M.monthKeys.filter(m => used.has(`month:${m}`)).map(m => html`<button type="button" key=${m} aria-pressed=${on === `month:${m}`} onClick=${() => pick(`month:${m}`)}>${M.monthName(m)}</button>`)}</div>`}
    <section class="sheet">${list.length ? html`<ul class="notelist">${list.map(n => html`<${Note} key=${n.id} n=${n} showGoal=${true}/>`)}</ul>` : html`<p class="none">No notes yet. Write what you learned or decided and it stays here, and on that goal's page.</p>`}</section></div>`;
}

/* ---------- one goal ---------- */
function LineChart({ it, s }) {
  const [box, w] = useWidth(), pts = s.entries || [];
  if (pts.length < 2) return null;
  const vals = pts.map(p => p.v).concat(s.target ?? []), lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo || 1) * 0.15, H = 170, from = pts[0].d, days = Math.max(1, M.between(from, pts[pts.length - 1].d));
  const X = d => 6 + (w - 74) * (M.between(from, d) / days), Y = v => 14 + (H - 40) * (1 - (v - lo + pad) / (hi - lo + 2 * pad)), last = pts[pts.length - 1];
  return html`<div class="linechart" ref=${box}>${w > 0 && html`<svg width=${w} height=${H} role="img" aria-label=${`${pts.length} readings, latest ${M.amount(last.v, it.unit)}`}>
    ${s.target !== null && html`<line x1="0" x2=${w} y1=${Y(s.target)} y2=${Y(s.target)} class="ref"/><text x="0" y=${Y(s.target) - 6}>Target ${M.amount(s.target, it.unit)}</text>`}
    <path class="ln" d=${pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.d)} ${Y(p.v)}`).join('')}/>
    ${pts.slice(pts.length > 24 ? -1 : 0).map(p => html`<circle key=${p.id} class="pt" cx=${X(p.d)} cy=${Y(p.v)} r="4"><title>${M.day(p.d, true)}: ${M.amount(p.v, it.unit)}</title></circle>`)}
    <text class="end" x=${X(last.d) + 9} y=${Y(last.v) + 5}>${M.amount(last.v, it.unit)}</text><text x="0" y=${H - 4}>${M.day(from)}</text><text x=${X(last.d)} y=${H - 4} text-anchor="end">${days > 6 ? M.day(last.d) : ''}</text></svg>`}</div>`;
}
/* a goal's headline number, such as monthly income */
function Numbers({ g }) {
  const own = g.num ? [{ ...g.num, kind: 'level', id: `${g.id}-num`, text: g.num.label }] : ['level', 'count'].includes(g.kind) ? [{ ...g, text: g.title }] : [];
  const seen = new Set(own.map(x => x.tracker)), extra = S.list('month_goals').filter(x => x.goal === g.id && x.kind === 'level' && x.tracker && !seen.has(x.tracker) && seen.add(x.tracker) && M.entries(tracker(x.tracker)).length > 1);
  if (!own.length && !extra.length) return null;
  return html`<section class="sheet"><h2>${own.length ? own[0].label || 'Progress' : 'Progress'}</h2>${own.map(it => { const s = stateFor('goals', it), key = `goals/${it.id}`, logging = ui.logKey === key, typed = s.kind === 'level' || it.unit;
      return html`<div key=${it.id} class="bignum" style=${skin(g)}><div><b>${s.kind === 'level' ? (s.last === null ? 'No reading yet' : M.amount(s.last, it.unit)) : s.value}</b> <span>${s.target === null || s.target === undefined ? '' : `target ${M.amount(s.target, it.unit)}${it.per || ''}`}</span></div><div class="strip one"><i style=${`--p:${s.pct || 0}`}></i></div>
        ${logging ? html`<${LogForm} col="goals" it=${it} s=${s} onDone=${() => { ui.logKey = null; draw(); }}/>` : html`<${Btn} n="plus" onClick=${() => { if (typed) { ui.logKey = key; draw(); } else logOne('goals', it); }}>${it.ask ? `Log ${it.ask.toLowerCase()}` : typed ? 'Log a reading' : 'Add one'}</${Btn}>`}<${LineChart} it=${it} s=${s}/></div>`; })}
    ${extra.map(x => { const it = { ...x, start: null, change: null, base: null, target: null }, s = M.stateOf(it, tracker(x.tracker), M.yearRange); return html`<div key=${x.id} class="bignum" style=${skin(g)}><div><b>${M.amount(s.last, x.unit)}</b> <span>latest reading</span></div><${LineChart} it=${it} s=${s}/></div>`; })}</section>`;
}
function Steps({ g }) {
  const s = M.stateOf(g, null, M.yearRange);
  const step = (id, d) => commit([patch('goals', g.id, { steps: { [id]: d } })]);
  return html`<section class="sheet"><h2>Steps</h2><ul class="acts-list">${s.steps.map(x => html`<li key=${x.id} class=${`act${x.done ? ' done' : ''}`}><${Check} on=${x.done} label=${`${x.done ? 'Untick' : 'Tick off'} ${x.text}`} onClick=${() => step(x.id, { done: !x.done, doneOn: x.done ? null : today() })}/>
      <${Line} id=${`s-${x.id}`} label="Step" text=${x.text} onSave=${t => step(x.id, { text: t || null })}/><button type="button" class="dots" aria-label=${`Delete ${x.text}`} onClick=${() => commit([patch('goals', g.id, { steps: { [x.id]: null } })], 'Step deleted')}><${Icon} n="close" s=${18}/></button></li>`)}</ul>
    <${Composer} id=${`step-${g.id}`} placeholder="Add a step" onAdd=${lines => commit([patch('goals', g.id, { steps: Object.fromEntries(lines.map((l, i) => [newId(), { text: l.text, order: Date.now() + i }])) })])}/></section>`;
}
function GoalForm({ g }) {
  const set = d => commit([patch('goals', g.id, d)]), id = `g-${g.id}`, kinds = [['tick', 'Tick once'], ['steps', 'Steps'], ['count', 'Countdown'], ['daily', 'Every day'], ['level', 'Measure']], it = { ...g, text: g.title };
  const peers = goalsOf(g.tier || 'other'), at = peers.findIndex(x => x.id === g.id), swap = to => { const list = [...peers]; list.splice(at + to, 0, list.splice(at, 1)[0]); commit(list.map((x, i) => patch('goals', x.id, { order: peers.map(p => p.order || 0).sort((a, b) => a - b)[i] + i / 1000 }))); };
  const num = g.num || null, setNum = d => { const n = { ...(goalById(g.id)?.num || { label: '', target: null, unit: null, start: 0, dir: 'up', tracker: `l-num-${g.id}` }), ...d }; commit([patch('goals', g.id, { num: n })]); };
  return html`<div class="edit plain"><label class="wide">Goal<input id=${`${id}-t`} defaultValue=${g.title} onChange=${e => e.target.value.trim() && set({ title: e.target.value.trim() })}/></label>
    <label class="wide">In your words<textarea id=${`${id}-w`} rows="2" defaultValue=${g.why || ''} onChange=${e => set({ why: e.target.value.trim() || null })}></textarea></label>
    <label>Short name<input id=${`${id}-s`} defaultValue=${g.short || ''} placeholder=${g.title} onChange=${e => set({ short: e.target.value.trim() || null })}/></label>
    <label>Group<select id=${`${id}-g`} value=${g.tier || 'other'} onChange=${e => { const t = e.target.value, used = goalsOf('major').map(x => x.dye); set({ tier: t, kind: t === 'major' ? 'quarters' : g.kind === 'quarters' ? 'tick' : g.kind, dye: t === 'major' ? DYES.find(d => !used.includes(d)) || null : null }); }}><option value="major">Major</option><option value="accessory">Accessory</option><option value="other">Other</option></select></label>
    ${g.tier !== 'major' && html`<div class="wide"><span class="lab">How to track it</span><div class="seg" role="group" aria-label="How to track it">${kinds.map(([k, n]) => html`<button type="button" key=${k} aria-pressed=${g.kind === k} onClick=${() => g.kind !== k && set({ kind: k, tracker: g.logs?.[k] || M.trackerKey(k, g.title), logs: g.tracker ? { [g.kind]: g.tracker } : {}, done: false, doneOn: null })}>${n}</button>`)}</div></div>
      <${KindFields} key=${g.kind} col="goals" it=${it} set=${set}/>${['count', 'daily', 'level'].includes(g.kind) && html`<${LogList} key=${`log-${g.kind}`} col="goals" it=${it} s=${stateFor('goals', it)}/>`}`}
    ${g.tier === 'major' && html`<label>A number to track, if it has one<input id=${`${id}-nl`} defaultValue=${num?.label || ''} placeholder="Such as monthly income" onChange=${e => (e.target.value.trim() ? setNum({ label: e.target.value.trim(), ask: e.target.value.trim() }) : num && set({ num: null }))}/></label>
      ${num && html`<label>Its target<input id=${`${id}-nt`} type="number" step="any" inputmode="decimal" defaultValue=${num.target ?? ''} onChange=${e => setNum({ target: M.num(e.target.value), dir: M.num(e.target.value) !== null && M.num(e.target.value) < (M.num(num.start) ?? 0) ? 'down' : 'up' })}/></label><label>Starting from<input id=${`${id}-ns`} type="number" step="any" inputmode="decimal" defaultValue=${num.start ?? ''} onChange=${e => setNum({ start: M.num(e.target.value), dir: M.num(num.target) !== null && M.num(num.target) < (M.num(e.target.value) ?? 0) ? 'down' : 'up' })}/></label><label>Unit<input id=${`${id}-nu`} defaultValue=${num.unit || ''} placeholder="Such as £ or kg" onChange=${e => setNum({ unit: e.target.value.trim() || null })}/></label>
        <${LogList} key="numlog" col="goals" it=${{ ...num, kind: 'level', id: `${g.id}-num`, text: num.label }} s=${stateFor('goals', { ...num, kind: 'level' })}/>`}`}
    <label class="wide">Words that link here<input id=${`${id}-k`} defaultValue=${g.words || ''} placeholder=${M.ownWords(g).filter((w, i, a) => !a.includes(w.slice(0, -1))).join(', ') || 'gym, protein, weight'} onChange=${e => set({ words: e.target.value.trim() || null })}/><small>New monthly, weekly and pasted goals that use one of these words are linked to this goal for you.</small></label>
    <div class="wide acts"><${Btn} n="bin" onClick=${() => { commit([drop('goals', g.id)], `Deleted "${g.title}"`); location.hash = 'home'; }}>Delete goal</${Btn}>${at > 0 && html`<${Btn} n="up" label="Move earlier" onClick=${() => swap(-1)}/>`}${at < peers.length - 1 && html`<${Btn} n="down" label="Move later" onClick=${() => swap(1)}/>`}<span class="grow"></span><${Btn} kind="solid" onClick=${() => { ui.sheet = null; draw(); }}>Close</${Btn}></div></div>`;
}
function GoalPage({ g }) {
  const major = g.tier === 'major', q = thisQuarter(), m = thisMonth(), months = monthItems(m).filter(i => i.goal === g.id), editing = ui.sheet === `edit-${g.id}`;
  return html`<section class="goalhead"><${Vessel} g=${g} still=${true}/><div><a class="back" href="#home"><${Icon} n="left" s=${18}/>Home</a><h1>${g.why || g.title}</h1>
        ${major && html`<p class="verdict">${verdict(g)}</p>`}<div class="step"><${Btn} n="tick" onClick=${() => toggleTick('goals', g)}>${g.done ? 'Not achieved after all' : 'Mark as achieved'}</${Btn}><${Btn} onClick=${() => { ui.sheet = editing ? null : `edit-${g.id}`; draw(); }}>${editing ? 'Close editing' : 'Edit goal'}</${Btn}></div></div></section>
    ${editing && html`<div class="sheet"><${GoalForm} key=${g.id} g=${g}/></div>`}
    <div class="duo"><div>
        ${major && html`<section class="sheet"><div class="head"><h2>Q${q} targets</h2><p>${quarterWhen(q)}</p><a class="btn" href="#quarters">All quarters</a></div>${targetsOf(g, q).length > 0 && html`<${Rows} col="quarter_targets" items=${targetsOf(g, q)} bare=${true}/>`}<${Composer} id=${`gq-${g.id}-${q}`} placeholder=${`Add a Q${q} target`} onAdd=${lines => addLines('quarter_targets', lines, { q, goal: g.id }, 'target')}/></section>`}
        ${g.kind === 'steps' && html`<${Steps} g=${g}/>`}
        <${Numbers} g=${g}/>
        <section class="sheet"><div class="head"><h2>${M.monthName(m)}</h2><a class="btn" href="#months">Open month</a></div>${months.length > 0 && html`<${Rows} col="month_goals" items=${months} bare=${true}/>`}<${Composer} id=${`gm-${g.id}`} placeholder=${`Add a ${M.monthName(m)} goal`} onAdd=${lines => addLines('month_goals', lines, { m, goal: g.id })}/></section></div>
      <div><section class="sheet" style=${skin(g)}><h2>Current actions</h2><${ActionList} g=${g}/></section>
        <section class="sheet"><h2>Notes</h2><${NoteBox} id=${`note-${g.id}`} on=${`goal:${g.id}`} label=${`Note about ${g.title}`} placeholder="Write a note"/><ul class="notelist">${notesFor(`goal:${g.id}`).map(n => html`<${Note} key=${n.id} n=${n}/>`)}</ul></section></div></div>`;
}

/* ---------- the year so far: three layers on one calendar ---------- */
function useWidth() {
  const ref = useRef(), [w, set] = useState(0);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => set(el.clientWidth)); ro.observe(el); set(el.clientWidth); return () => ro.disconnect(); }, []);
  return [ref, w];
}
const memo = {};
function climb(majors) {
  const end = inYear(), key = `${S.version}|${end}`;
  if (memo.key === key) return memo.value;
  const n = M.between(M.yearRange.from, end), step = Math.max(1, Math.ceil(n / 130)), dates = [];
  for (let i = 0; i < n; i += step) dates.push(M.addDays(M.yearRange.from, i));
  dates.push(end);
  const lines = majors.map(g => dates.map(d => ({ d, p: goalPct(g, d) })));
  const active = {}, add = d => { if (d && d >= M.yearRange.from && d <= M.yearRange.to) active[d] = (active[d] || 0) + 1; };
  S.list('trackers').forEach(t => M.entries(t).forEach(e => add(e.d)));
  ['month_goals', 'quarter_targets', 'week_items', 'actions', 'goals'].forEach(c => S.list(c).forEach(x => x.done && add(x.doneOn)));
  memo.key = key;
  return (memo.value = { dates, lines, active });
}
function headline(majors) {
  if (!S.list('quarter_targets').length) return 'Every vessel starts empty. Set your quarterly targets and these lines start to climb.';
  if (today() < M.yearRange.from) return 'Your targets are set. The climb starts on 1 January.';
  const all = majors.map(g => ({ n: shortName(g), gap: M.pace(goalPct(g), today()).gap })), up = all.filter(x => x.gap > 3).map(x => x.n), low = all.filter(x => x.gap < -3).map(x => x.n);
  if (!up.length && !low.length) return `${listOf(all.map(x => x.n))} ${all.length > 1 ? 'are' : 'is'} on pace.`;
  return [up.length && `${listOf(up)} ${up.length > 1 ? 'are' : 'is'} ahead of pace.`, low.length && `${listOf(low)} ${low.length > 1 ? 'are' : 'is'} behind pace.`].filter(Boolean).join(' ');
}
function Year() {
  const majors = goalsOf('major'), [box, w] = useWidth(), [hot, setHot] = useState(null);
  if (!majors.length) return null;
  const { dates, lines, active } = climb(majors), small = w < 620, L = small ? 42 : 152, R = small ? 4 : 0, H = small ? 220 : 300, T = 28, B = 26, Y = M.yearRange, pw = Math.max(1, w - L - R);
  const X = d => L + pw * (M.between(Y.from, d) / 365), P = p => T + (H - T - B) * (1 - p), started = today() >= Y.from, end = dates[dates.length - 1], moving = lines.some(l => l[l.length - 1].p > 0);
  const months = M.monthKeys.map(m => ({ m, r: M.monthRange(m) })), cols = `grid-template-columns:${months.map(x => `${M.span(x.r)}fr`).join(' ')}`;
  /* end labels, kept clear of each other */
  const ends = majors.map((g, i) => ({ g, p: lines[i][lines[i].length - 1].p })).sort((a, b) => b.p - a.p);
  ends.forEach((e, i) => { e.y = P(e.p); if (i) e.y = Math.max(e.y, ends[i - 1].y + 20); });
  const over = ends.length ? Math.max(0, ends[ends.length - 1].y - (H - B)) : 0; ends.forEach(e => { e.y -= over; });
  const flip = X(end) > w - 170;
  const move = e => { const r = box.current.getBoundingClientRect(), k = Math.round((e.clientX - r.left - L) / pw * 365); setHot(started && k >= 0 ? Math.min(k, M.between(Y.from, end)) : null); };
  const hd = hot === null ? null : M.addDays(Y.from, hot), rows = [...majors.map(g => ({ g, id: g.id })), { g: null, id: '' }];
  const count = Object.keys(active).length;
  return html`<section class="sheet year" aria-label="Progress through the year"><div class="head"><h2>Progress through the year</h2><p>${headline(majors)}</p></div>
    <div class="plot" ref=${box} onPointerMove=${move} onPointerDown=${move} onPointerLeave=${() => setHot(null)}>${w > 0 && html`<svg width=${w} height=${H} role="img" aria-label=${`${headline(majors)} ${majors.map(g => `${shortName(g)} ${Math.round(goalPct(g) * 100)}%`).join(', ')}.`}>
      ${[0, 0.5, 1].map(p => html`<line key=${p} class="grid" x1=${L} x2=${w - R} y1=${P(p)} y2=${P(p)}/><text key=${`t${p}`} class="tick" x=${L - 10} y=${P(p) + 5} text-anchor="end">${p === 1 && !small ? 'Your ceiling, 100%' : p === 0 && !small ? 'Foundations, 0%' : `${p * 100}%`}</text>`)}
      <line class="pace" x1=${X(Y.from)} y1=${P(0)} x2=${w - R} y2=${P(1)}/><text class="tick" x=${X(`${M.YEAR}-09-20`)} y=${P(0.72) + 26}>Steady pace</text>
      ${started && html`<line class="nowl" x1=${X(end)} x2=${X(end)} y1=${T - 16} y2=${H - B}/><text class="tick strong" x=${X(end) + (flip ? -7 : 7)} y=${T - 9} text-anchor=${flip ? 'end' : 'start'}>Today</text>`}
      ${moving && lines.map((l, i) => { const d = l.map((p, k) => `${k ? 'L' : 'M'}${X(p.d).toFixed(1)} ${P(p.p).toFixed(1)}`).join(''); return html`<g key=${majors[i].id} style=${skin(majors[i])}><path class="under" d=${`${d}V${P(0)}H${X(Y.from)}Z`}/><path class="tube" d=${d}/><path class="ln" d=${d}/></g>`; })}
      ${started && moving && ends.map(e => html`<g key=${e.g.id} style=${skin(e.g)}><circle class="pt" cx=${X(end)} cy=${P(e.p)} r="6"/><text class="tick strong" x=${X(end) + (flip ? -11 : 11)} y=${e.y + 5} text-anchor=${flip ? 'end' : 'start'}>${shortName(e.g)} ${Math.round(e.p * 100)}%</text></g>`)}
      ${hd && html`<line class="hair" x1=${X(hd)} x2=${X(hd)} y1=${T} y2=${H - B}/>`}
      ${months.map(({ m, r }) => html`<text key=${m} class="tick" x=${(X(r.from) + X(r.to)) / 2} y=${H - 6} text-anchor="middle">${small ? M.monthName(m)[0] : M.monthName(m).slice(0, 3)}</text>`)}</svg>`}
      ${hd && moving && html`<div class="tipbox" style=${X(hd) > w / 2 ? `right:${w - X(hd) + 12}px` : `left:${X(hd) + 12}px`}><b>${M.day(hd, true)}</b>${majors.map(g => html`<span key=${g.id} style=${skin(g)}><i class="bead"></i><b>${Math.round(goalPct(g, hd) * 100)}%</b> ${shortName(g)}</span>`)}</div>`}</div>
    <div class="follow" style=${`--l:${L}px;--r:${R}px`}><h3>Monthly goals done</h3>${rows.map(({ g, id }) => html`<div class="yrow" key=${id || 'rest'} style=${skin(g)}><span class="ylab">${g ? html`<${Tag} g=${g}/>` : 'Everything else'}</span><div class="ycells" style=${cols}>${months.map(({ m }) => { const items = monthItems(m).filter(i => (g ? i.goal === g.id : !majors.some(x => x.id === i.goal))), sc = scoreOf(items, 'month_goals');
        return html`<a key=${m} href="#months" class=${sc.n ? '' : 'nil'} title=${`${M.monthName(m)}: ${sc.n ? `${sc.got} of ${sc.n} done` : 'nothing planned'}`} aria-label=${`${M.monthName(m)}, ${g ? shortName(g) : 'everything else'}: ${sc.n ? `${sc.got} of ${sc.n} done` : 'nothing planned'}`} onClick=${() => { ui.month = m; }}><i style=${`--p:${sc.pct}`}></i></a>`; })}</div></div>`)}
      <div class="yrow act-row"><span class="ylab">${plural(count, 'active day')}</span><svg class="code" viewBox="0 0 365 24" preserveAspectRatio="none" role="img" aria-label=${`${plural(count, 'day')} with something logged`}>${Object.entries(active).map(([d, n]) => { const h = Math.min(24, 9 + n * 3); return html`<rect key=${d} x=${M.between(Y.from, d) + 0.08} y=${24 - h} width="0.84" height=${h}/>`; })}</svg></div></div></section>`;
}

/* ---------- frame ---------- */
const NAV = [['home', 'Home'], ['quarters', 'Quarters'], ['months', 'Months'], ['weeks', 'Weeks'], ['actions', 'Actions'], ['notes', 'Notes']];
const STATUS = { loading: 'Loading', slow: 'Still loading', saved: 'Saved', saving: 'Saving', retrying: 'Not saved yet, trying again', lost: 'Not saving', none: 'Not connected' };
const SYNCED = { off: 'Saved', syncing: 'Syncing', synced: 'Synced', offline: 'Offline, syncs later', stopped: 'Not syncing' };
/* bring in a backup file: every goal, log and note in it is saved here under the same id */
const PARTS = ['app', 'goals', 'quarter_targets', 'month_goals', 'week_items', 'actions', 'trackers', 'notes'];
function pickBackup() {
  ui.menu = false; draw();
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => {
    try {
      const all = JSON.parse(await f.files[0].text()), list = PARTS.flatMap(c => Object.entries(all[c] || {}).filter(([id, d]) => /^[\w.~:@+-]+$/.test(id) && d && typeof d === 'object').map(([id, d]) => put(c, d, id)));
      if (!all.goals || !list.length) return say("That file isn't a goals backup");
      commit(list, `Backup imported, ${plural(Object.keys(all.goals).length, 'goal')} loaded`);
    } catch { say("That file couldn't be read"); }
  };
  f.click();
}
async function backup() {
  ui.menu = false; draw();
  try {
    const files = await Cloud.use('downloads');
    if (!files) return say('Downloads are not available here');
    await files.save({ filename: `${M.YEAR}-goals-backup-${today()}.json`, data: JSON.stringify(S.everything(), null, 2) });
    say('Backup saved');
  } catch { say('Backup not saved'); }
}
const REPO_URL = `https://github.com/new?name=${Sync.repo}&visibility=private&description=My+goals+data`;
const KEY_URL = 'https://github.com/settings/personal-access-tokens/new?name=2027+goals&description=Syncs+my+goals+dashboard&expires_in=366&contents=write';
const openSync = () => { ui.menu = false; ui.sheet = 'sync'; draw(); };
function SyncSheet() {
  const box = useRef(), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false), shut = () => { ui.sheet = null; draw(); }, on = Sync.state !== 'off', stopped = Sync.state === 'stopped';
  const join = async e => { e.preventDefault(); const key = box.current.querySelector('#sync-key').value; if (!key.trim() || busy) return; setBusy(true); setWrong(''); const no = await Sync.connect(key); setBusy(false); if (no) setWrong(no); else { shut(); say(`Synced, ${plural(S.list('goals').length, 'goal')} on this device`); } };
  return html`<div class="veil" onClick=${e => e.target === e.currentTarget && shut()} onKeyDown=${e => e.key === 'Escape' && shut()}><div class="sheet dialog syncer" role="dialog" aria-modal="true" aria-label="Sync my devices" ref=${box}><h2>Sync my devices</h2>
    ${on && !stopped ? html`<p>${Sync.state === 'offline' ? "This device can't reach GitHub right now. Keep logging: it all syncs when you're back online." : 'This device is synced. Changes reach your other devices within about 10 seconds while they have this open.'}</p><div class="step"><${Btn} kind="solid" onClick=${shut}>Done</${Btn}><${Btn} onClick=${() => { Sync.leave(); shut(); say('This device no longer syncs. Your goals are still on it.'); }}>Stop syncing this device</${Btn}></div>`
    : html`${stopped ? html`<p>GitHub is refusing this device's key. It may have expired. Make a new one and paste it here.</p>` : html`<p>Your goals are kept in a private repository on your GitHub. Only you can open it.</p>`}
      <ol>${!stopped && html`<li><a href=${REPO_URL} target="_blank" rel="noopener">Create the private repository</a>. The form is filled in, so just press Create. Do this once, not on each device.</li>`}
        <li><a href=${KEY_URL} target="_blank" rel="noopener">Make a key</a>. Choose “Only select repositories”, pick ${Sync.repo}, then press Generate token and copy it.</li><li>Paste the key here.</li></ol>
      <form onSubmit=${join}><input class="who" type="text" name="username" autocomplete="username" value="2027 goals" tabindex="-1" aria-hidden="true" readonly/><label>Key<input id="sync-key" type="password" name="password" autocomplete="current-password" placeholder="github_pat_…"/></label>${wrong && html`<p class="wrong" role="alert">${wrong}</p>`}<div class="step"><button type="submit" class="btn solid">${busy ? 'Connecting' : 'Connect this device'}</button><${Btn} onClick=${shut}>Not now</${Btn}></div></form>`}</div></div>`;
}
function Sheet() {
  const box = useRef(), shut = () => { ui.sheet = null; draw(); };
  useEffect(() => { box.current?.querySelector('input,button')?.focus(); }, []);
  const set = setting(), save = d => commit([patch('app', 'settings', d)]);
  return html`<div class="veil" onClick=${e => e.target === e.currentTarget && shut()} onKeyDown=${e => e.key === 'Escape' && shut()}><div class="sheet dialog" role="dialog" aria-modal="true" aria-label=${ui.sheet === 'words' ? 'Your headline' : 'How it works'} ref=${box}>
    ${ui.sheet === 'words' ? html`<h2>Your headline</h2><label>Headline<input id="set-motto" defaultValue=${set.motto || ''} onChange=${e => save({ motto: e.target.value.trim() || null })}/></label><label>What this year is about<textarea id="set-vision" rows="4" defaultValue=${set.vision || ''} onChange=${e => save({ vision: e.target.value.trim() || null })}></textarea></label>`
    : html`<h2>How it works</h2><dl><dt>Log once</dt><dd>A gym session ticked in a week also comes off the month's countdown and any quarterly target with the same name.</dd>
      <dt>Type it how you write it</dt><dd>“Gym sessions x12” counts down. “Protein daily” and “No added sugars” track days. “Lose 2kg” is measured from your weigh-ins. Everything else is a tick. Paste a list and every line becomes a goal.</dd>
      <dt>Vessels</dt><dd>The liquid is your quarterly targets done. The paler liquid above it is your monthly goals done. “Today” marks how full a vessel should be to finish the year on time.</dd>
      <dt>The room</dt><dd>The light behind everything comes through the vessels, so the page gets more colourful as you fill them.</dd>
      <dt>Fix a mistake</dt><dd>Press the dots on any line to edit it, change days already logged, move it or delete it. Deletions can be undone from the message that appears.</dd></dl>`}
    <${Btn} kind="solid" onClick=${shut}>${ui.sheet === 'words' ? 'Done' : 'Got it'}</${Btn}></div></div>`;
}
/* the glass lens behind the current section slides to the next one */
function Bar() {
  const st = S.status(), at = ui.route.startsWith('goal-') ? '' : ui.route, nav = useRef(), top = useRef(), [lens, setLens] = useState(null);
  useEffect(() => { const off = ['.logo', '.tabs', '.tools'].map(x => Glass.bend(top.current.querySelector(x))); return () => off.forEach(f => f()); }, []);
  useLayoutEffect(() => {
    const el = nav.current, fit = () => { const on = el.querySelector('[aria-current]'); setLens(on ? { x: on.offsetLeft, w: on.offsetWidth } : null); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); document.fonts?.ready.then(fit); return () => ro.disconnect();
  }, [at]);
  return html`<header class="bar" ref=${top}><a class="logo" href="#home" aria-label="Home">${M.YEAR}</a>
    <nav ref=${nav} class="tabs" aria-label="Sections">${lens && html`<i class="lens" style=${`width:${lens.w}px;transform:translateX(${lens.x}px)`}></i>`}${NAV.map(([id, name]) => html`<a key=${id} href=${`#${id}`} aria-current=${at === id ? 'page' : null}><${Icon} n=${id} s=${22}/><span>${name}</span></a>`)}</nav>
    <div class="tools"><span class=${`saved ${st === 'saved' && Sync.state === 'offline' ? 'slow' : st}`} role="status">${S.lost ? 'One change could not be saved' : st === 'saved' ? SYNCED[Sync.state] : STATUS[st]}</span>
      <button type="button" class="round" aria-label="Menu" aria-expanded=${ui.menu} onClick=${() => { ui.menu = !ui.menu; draw(); }}><${Icon} n="dots"/></button></div>
    ${ui.menu && html`<div class="sheet menu"><button type="button" onClick=${openSync}>${Sync.state === 'off' ? 'Sync my devices' : 'Sync'}</button><button type="button" onClick=${() => { ui.menu = false; ui.sheet = 'how'; draw(); }}>How it works</button><button type="button" onClick=${() => { ui.menu = false; ui.sheet = 'words'; draw(); }}>Edit headline</button><button type="button" onClick=${backup}>Download a backup</button><button type="button" onClick=${pickBackup}>Import a backup</button></div>`}</header>`;
}
/* the light in the room comes through the vessels: the fuller they are, the more colour there is */
function lightRoom() {
  const majors = goalsOf('major');
  [0, 1, 2].forEach(i => document.documentElement.style.setProperty(`--e${i + 1}`, (majors[i] ? 0.3 + 0.7 * Math.min(1, fillOf(majors[i]).level * 1.25) : 0.3).toFixed(3)));
}
function App() {
  const st = S.status(), r = ui.route, g = r.startsWith('goal-') ? goalById(r.slice(5)) : null;
  const views = { quarters: Quarters, months: Months, weeks: Weeks, actions: Actions, notes: Notes };
  const View = views[r];
  return html`<${Bar}/>
    ${st === 'none' && html`<p class="notice">Your goals can't load. Reload the page.</p>`}
    ${st === 'slow' && html`<p class="notice">Your saved goals are taking a while to arrive. Check your connection and leave this page open.</p>`}
    ${st === 'lost' && html`<p class="notice">This page has lost its connection to your saved goals. Reload it before you change anything else.</p>`}
    ${Sync.state === 'stopped' && html`<p class="notice">This device has stopped syncing. Your changes are still saved here. <button type="button" class="link" onClick=${openSync}>Fix it</button></p>`}
    <main key=${r} class=${`v-${r.split('-')[0]}`}>${!S.loaded() && st !== 'none' ? html`<section class="hero wait" aria-busy="true"><div class="hello"><h1>Loading your goals</h1></div><div class="vessels">${[0, 1, 2].map(i => html`<div key=${i} class="vessel"><span class="chamber"></span><span class="foot"></span><i class="shine"></i></div>`)}</div></section>`
      : g ? html`<${GoalPage} g=${g}/>` : View ? html`<${View}/>` : html`<${Home}/>`}</main>
    ${ui.toast && html`<div class="toast" role="status"><span>${ui.toast.text}</span>${ui.toast.undo && html`<button type="button" onClick=${() => { ui.toast.undo(); ui.toast = null; draw(); }}>Undo</button>`}</div>`}
    ${(ui.sheet === 'how' || ui.sheet === 'words') && html`<${Sheet}/>`}${ui.sheet === 'sync' && html`<${SyncSheet}/>`}${ui.sheet === 'major' && html`<${MajorSheet}/>`}`;
}

/* ---------- start ---------- */
let queued = 0;
function draw() { if (!queued) queued = requestAnimationFrame(() => { queued = 0; render(html`<${App}/>`, document.getElementById('app')); lightRoom(); }); }
function routeNow() {
  const r = location.hash.slice(1), known = NAV.some(([id]) => id === r) || /^goal-[\w-]+$/.test(r);
  const next = known ? r : 'home';
  if (next !== ui.route) { ui.route = next; ui.openKey = ui.logKey = ui.sheet = null; ui.menu = false; scrollTo(0, 0); }
  draw();
}
function begin(kept) {
  if (kept && kept.drafts) Object.assign(ui, { drafts: kept.drafts, month: kept.month || null, week: kept.week || null, q: kept.q || null, notesOf: kept.notesOf || '', noteFor: kept.noteFor || '' });
  document.getElementById('app').textContent = '';
  addEventListener('hashchange', routeNow);
  addEventListener('click', e => { if (ui.menu && !e.target.closest('.menu,.round')) { ui.menu = false; draw(); } });
  let day = today();
  const tick = () => { if (today() !== day) { day = today(); draw(); } };
  setInterval(tick, 60000); document.addEventListener('visibilitychange', tick);
  /* the liquid moves while you are here and settles when you are not, so an open page costs nothing */
  let rest; const stir = () => { clearTimeout(rest); document.documentElement.classList.remove('still'); rest = setTimeout(() => document.documentElement.classList.add('still'), 12000); };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'scroll']) addEventListener(e, stir, { passive: true }); stir();
  routeNow();
  S.start(draw).then(() => Sync.start(LocalData, draw));
}
Cloud.ready(() => begin());
