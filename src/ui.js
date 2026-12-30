/* ---------- App shell: storage, state, helpers ---------- */
/* Storage names keep the app's first name, so data saved before the rename still opens. */
const KEY = 'coinkeep2027', UIKEY = 'coinkeep2027.ui';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let state = emptyState(), ver = 0, cache = null, demo = null, storageOk = true, broken = false;
let ui = { view: 'day', space: 'personal', date: null, board: false, sel: { personal: null, professional: null }, lastExport: 0, dirtySince: 0, snooze: 0, rep: null, ack: null, purseM: null };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'k' + [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(36).padStart(2, '0')).join('');
function today() {
  if (demo) return demo.today;
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const C = () => {
  const t = today();
  if (!cache || cache.ver !== ver || cache.today !== t) { cache = compute(state, t); cache.ver = ver; }
  return cache;
};
const SIDES = () => (soloPro() ? ['professional'] : ['personal', 'professional']);
const live = () => state.tasks.filter(t => !t.deleted);
const mine = () => live().filter(t => t.space === ui.space);
const task = id => state.tasks.find(t => t.id === id && !t.deleted);
const habits = () => state.habits.filter(h => !h.deleted && h.space === ui.space);
const habitOf = id => state.habits.find(h => h.id === id && !h.deleted);
const thing = id => task(id) || habitOf(id);
/* Each computer keeps its own counter, so marks made on two PCs add up when merged. */
const DEV = (() => {
  try { let d = localStorage.getItem(KEY + '.device'); if (!d) { d = uid(); localStorage.setItem(KEY + '.device', d); } return d; } catch (e) { return uid(); }
})();

function load() {
  try {
    const u = JSON.parse(localStorage.getItem(UIKEY) || 'null');
    if (u) ui = { ...ui, ...u, sel: { ...ui.sel, ...(u.sel || {}) }, rep: null, purseM: null };
  } catch (e) { /* keep defaults */ }
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { storageOk = false; }
  if (!raw) return;
  try { state = readImport({ app: 'coin-keep', data: JSON.parse(raw) }); }
  catch (e) { broken = true; try { localStorage.setItem(KEY + '.damaged', raw); } catch (e2) { /* full */ } }
}
function saveUi() { try { localStorage.setItem(UIKEY, JSON.stringify(ui)); } catch (e) { /* view only */ } }
function store() { try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch (e) { storageOk = false; } }
function commit() {
  ver++;
  if (!demo) {
    store();
    if (!ui.dirtySince) ui.dirtySince = Date.now();
    saveUi(); syncSoon();
  }
  render();
}
const stamp = r => { r.updatedAt = Math.max(Date.now(), (r.updatedAt || 0) + 1); return r; };
function setFlag(map, key, on, more) { const o = map[key]; map[key] = { on, at: Math.max(Date.now(), (o ? o.at : 0) + 1), ...more }; }

const flag = k => flagOn(state, k);
const evening = () => !!demo || new Date().getHours() >= 18; // the good moment prompt waits for the end of the day
const season = id => state.seasons.find(x => x.id === id && !x.deleted);
const joysIn = (lo, hi) => state.joys.filter(j => !j.deleted && j.date >= lo && j.date <= hi).sort((a, b) => (a.date < b.date ? -1 : 1));

/* Words for dates and coins */
const dLong = d => `${WD[wd(d) - 1]}, ${MO[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
const dShort = d => `${WD[wd(d) - 1].slice(0, 3)}, ${MO[+d.slice(5, 7) - 1].slice(0, 3)} ${+d.slice(8)}`;
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const split = v => { const a = Math.abs(v); return { neg: v < 0, p: Math.floor(a / 10000), g: Math.floor(a % 10000 / 100), s: a % 100 }; };
const coin = k => `<svg aria-hidden="true"><use href="#coin-${k}"/></svg>`;
function say(v) {
  const x = split(v), n = state.settings.names, out = [];
  for (const k of 'pgs') if (x[k]) out.push(x[k] + ' ' + n[k].toLowerCase());
  return (x.neg ? 'minus ' : '') + (out.join(' ') || '0 ' + n.s.toLowerCase());
}
function amt(v, sign = '') {
  const x = split(v);
  let h = '';
  for (const k of 'pgs') if (x[k]) h += `<i>${coin(k)}${x[k]}</i>`;
  if (!h) h = `<i>${coin('s')}0</i>`;
  return `<span class="amt"><span class="sr">${esc(sign + say(v))}</span><span aria-hidden="true" style="display:contents">${x.neg ? '−' : sign}${h}</span></span>`;
}
const svgIcon = body => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const ico = (id, cls = '') => `<span class="ico ${cls}" aria-hidden="true">${ICONS[id] ? svgIcon(ICONS[id][1]) : esc(id || '•')}</span>`;
const line = d => `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const G = {
  done: line('M4 10.500l4 4.200 8-9'), x: line('M5 5l10 10M15 5L5 15'), owed: line('M10 4v7M10 15.800v.1'),
  loop: line('M15.500 7A6.500 6.500 0 1 0 16.500 11M16 3.500V7.500h-4'), dot: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="5" fill="none" stroke="currentColor" stroke-width="2.400"/></svg>'
};
G.bad = G.done; G.complete = G.done; G.missed = G.x; G.incomplete = G.x; G.planned = G.todo = G.plan = G.open = G.count = G.dot; G.met = G.done; G.over = G.x; G.excused = line('M4.500 10h11');
const FLAG = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 18V3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M6 3.500h10.500l-3 3.700 3 3.800H6z" fill="currentColor"/></svg>';
const finDay = (d, sp = ui.space) => !!(C().day[sp][d] || {}).done;

/* ---------- Reading a day ---------- */
function dayItems(d, space = ui.space) {
  const c = C(), out = [];
  for (const t of live()) {
    if (t.space !== space) continue;
    if (t.type === 'weekly') {
      const w = c.week[t.id][mondayOf(d)];
      if (!w || !w.days.includes(d)) continue;
      const p = state.plans[t.id + '|' + d];
      out.push({ kind: 'week', t, w, checked: w.checks.includes(d), light: w.light.includes(d), planned: !!(p && p.on) });
    } else {
      const m = c.must[t.id];
      for (const o of m.due[d] || []) out.push({ kind: 'bad', t, origin: o, x: m.org[o] });
      if (m.org[d]) out.push({ kind: 'reg', t, x: m.org[d] });
    }
  }
  return out;
}
const earnedOn = (d, id) => C().lines.filter(l => l.date === d && (!id || l.id === id));
const canPostpone = (origin, x) => {
  const p = x.baseDue && x.due === x.baseDue && x.status === 'owed' && today() <= x.due && postponeTarget(origin, x.due, state.settings.postpone);
  return p || null;
};

/* ---------- Bad habits: words and counter ---------- */
const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times');
const cap = t => t[0].toUpperCase() + t.slice(1);
const atMost = g => (g === 0 ? 'none' : 'at most ' + g);
const perWeek = g => (g === 0 ? 'none at all' : `at most ${g} a week`);
const runsOn = (h, d) => d >= h.start && d <= (h.end || Y1);
const tallyOn = (id, d) => Math.max(0, (C().count[id] || {})[d] || 0);
const cutWords = c => (c.value ? `Drops by ${c.kind === 'p' ? c.value + '%' : c.value} every two weeks` : 'No reduction');
function habitMsg(h, d) {
  const k = C().habit[h.id], w = k.weeks[mondayOf(d)], p = k.weeks[addDays(mondayOf(d), -7)], now = mondayOf(d) === mondayOf(today());
  if (!w) return `You can count this from ${dLong(d)}.`;
  const past = !p ? '' : now ? (p.n ? `You did this ${times(p.n)} last week. ` : "You didn't do this last week. ") : `${p.n ? cap(times(p.n)) : 'None'} the week before. `;
  if (w.lead) return past + `${h.revs[0].base === null ? 'The two counting weeks start' : `The goal of ${perWeek(lowerGoal(h.revs[0].base, h.revs[0].cut))} starts`} on ${dLong(k.first)}.`;
  if (w.goal === null) return past + 'These two weeks are only counted, then your first goal is set.';
  return past + (now ? `Let's aim for ${atMost(w.goal)} this week.` : `The goal that week was ${atMost(w.goal)}.`);
}
function habitCount(w) {
  if (w.goal === null) return `${w.n} counted`;
  return w.n > w.goal ? `${w.n}, which is ${w.n - w.goal} over the goal of ${w.goal}` : `${w.n} of ${atMost(w.goal)}`;
}
const atLimit = w => w.status === 'open' && w.n === w.goal && w.n > 0; // one more would break the goal
const leftWords = w => (w.n === w.goal && !w.n ? 'None so far' : atLimit(w) ? 'At the limit' : `${w.goal - w.n} left`);
const gauge = w => `<span class="gauge ${w.goal === null ? 'none' : w.n > w.goal ? 'over' : atLimit(w) ? 'full' : ''}" aria-hidden="true"><i style="width:${w.goal === null ? (w.n ? 100 : 0) : w.goal ? Math.min(100, w.n / w.goal * 100) : w.n ? 100 : 0}%"></i></span>`;
const MINUS = line('M4 10h12'), PLUS = line('M10 4v12M4 10h12');
function tallyBox(h, d, small) {
  const n = tallyOn(h.id, d), off = d > today() ? 'disabled' : '', b = (v, g, words) => `<button data-act="tally" data-id="${esc(h.id)}" data-date="${d}" data-val="${v}" aria-label="${esc(`${words} ${h.name}, ${dShort(d)}`)}" ${off || (v < 0 && !n ? 'disabled' : '')}>${g}</button>`;
  return `<span class="tally ${n ? 'some' : 'none'}">${small && !n ? '' : b(-1, MINUS, 'One less') + `<output aria-label="${esc(h.name)}: ${n}">${n}</output>`}${b(1, PLUS, 'One more')}</span>`;
}
function rowHabit(h, d) {
  const w = C().habit[h.id].weeks[mondayOf(d)];
  return `<li class="row bh">${ico(h.icon)}<div><div class="t">${esc(h.name)}</div>${h.note ? `<div class="s">${esc(h.note)}</div>` : ''}<div class="s">${esc(habitMsg(h, d))}</div>${w ? `${gauge(w)}<div class="s ${w.status === 'over' ? 'missed' : w.status === 'met' ? 'done' : ''}">${cap(mondayOf(d) === mondayOf(today()) ? 'this week: ' : 'that week: ')}${habitCount(w)}${atLimit(w) ? '. You are at the limit' : ''}</div>` : ''}</div><div class="r">${tallyBox(h, d)}</div></li>`;
}

/* ---------- Day ---------- */
function slot(id, date, kind, cls, glyph, label) {
  return `<button class="slot ${cls}" data-act="check" data-id="${esc(id)}" data-date="${date}" data-kind="${kind}" aria-pressed="${cls === 'done' || cls === 'bad'}" aria-label="${esc(label)}" title="${esc(label)}">${glyph || ''}</button>`;
}
function rowReg({ t, x }, d, o = {}) {
  const text = {
    done: 'Done', bad: x.same ? 'Bad day version done on the day' : `Made up with the bad day version on ${dShort(x.due || d)}`,
    missed: x.due ? `Missed, and the bad day version wasn't done on ${dShort(x.due)}` : 'Missed',
    owed: `Not done. The bad day version is due on ${dShort(x.due || d)}`,
    excused: 'Excused, because you finished that day. It goes first the next time'
  }[x.status] || (o.opt ? (t.type === 'must' && !x.locked ? 'Optional now. Nothing comes tomorrow if you skip it' : 'Still due. A finished day does not excuse this one') : '') || (x.bad ? 'Bad day version: ' + x.bad : '');
  const glyph = { done: G.done, bad: G.done, missed: G.x, owed: G.owed, excused: G.excused }[x.status];
  const plan = state.plans[t.id + '|' + d], ahead = d >= today() && x.status !== 'done';
  const acts = [];
  if (ahead && plan && plan.on) acts.push(`<button class="link" data-act="unplan" data-id="${esc(t.id)}" data-date="${d}">Remove from this day</button>`);
  if (ahead && t.type === 'once') acts.push(`<button class="link" data-act="edit" data-id="${esc(t.id)}">Edit</button>`, `<button class="link" data-act="del" data-id="${esc(t.id)}">Remove</button>`);
  const same = words => `<button class="link" data-act="check" data-id="${esc(t.id)}" data-date="${d}" data-kind="s">${words}</button>`;
  if (x.same) acts.unshift(same('Undo'));
  else if (x.status === 'todo' && x.bad) acts.unshift(same(`Bad day? Do that instead, for ${esc(say(samePay(x.reward)))}`));
  else if (x.status === 'owed' || (x.status === 'missed' && x.bad)) acts.unshift(same('I did the bad day version that day'));
  if (o.tools) acts.push(o.tools);
  const pay = x.same ? amt(samePay(x.reward), '+') : x.status === 'done' ? amt(x.reward, '+') : ['missed', 'owed', 'bad', 'excused'].includes(x.status) ? '' : amt(x.reward);
  return `<li class="row ${o.opt && x.status === 'todo' && t.type === 'must' && !x.locked ? 'opt' : ''}">${slot(t.id, d, 'r', x.status, glyph, `${t.name}, ${dShort(d)}: ${x.status === 'done' ? 'done, click to undo' : 'mark as done'}`)}${ico(t.icon)}
    <div><div class="t ${x.status}">${esc(t.name)}</div>${t.note ? `<div class="s">${esc(t.note)}</div>` : ''}${text ? `<div class="s ${x.status}">${esc(text)}</div>` : ''}</div>
    <div class="r">${pay}</div>${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</li>`;
}
function rowBad({ t, x, origin }, d, o = {}) {
  const done = x.status === 'bad', lost = x.status === 'missed', to = canPostpone(origin, x);
  const acts = [];
  if (to) acts.push(`<button class="link" data-act="postpone" data-id="${esc(t.id)}" data-date="${origin}">Move to ${dShort(to)}</button>`);
  if (x.due !== x.baseDue && x.status === 'owed' && today() <= x.baseDue) acts.push(`<button class="link" data-act="unpostpone" data-id="${esc(t.id)}" data-date="${origin}">Move back to ${dShort(x.baseDue)}</button>`);
  if (o.tools) acts.push(o.tools);
  return `<li class="row">${slot(t.id, origin, 'b', done ? 'bad' : lost ? 'lapsed' : 'owed', done ? G.done : lost ? G.x : G.loop, `Bad day version of ${t.name}: ${done ? 'done, click to undo' : 'mark as done'}`)}${ico(t.icon)}
    <div><div class="t">${esc(x.bad)}</div><div class="s ${done ? 'done' : lost ? '' : 'owed'}">Bad day version of ${esc(t.name)}, missed on ${dShort(origin)}${lost ? '. Not done' : ''}</div></div>
    <div class="r">${lost ? '' : amt(badPay(x.reward), done ? '+' : '')}</div>${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</li>`;
}
const pipBar = w => Array.from({ length: Math.max(w.target, w.checks.length) }, (_, i) => `<i class="${i < w.checks.length ? (i >= w.target ? 'x' : 'on') + (w.light.includes(w.checks[i]) ? ' lt' : '') : ''}"></i>`).join('');
const onBad = w => (w.light.length ? `, ${w.light.length} on a bad day` : '');
function rowWeek({ t, w, checked, light, planned }, d, o = {}) {
  const n = w.checks.length, got = earnedOn(d, t.id).reduce((a, l) => a + l.silver, 0);
  const pips = pipBar(w);
  let text = `${n} of ${w.target} this week`;
  if (w.target < w.full) text += `, a short week (usually ${w.full})`;
  if (w.status === 'incomplete') text = `Incomplete: ${n} of ${w.target} that week`;
  else if (w.status === 'excused') text = `Excused: ${n} of ${w.target}, and your finished days covered the other ${w.covered}`;
  else if (w.early) text += ', finished early';
  if (n > w.target) text += `, ${plural(n - w.target, 'extra')}`;
  text += onBad(w);
  const offer = w.bad && !checked && n < w.target, same = words => `<button class="link" data-act="check" data-id="${esc(t.id)}" data-date="${d}" data-kind="s">${words}</button>`;
  const lighter = light ? 'Bad day version done on the day' : offer ? 'Bad day version: ' + w.bad : '', lightAct = light ? same('Undo') : !offer || d > today() ? '' : same(d === today() ? `Bad day? Do that instead, for ${esc(say(samePay(w.reward)))}` : 'I did the bad day version that day');
  const more = lightAct + (planned && !checked && d >= today() ? `<span class="soft pl">Planned for this day</span><button class="link" data-act="unplan" data-id="${esc(t.id)}" data-date="${d}">Remove from this day</button>` : '') + (o.tools || ''), acts = more ? `<div class="acts">${more}</div>` : '';
  return `<li class="row ${o.opt && !checked ? 'opt' : ''}">${slot(t.id, d, 'r', light ? 'bad' : checked ? 'done' : planned ? 'plan' : 'free', checked ? G.done : '', `${t.name}, ${dShort(d)}: ${light ? 'bad day version done, click if you did it in full' : checked ? 'done, click to undo' : 'mark as done'}`)}${ico(t.icon)}
    <div><div class="t">${esc(t.name)}</div>${t.note ? `<div class="s">${esc(t.note)}</div>` : ''}<div class="s ${w.status === 'incomplete' ? 'missed' : w.status === 'complete' ? 'done' : ''}"><span class="pips" aria-hidden="true">${pips}</span>${text}</div>${lighter ? `<div class="s ${light ? 'done' : ''}">${esc(lighter)}</div>` : ''}</div>
    <div class="r">${checked ? amt(got, '+') : amt(n >= w.target ? extraPay(w.reward) : w.reward)}</div>${acts}</li>`;
}
const money = (name, v = 0) => {
  const x = split(v), n = state.settings.names;
  return `<div class="money">${['p', 'g', 's'].map(k => `<label>${coin(k)}<span class="sr">${esc(n[k])}</span><input type="number" min="0" max="9999" step="1" inputmode="numeric" name="${name}_${k}" value="${x[k] || ''}" placeholder="0"></label>`).join('')}</div>`;
};
const readMoney = (f, name) => ['p', 'g', 's'].reduce((a, k, i) => a + Math.max(0, Math.floor(+f.elements[name + '_' + k].value || 0)) * [10000, 100, 1][i], 0);

function scheduleBox(d) {
  if (d < clampDate(today())) return `<div class="sec"><h3>Schedule something</h3><p class="soft">Only today and future days can take new goals. You can still check off or undo what was already here.</p></div>`;
  const c = C(), opts = { weekly: '', must: '' };
  for (const t of mine()) {
    if (t.type === 'once' || t.start > d || (t.end && t.end < d)) continue;
    const p = state.plans[t.id + '|' + d];
    if (t.type === 'weekly') { const w = c.week[t.id][mondayOf(d)]; if (!w || !w.days.includes(d) || w.checks.includes(d) || (p && p.on)) continue; }
    else if (c.must[t.id].org[d] || c.must[t.id].due[d]) continue;
    opts[t.type] += `<option value="${esc(t.id)}">${esc(t.name)}</option>`;
  }
  const has = opts.weekly || opts.must;
  return `<div class="sec"><h3>Schedule one of your goals</h3>${has ? `<form data-form="plan" data-date="${d}"><label class="f"><span class="sr">Goal</span><select name="id">${opts.weekly ? `<optgroup label="Weekly goals">${opts.weekly}</optgroup>` : ''}${opts.must ? `<optgroup label="Must-dos">${opts.must}</optgroup>` : ''}</select></label><button class="btn">Add to this day</button></form>` : `<p class="soft">${mine().some(t => t.type !== 'once') ? 'All your goals are already on this day.' : 'Goals you create show up here.'}</p>`}</div>
  <div class="sec"><h3>Add something on the go</h3><form data-form="once" data-date="${d}" data-keep="1">
    <label class="f"><span>What is it?</span><input type="text" name="name" maxlength="60" autocomplete="off"></label>
    <fieldset class="f"><legend>Pays</legend>${money('pay')}</fieldset>
    <label class="f"><span>Bad day version (optional)</span><input type="text" name="bad" maxlength="160" autocomplete="off"></label>
    <p class="err" role="alert"></p><button class="btn">Add to this day</button></form></div>`;
}
/* ---------- The finish line: up to three things that make today a good day ---------- */
function picksOf(d, sp = ui.space) {
  const c = C(), auto = autoPicks(state, c, sp, d), rec = state.picks[sp + '|' + d], kept = rec ? rec.ids.filter(id => auto.pool.includes(id)) : [];
  return { ...auto, ids: kept.length ? kept : auto.ids, saved: kept.length > 0 };
}
const pickDone = (id, d) => (task(id).type === 'weekly' ? timeOn(state, id, d) : C().must[id].done(d));
const savePicks = (sp, d, ids) => { const k = sp + '|' + d, o = state.picks[k]; state.picks[k] = { ids, at: Math.max(Date.now(), (o ? o.at : 0) + 1) }; };
/* The three are fixed by the first check of the day, so what you do later can't change them. */
function keepPicks(sp, d) { const p = picksOf(d, sp); if (!p.saved && p.ids.length) savePicks(sp, d, p.ids); }
function pickTools(p, id, d) {
  if (pickDone(id, d)) return '';
  if (p.locked.includes(id)) return `<span class="soft">Excused last time, so it can't be swapped</span>`;
  const others = p.pool.length > p.ids.length || p.ids.length > p.min;
  return others ? `<button class="link" data-act="swap" data-id="${esc(id)}" data-date="${d}" aria-label="Swap ${esc(task(id).name)} for something else">Swap</button>` : '';
}
function pickCard(d, p, items) {
  const fin = finDay(d), n = p.ids.length, left = p.ids.filter(id => !pickDone(id, d)).length;
  const rows = p.ids.map(id => items.filter(i => i.t.id === id).map((i, k) => ({ bad: rowBad, reg: rowReg, week: rowWeek }[i.kind])(i, d, { tools: k ? '' : pickTools(p, id, d) })).join('')).join('');
  const rest = items.filter(i => i.kind === 'reg' && !p.ids.includes(i.t.id) && i.x.status === 'todo' && i.t.type === 'must' && !i.x.locked).length, wk = mine().some(t => t.type === 'weekly' && t.start <= d && (!t.end || t.end >= d));
  const words = [rest ? `${plural(rest, 'must-do is', 'must-dos are')} excused, so nothing comes tomorrow.` : '', wk ? 'The day also counts as a pass for your weekly goals.' : ''].filter(Boolean).join(' ');
  return `<section class="card picks ${fin ? 'fin' : ''}"><div class="ph">${fin ? FLAG : ''}<div><h3>${fin ? "You're done for today" : `Today is a good day if you finish ${n === 1 ? 'this' : `these ${n === 2 ? 'two' : 'three'}`}`}</h3>${fin ? `<p>Anything else is optional. ${words}</p>` : `<p>${left < n ? `${n - left} of ${n} done.` : 'After that, the rest of the day is yours.'}</p>`}</div></div><ul class="rows">${rows}</ul>${!fin && n < 3 && p.pool.length > n ? `<button class="link" data-act="swap" data-id="" data-date="${d}">Add one more</button>` : ''}</section>`;
}
function swapDlg(id, d) {
  const p = picksOf(d), old = id && task(id), items = dayItems(d), left = p.pool.filter(x => !p.ids.includes(x));
  const about = x => { const l = items.filter(i => i.t.id === x), i = l[0], done = pickDone(x, d); return (i.kind === 'week' ? `Weekly goal, ${i.w.checks.length} of ${i.w.target} this week` : i.kind === 'bad' ? `Bad day version: ${i.x.bad}` : i.t.type === 'once' ? 'One-off' : 'Must-do') + (done ? ', already done' : ''); };
  openDlg('swap', {}, `<div class="dh"><h2 id="dlgt">${old ? `Swap ${esc(old.name)}` : 'Add one more'}</h2>${closeBtn}</div><div class="db">${left.length ? `<ul class="opts">${left.map(x => `<li><button data-act="swapto" data-id="${esc(x)}" data-val="${esc(id)}" data-date="${d}">${ico(task(x).icon)}<span><b>${esc(task(x).name)}</b><small>${esc(about(x))}</small></span></button></li>`).join('')}</ul>` : '<p class="soft">Nothing else is on this day. You can add something on the go first.</p>'}${old && p.ids.length > p.min ? `<button class="btn" data-act="swapto" data-id="" data-val="${esc(id)}" data-date="${d}">Just take it out</button>` : ''}</div>`);
}

const KIND = { goal: 'weekly goal met', same: 'bad day version, same day', done: 'done', bad: 'bad day version', extra: 'extra, 130%', early: 'early finish, 20%' };
function dayPanel(d) {
  const items = dayItems(d), must = items.filter(i => i.kind !== 'week').sort((a, b) => (a.kind === 'bad' ? 0 : 1) - (b.kind === 'bad' ? 0 : 1)), weekly = items.filter(i => i.kind === 'week'), bad = habits().filter(h => runsOn(h, d));
  const got = earnedOn(d), spent = state.buys.filter(b => !b.deleted && b.date === d), total = got.reduce((a, l) => a + l.silver, 0) - spent.reduce((a, b) => a + b.price, 0);
  const c = C(), p = d === today() && items.length ? picksOf(d) : null, on = !!p && p.ids.length > 0, other = l => (on ? l.filter(i => !p.ids.includes(i.t.id)) : l), must2 = other(must), week2 = other(weekly), o = { opt: on && finDay(d) };
  return `<div class="two"><div class="stack">${joysIn(d, d).map(joyCard).join('')}${dayTasks(d)}${on ? pickCard(d, p, must.concat(weekly)) : ''}
    ${on && !must2.length ? '' : `<section class="card"><h3>${on ? 'Other must-dos' : 'Must do'}</h3>${must2.length ? `<ul class="rows">${must2.map(i => (i.kind === 'bad' ? rowBad(i, d, o) : rowReg(i, d, o))).join('')}</ul>` : '<p class="empty">Nothing is due on this day.</p>'}</section>`}
    ${on && !week2.length && weekly.length ? '' : `<section class="card"><h3>${on && week2.length < weekly.length ? 'Other weekly goals, any day' : 'Weekly goals, any day'}</h3>${week2.length ? `<ul class="rows">${week2.map(i => rowWeek(i, d, o)).join('')}</ul>` : `<div class="empty"><p>No weekly goals here yet.</p>${mine().length ? '' : '<button class="btn" data-act="new">Create a goal</button>'}</div>`}</section>`}
    ${bad.length ? `<section class="card badzone"><h3>Bad habits</h3><ul class="rows">${bad.map(h => rowHabit(h, d)).join('')}</ul></section>` : ''}
  </div><aside class="card side">${momentBox(d)}${scheduleBox(d)}
    <div class="sec"><h3>Coins on this day</h3>${got.length || spent.length ? `<ul class="ledger">${got.map(l => `<li><span>${esc(c.byId[l.id].name)}${l.kind === 'done' ? '' : `, ${KIND[l.kind]}`}</span>${amt(l.silver)}</li>`).join('')}${spent.map(b => `<li><span>Bought ${esc(b.name)}</span>${amt(-b.price)}</li>`).join('')}<li class="sum"><span>Total</span>${amt(total)}</li></ul>` : '<p class="soft">No coins earned or spent.</p>'}</div>
  </aside></div>`;
}
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICONS.star[1]}</svg>`;
const joyKind = j => (j.kind === 'first' ? 'A first time this month' : 'Something to look forward to');
const joyCard = j => `<section class="joy">${STAR}<div><b>${esc(j.name)}</b><span>${joyKind(j)}</span></div><button class="btn" data-act="joy" data-id="${esc(j.id)}" aria-label="Edit ${esc(j.name)}">Edit</button></section>`;
/* Offered after 18:00 and only for today. Saved moments stay out of sight until the half-year ends. */
function momentBox(d) {
  if (soloPro()) return '';
  const m = state.moments[d], now = today();
  if (m && m.text && HALF[halfOf(d)].to < now) return `<div class="sec"><h3>Good moment</h3><p>${esc(m.text)}</p></div>`;
  if (d !== now || d < Y0 || d > Y1) return '';
  if (m && m.text && !ui.editMoment) return `<div class="sec"><h3>Good moment of the day</h3><p>${esc(m.text)}</p><button class="link" data-act="moment">Change it</button></div>`;
  if (!evening()) return '';
  return `<div class="sec"><h3>Good moment of the day</h3><form data-form="moment" data-date="${d}" data-keep="1"><label class="f"><span class="sr">Good moment</span><input type="text" name="text" maxlength="300" value="${esc(m ? m.text : '')}" placeholder="One sentence, only if you want" autocomplete="off"></label><button class="btn">Save it</button></form></div>`;
}

/* ---------- Focus for the half-year ---------- */
const sid = (h, sp = ui.space) => h + '-' + sp, half = id => HALF[id.slice(0, 2)]; // a focus belongs to a half-year and a side
const halfName = id => { const m = half(id).months; return `${MO[+m[0].slice(5) - 1]} to ${MO[+m[5].slice(5) - 1]}`; };
const step = (x, i) => (i < 5 ? x.miles[i] : { text: x.goal, on: x.on }); // the last milestone is the goal itself
function track(id, x) {
  const H = half(id), now = H.months.indexOf(clampDate(today()).slice(0, 7)), past = clampDate(today()) > H.to;
  return `<div class="track">${H.months.map((ym, i) => {
    const st = step(x, i), k = st.on ? 'on' : !st.text ? 'none' : past || i < now ? 'late' : i === now ? 'now' : '';
    return `<button class="${k}" data-act="mile" data-id="${id}" data-val="${i}" aria-pressed="${st.on}" title="${esc(st.text || 'No milestone set')}" aria-label="${esc(`${MO[+ym.slice(5) - 1]}: ${st.text || 'no milestone set'}${st.on ? ', reached' : ''}`)}"><i>${st.on ? G.done : k === 'late' ? G.x : ''}</i>${MO[+ym.slice(5) - 1].slice(0, 3)}</button>`;
  }).join('')}</div>`;
}
function focusBand() {
  const t = clampDate(today()), id = sid(halfOf(t)), x = season(id), H = half(id), i = H.months.indexOf(t.slice(0, 7));
  if (!x) return `<section class="focus none"><p><b>Your ${ui.space} focus for ${halfName(id)} isn't set.</b> One main goal for this side, with a milestone for each month.</p><button class="btn main" data-act="focus" data-id="${id}">Choose your focus</button></section>`;
  const st = step(x, i), mo = MO[+t.slice(5, 7) - 1];
  return `<section class="focus"><div class="fg"><span>${cap(ui.space)} focus until ${MO[+H.to.slice(5, 7) - 1]} ${+H.to.slice(8)}</span><p>${esc(x.goal)}</p></div>
    <div class="fm"><span>${mo} milestone</span><p>${i === 5 ? 'The goal itself' : esc(st.text) || 'Not set yet'}</p>${st.text ? `<button class="btn ${st.on ? 'ok' : ''}" data-act="mile" data-id="${id}" data-val="${i}" aria-pressed="${st.on}">${st.on ? G.done + 'Reached' : 'Mark as reached'}</button>` : `<button class="btn" data-act="focus" data-id="${id}">Set it</button>`}</div>${track(id, x)}</section>`;
}
const stepper = (unit, prev, next) => `<div class="step"><button data-act="go" data-val="-1" aria-label="Previous ${unit}" ${prev ? '' : 'disabled'}>‹</button><button data-act="today">Today</button><button data-act="go" data-val="1" aria-label="Next ${unit}" ${next ? '' : 'disabled'}>›</button></div>`;
function viewDay() {
  const d = ui.date;
  return `<div class="bar"><h2>${dLong(d)}${HOL[d] ? ` <span class="holname">${HOL[d]}</span>` : ''}${finDay(d) ? `<span class="finmark">${FLAG}Finished day</span>` : ''}</h2>${stepper('day', d > Y0, d < Y1)}</div>${quoteCard(d)}${dayPanel(d)}`;
}

/* ---------- Week ---------- */
function weekSide(mon) {
  const sun = addDays(mon, 6), now = today(), c = C(), running = now >= Y0 && now <= Y1 && mondayOf(now) === mon;
  const sum = c.lines.filter(l => l.date >= mon && l.date <= sun && c.byId[l.id].space === ui.space).reduce((a, l) => a + l.silver, 0);
  const total = `<ul class="ledger"><li class="sum"><span>${running ? 'Earned this week' : 'Earned that week'}</span>${amt(sum)}</li></ul>`;
  const joys = joysIn(maxS(mon, Y0), sun), rv = state.reviews[`${ui.space}|${addDays(mon, -7)}`];
  const fun = !soloPro() && (joys.length || sun >= clampDate(now)) ? `<div class="sec"><h3>To look forward to</h3>${joys.length ? `<ul class="lines">${joys.map(j => `<li><button class="link" data-act="joy" data-id="${esc(j.id)}">${esc(j.name)}</button><span class="soft">${WD[wd(j.date) - 1]}</span></li>`).join('')}</ul>` : '<p class="soft">Nothing planned for this week yet.</p>'}${sun >= clampDate(now) ? `<button class="btn" style="margin-top:10px" data-act="newjoy" data-date="${maxS(clampDate(now), maxS(mon, Y0))}">Plan something</button>` : ''}</div>` : '';
  const fins = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter(d => finDay(d)).length, weekly = mine().filter(t => t.type === 'weekly' && c.week[t.id][mon]), cov = weekly.map(t => c.week[t.id][mon].covered || 0).reduce((a, b) => a + b, 0);
  const passes = mon <= now && (fins || running) ? `<div class="sec"><h3>${plural(fins, 'finished day')}</h3><p class="soft">${!fins ? 'Finish the three things on the Day page and that day counts here.' : !weekly.length ? 'Each one closed the day.' : cov ? `They covered ${plural(cov, 'missing time')} of your weekly goals.` : running ? `On Sunday ${fins === 1 ? 'it can cover one missing time' : `they can cover up to ${fins} missing times`} of your weekly goals, at most half of each goal.` : 'Your weekly goals needed no cover.'}</p></div>` : '';
  const wish = rv && rv.change ? `<div class="sec"><h3>You wanted to change</h3><p>${esc(rv.change)}</p></div>` : '';
  if (!running) return mon > now ? (fun ? `<aside class="card side">${fun}</aside>` : '') : `<aside class="card side"><div class="sec">${total.replace('class="sum"', 'style="font-weight:700"')}</div>${passes}${wish}${fun}</aside>`;
  const lightLink = (t, x) => `<button class="link sub" data-act="check" data-id="${esc(t.id)}" data-date="${now}" data-kind="s" title="${esc(x.bad)}" aria-label="${esc(`Do the bad day version of ${t.name}: ${x.bad}`)}">Bad day version, ${esc(say(samePay(x.reward)))}</button>`;
  const items = dayItems(now), urgent = items.filter(i => i.kind === 'bad' && i.x.status === 'owed'), todo = items.filter(i => i.kind === 'reg' && i.x.status === 'todo');
  const open = items.filter(i => i.kind === 'week').map(({ t, w, checked }) => [t, w.checks.length < w.target ? `${w.target - w.checks.length} to go` : w.full < 7 && w.checks.length < w.days.length ? 'extra pays 130%' : '', w.bad && !checked && w.checks.length < w.target ? w : null]).filter(x => x[1]);
  return `<aside class="card side"><div class="sec"><div class="h">${dLong(now)}</div>
    ${urgent.map(({ t, x, origin }) => { const to = canPostpone(origin, x); return `<div class="urgent"><div class="t"><span>${esc(x.bad)}</span>${amt(badPay(x.reward))}</div><p>Bad day version of ${esc(t.name)}, missed on ${WD[wd(origin) - 1]}</p><div class="foot"><button class="btn main" data-act="check" data-id="${esc(t.id)}" data-date="${origin}" data-kind="b" aria-label="Mark as done: ${esc(x.bad)}">Mark as done</button>${to ? `<button class="btn warn" data-act="postpone" data-id="${esc(t.id)}" data-date="${origin}">Move to ${WD[wd(to) - 1]}</button>` : ''}</div></div>`; }).join('')}
    ${todo.length ? `<ul class="lines">${todo.map(({ t, x }) => `<li><span>${esc(t.name)}${x.bad ? lightLink(t, x) : ''}</span>${amt(x.reward)}</li>`).join('')}</ul>` : urgent.length ? '' : `<p class="soft">${items.some(i => i.kind !== 'week') ? 'Nothing left to do today.' : 'Nothing is due today.'}</p>`}${finDay(now) ? `<p class="finline">${FLAG}You're done for today. The rest is optional.</p>` : ''}</div>
    ${open.length ? `<div class="sec"><h3>Still open this week</h3><ul class="lines">${open.map(([t, words, w]) => `<li><span>${esc(t.name)}${w ? lightLink(t, w) : ''}</span><span class="soft">${words}</span></li>`).join('')}</ul></div>` : ''}${passes}${wish}${fun}${total}</aside>`;
}
function viewWeek() {
  const mon = mondayOf(ui.date), sun = addDays(mon, 6), days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), c = C(), now = today();
  const inYear = d => d >= Y0 && d <= Y1;
  const musts = [], weeks = [], bad = habits().filter(h => days.some(d => inYear(d) && runsOn(h, d)));
  for (const t of mine()) {
    if (t.type === 'weekly') { if (c.week[t.id][mon]) weeks.push(t); }
    else if (days.some(d => c.must[t.id].org[d] || c.must[t.id].due[d])) musts.push(t);
  }
  const pay = t => { const v = c.lines.filter(l => l.id === t.id && l.date >= mon && l.date <= sun).reduce((a, l) => a + l.silver, 0); return v ? amt(v) : ''; };
  const head = (t, sub) => `<th scope="row"><div class="name">${ico(t.icon)}<div>${esc(t.name)}<small>${esc(sub)}</small></div></div></th>`;
  const table = (label, last, full, rows, none, tone = '') => `<section class="card scroll ${tone}" style="padding-top:6px;padding-bottom:8px"><table class="week"><thead><tr><th scope="col">${label}</th>${days.map(d => {
    if (!inYear(d)) return '<th></th>';
    const w = WD[wd(d) - 1].slice(0, 3);
    return full ? `<th scope="col"><button class="dayb ${d === now ? 'today' : ''} ${HOL[d] ? 'hd' : ''}" data-act="day" data-date="${d}" aria-label="Open ${dLong(d)}${HOL[d] ? ', ' + HOL[d] : ''}${finDay(d) ? ', finished day' : ''}" title="${HOL[d] || ''}">${w}<b>${+d.slice(8)}</b>${finDay(d) ? `<i class="fin" title="Finished day">${FLAG}</i>` : ''}</button></th>` : `<th scope="col">${w}</th>`;
  }).join('')}<th scope="col">${last}</th></tr></thead><tbody>${rows || `<tr><td colspan="9" class="soft" style="text-align:left;padding-left:0">${none}</td></tr>`}</tbody></table></section>`;
  const rowM = t => `<tr>${head(t, t.type === 'once' ? 'One-off' : revAt(t, sun).bad ? 'Bad day: ' + revAt(t, sun).bad : 'No bad day version')}${days.map(d => {
    if (!inYear(d)) return '<td></td>';
    const m = c.must[t.id], s = [];
    for (const o of m.due[d] || []) { const x = m.org[o]; s.push(slot(t.id, o, 'b', x.status === 'missed' ? 'lapsed' : x.status, x.status === 'bad' ? G.done : x.status === 'missed' ? G.x : G.loop, `Bad day version of ${t.name} for ${dShort(o)}: ${x.bad}`)); }
    const x = m.org[d];
    if (x) s.push(slot(t.id, d, 'r', x.status, { done: G.done, bad: G.done, missed: G.x, owed: G.owed, excused: G.excused }[x.status], `${t.name}, ${dShort(d)}: ${{ done: 'done', excused: 'excused by a finished day', bad: x.same ? 'bad day version done on the day' : 'made up on a bad day', missed: 'missed', owed: 'owed, bad day version due ' + dShort(x.due || d), todo: 'to do', planned: 'planned' }[x.status]}`));
    return `<td>${s.length > 1 ? `<span class="duo">${s.join('')}</span>` : s.join('')}</td>`;
  }).join('')}<td>${pay(t)}</td></tr>`;
  const rowW = t => {
    const w = c.week[t.id][mon], n = w.checks.length;
    const st = w.status === 'complete' ? (w.early ? 'Early finish, +20%' : 'Complete') : w.status === 'incomplete' ? `Incomplete, ${n} of ${w.target}` : w.status === 'excused' ? `Excused, ${n} of ${w.target}` : `${n} of ${w.target}`;
    return `<tr>${head(t, w.target < w.full ? `${plural(w.target, 'time')}, short week` : `${plural(w.target, 'time')} a week` + (w.bad ? `. Bad day: ${w.bad}` : ''))}${days.map(d => {
      if (!w.days.includes(d)) return '<td></td>';
      const on = w.checks.includes(d), lt = w.light.includes(d), p = state.plans[t.id + '|' + d];
      return `<td>${slot(t.id, d, 'r', lt ? 'bad' : on ? 'done' : p && p.on ? 'plan' : 'free', on ? G.done : '', `${t.name}, ${dShort(d)}: ${lt ? 'bad day version done on the day' : on ? 'done' : p && p.on ? 'planned' : 'not done'}`)}</td>`;
    }).join('')}<td>${pay(t)}<div class="pips" aria-hidden="true" style="margin-right:0;display:flex;justify-content:flex-end">${pipBar(w)}</div><div class="st ${w.status}">${st}${onBad(w)}</div></td></tr>`;
  };
  const rowH = h => {
    const w = c.habit[h.id].weeks[mon], prev = c.habit[h.id].weeks[addDays(mon, -7)];
    return `<tr>${head(h, prev ? `${cap(times(prev.n))} the week before` : 'First week')}${days.map(d => (inYear(d) && runsOn(h, d) ? `<td>${tallyBox(h, d, true)}</td>` : '<td></td>')).join('')}<td>${w ? `<span class="amt">${w.goal === null ? w.n : `${w.n} of ${w.goal}`}</span>${gauge(w)}<div class="st ${atLimit(w) ? 'full' : w.status}">${{ met: 'Goal met', over: `Over by ${w.n - w.goal}`, open: leftWords(w), count: 'Only counted' }[w.status]}</div>` : ''}</td></tr>`;
  };
  const a = days.find(inYear), b = [...days].reverse().find(inYear), mo = d => MO[+d.slice(5, 7) - 1];
  const title = a.slice(0, 7) === b.slice(0, 7) ? `${mo(a)} ${+a.slice(8)} to ${+b.slice(8)}` : `${mo(a)} ${+a.slice(8)} to ${mo(b)} ${+b.slice(8)}`, side = weekSide(mon);
  return `<div class="bar"><h2>${title}</h2>${stepper('week', mon > WEEKS[0], mon < WEEKS[WEEKS.length - 1])}</div>
  <div class="${side ? 'two' : ''}"><div class="stack">${table('Must do', 'Earned', true, musts.map(rowM).join(''), 'Nothing is due this week.')}${table('Weekly goals', 'Progress', false, weeks.map(rowW).join(''), 'No weekly goals this week.')}${bad.length ? table('Bad habits', 'Goal', false, bad.map(rowH).join(''), '', 'badzone') : ''}
  <ul class="legend"><li><span class="slot done">${G.done}</span>Done</li><li><span class="slot missed">${G.x}</span>Missed</li><li><span class="slot owed">${G.owed}</span>Missed, bad day version still possible</li><li><span class="slot owed">${G.loop}</span>Bad day version due</li><li><span class="slot excused">${G.excused}</span>Excused by a finished day</li><li><span class="slot free"></span>Any day you like</li></ul></div>${side}</div>`;
}

/* ---------- Month ---------- */
const RANK = { joy: -1, dueover: -.5, missed: 0, due: .5, badnow: 1, owed: 2, todo: 3, plan: 4, planned: 5, habit: 6, excused: 6.5, bad: 7, done: 8 };
function monthChips(d) {
  const out = joysIn(d, d).map(j => ['joy', STAR, j.name]);
  for (const i of dayItems(d)) {
    if (i.kind === 'week') { if (i.checked) out.push([i.light ? 'bad' : 'done', G.done, i.t.name]); else if (i.planned && d >= today()) out.push(['plan', G.dot, i.t.name]); }
    else if (i.kind === 'bad') { if (i.x.status === 'owed') out.push(['owed', G.loop, 'Bad day: ' + i.t.name, 'badnow']); else if (i.x.status === 'bad') out.push(['done', G.done, 'Bad day: ' + i.t.name]); }
    else {
      const s = i.x.status;
      out.push([s, G[s], s === 'missed' ? 'missed ' + i.t.name : s === 'owed' ? i.t.name + ', owed' : s === 'excused' ? i.t.name + ', excused' : i.t.name]);
    }
  }
  for (const x of dueOn(d)) out.push([d < today() ? 'dueover' : 'due', CAL, x.text + (d < today() ? ', overdue' : ', due')]);
  for (const h of habits()) { const n = tallyOn(h.id, d); if (n && runsOn(h, d) && d <= today()) out.push(['habit', `<em>${n}×</em>`, h.name]); }
  return out.sort((a, b) => RANK[a[3] || a[0]] - RANK[b[3] || b[0]]);
}
function viewMonth() {
  const ym = ui.date.slice(0, 7), m = +ym.slice(5) - 1, first = ym + '-01', now = today(), c = C();
  const next = m === 11 ? addDays(Y1, 1) : `2027-${String(m + 2).padStart(2, '0')}-01`, last = addDays(next, -1);
  const ts = mine().filter(t => t.type === 'weekly' ? WEEKS.some(w => c.week[t.id][w] && addDays(w, 6) >= first && w <= last) : DATES.some(d => d >= first && d <= last && c.must[t.id].org[d])).concat(habits().filter(h => h.start <= last && (h.end || Y1) >= first));
  const byWeek = t => t.type === 'weekly' || t.type === 'habit';
  const sel = ui.sel[ui.space], on = t => !sel || sel.includes(t.id), shown = ts.filter(on), solo = ui.board && shown.length === 1, noweek = ui.board && shown.length && !shown.some(byWeek);
  let grid = WD.map(w => `<div class="h2">${w.slice(0, 3)}<span>${w.slice(3)}</span></div>`).join('') + (noweek ? '' : '<div class="h2 w">Whole week</div>');
  for (let mon = mondayOf(first); mon <= last; mon = addDays(mon, 7)) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i);
      if (d < first || d > last) { grid += '<div class="cell out"></div>'; continue; }
      let body = '', cls = '', words = [];
      if (ui.board) {
        const bl = [];
        for (const t of shown) {
          if (t.type === 'habit') { const n = runsOn(t, d) && d <= now ? tallyOn(t.id, d) : 0; if (n) bl.push(['count', '', `${n}× ${t.name}`, cap(times(n))]); }
          else if (t.type === 'weekly') {
            const w = c.week[t.id][mon], p = state.plans[t.id + '|' + d];
            if (w && w.checks.includes(d)) bl.push(w.light.includes(d) ? ['bad', G.bad, t.name, 'Done on bad day'] : ['done', G.done, t.name, 'Done']); else if (w && p && p.on && d >= now) bl.push(['plan', G.dot, t.name, 'Planned']);
          } else {
            const mm = c.must[t.id], x = mm.org[d];
            for (const o of mm.due[d] || []) { const s = mm.org[o].status; if (s === 'owed') bl.push(['owed', G.loop, t.name, 'Bad day due']); else if (solo) bl.push(['open', G.loop, t.name, `Bad day for ${dShort(o).slice(5)}`]); }
            if (x) bl.push([x.status, G[x.status], t.name, { done: 'Done', bad: 'Done on bad day', missed: 'Missed', owed: 'Owed', excused: 'Excused', todo: 'To do', planned: 'Planned' }[x.status]]);
          }
        }
        if (solo && bl.length) cls = bl[bl.length - 1][0];
        body = bl.map(b => `<span class="blk ${b[0]}">${b[1]}<span>${esc(solo ? b[3] : b[2])}</span></span>`).join('');
        words = bl.map(b => `${b[2]}: ${b[3]}`);
      } else {
        const ch = monthChips(d), max = ch.length > 5 ? 4 : 5;
        body = ch.slice(0, max).map(x => `<span class="chip ${x[0]}">${x[1]}<span>${esc(x[2])}</span></span>`).join('') + (ch.length > max ? `<span class="more">${ch.length - max} more</span>` : '');
        words = ch.map(x => x[2]);
      }
      grid += `<button class="cell ${cls} ${d === now ? 'today' : ''}" data-act="day" data-date="${d}" aria-label="${esc(dLong(d) + (HOL[d] ? ', ' + HOL[d] : '') + (finDay(d) ? ', finished day' : '') + '. ' + (words.join('. ') || 'Nothing here'))}"><span class="d"><b>${+d.slice(8)}</b>${HOL[d] ? `<small>${HOL[d]}</small>` : ''}${finDay(d) ? `<i class="fin" title="Finished day">${FLAG}</i>` : ''}</span>${body}</button>`;
    }
    if (noweek) continue;
    const wk = (ui.board ? shown : ts).filter(t => (t.type === 'weekly' ? c.week[t.id][mon] : t.type === 'habit' && c.habit[t.id].weeks[mon]));
    const info = t => { const w = t.type === 'habit' ? c.habit[t.id].weeks[mon] : c.week[t.id][mon]; return [w.status, `${t.name} ${t.type === 'habit' ? (w.goal === null ? w.n : `${w.n}/${w.goal}`) : `${w.checks.length}/${w.target}`}`]; };
    grid += `<div class="cell wk ${solo && wk.length ? info(wk[0])[0] : ''}">${wk.map(t => { const [k, txt] = info(t); const hb = t.type === 'habit' ? 'hb' : ''; return ui.board ? `<span class="blk ${k} ${hb}">${G[k]}<span>${esc(txt)}</span></span>` : `<span class="chip ${k === 'complete' ? 'done' : k === 'incomplete' ? 'missed' : k} ${hb}">${G[k]}<span>${esc(txt)}</span></span>`; }).join('')}</div>`;
  }
  let tools = '';
  if (ui.board) {
    const exc = n => (n ? `<span class="zero">${n} excused</span>` : '');
    const stat = t => {
      if (t.type === 'habit') {
        const k = c.habit[t.id], ws = Object.values(k.weeks).filter(w => w.last >= first && w.last <= last), a = ws.filter(w => w.status === 'met').length, b = ws.filter(w => w.status === 'over').length;
        const n = DATES.filter(d => d >= first && d <= last && d <= now && runsOn(t, d)).reduce((x, d) => x + tallyOn(t.id, d), 0);
        return `<span>${n ? cap(times(n)) : 'None'} in ${MO[m]}</span><span class="${a ? 'good' : 'zero'}">${plural(a, 'week')} within the goal</span><span class="${b ? 'lost' : 'zero'}">${b} over</span>`;
      }
      if (t.type === 'weekly') {
        const ws = WEEKS.filter(w => { const x = c.week[t.id][w]; return x && x.last >= first && x.last <= last; }).map(w => c.week[t.id][w]);
        const a = ws.filter(w => w.status === 'complete').length, b = ws.filter(w => w.status === 'incomplete').length;
        return `<span class="good">${plural(a, 'week')} complete</span><span class="${b ? 'lost' : 'zero'}">${b} incomplete</span>${exc(ws.filter(w => w.status === 'excused').length)}`;
      }
      const n = { done: 0, bad: 0, missed: 0, owed: 0, excused: 0 };
      for (const d in c.must[t.id].org) if (d >= first && d <= last) n[c.must[t.id].org[d].status]++;
      return `<span class="good">${n.done + n.bad} finished${n.bad ? ` (${n.bad} on a bad day)` : ''}</span><span class="${n.missed ? 'lost' : 'zero'}">${n.missed} missed</span>${n.owed ? `<span class="due">${n.owed} owed</span>` : ''}${exc(n.excused)}`;
    };
    tools = ts.length ? `<div class="toggles" role="group" aria-label="Goals to show">${ts.map(t => `<button class="tog ${t.type === 'habit' ? 'badzone' : ''}" data-act="tog" data-id="${esc(t.id)}" aria-pressed="${on(t)}">${ico(t.icon, 'sm')}${esc(t.name)}</button>`).join('')}<button class="link" data-act="togall" data-val="all">Show all</button><button class="link" data-act="togall" data-val="none">Clear</button></div>
      ${shown.length ? `<ul class="sumline">${shown.map(t => `<li><b>${esc(t.name)}</b>${stat(t)}</li>`).join('')}</ul>` : '<p class="empty">Pick a goal above to see its greens and reds.</p>'}` : '<p class="empty">No goals run this month yet.</p>';
  }
  return `<div class="bar"><h2>${MO[m]}</h2><div class="step" role="group" aria-label="What the month shows"><button data-act="board" data-val="0" aria-pressed="${!ui.board}">Plan</button><button data-act="board" data-val="1" aria-pressed="${ui.board}">Progress</button></div>${stepper('month', m > 0, m < 11)}</div>${tools}<div class="month ${ui.board ? 'board' : ''} ${solo ? 'solo' : ''} ${noweek ? 'noweek' : ''}">${grid}</div>`;
}

/* ---------- Goals ---------- */
const dayList = a => a.length === 7 ? 'Every day' : a.length ? (a.join() === '1,2,3,4,5' ? 'Monday to Friday' : a.map(x => WD[x - 1].slice(0, 3)).join(', ')) : 'When you schedule it';
function viewGoals() {
  const c = C(), now = clampDate(today());
  const ended = t => t.end && t.end < now, groups = [
    ['Weekly goals', mine().filter(t => t.type === 'weekly' && !ended(t))], ['Must-dos', mine().filter(t => t.type === 'must' && !ended(t))],
    ['One-offs', mine().filter(t => t.type === 'once').sort((a, b) => (a.date < b.date ? -1 : 1))], ['Stopped', mine().concat(habits()).filter(ended)]];
  groups.splice(3, 0, ['Bad habits', habits().filter(h => !ended(h))]);
  const row = t => {
    const r = t.revs[t.revs.length - 1];
    let rule, stat;
    if (t.type === 'habit') {
      const k = c.habit[t.id], ws = Object.values(k.weeks), a = ws.filter(w => w.status === 'met').length, b = ws.filter(w => w.status === 'over' && w.over).length;
      const g = k.goal !== null ? k.goal : k.blocks.length || r.base === null ? null : lowerGoal(r.base, r.cut);
      rule = `${g === null ? 'Goal set after two counted weeks' : `${k.blocks.length ? 'Goal now' : 'First goal'}: ${perWeek(g)}`}. ${cutWords(r.cut)}`;
      stat = a + b ? `<span class="good">${plural(a, 'week')} met</span>, <span class="${b ? 'lost' : 'zero'}">${b} over</span>` : '';
    } else if (t.type === 'weekly') {
      const ws = Object.values(c.week[t.id]), a = ws.filter(w => w.status === 'complete').length, b = ws.filter(w => w.status === 'incomplete').length;
      rule = `${plural(r.target, 'time')} a week${r.bad ? `. Bad day: ${r.bad}` : ''}`; stat = a + b ? `<span class="good">${plural(a, 'week')} complete</span>, <span class="lost">${b} incomplete</span>` : '';
      const e = ws.filter(w => w.status === 'excused').length; if (e) stat += `${stat ? ', ' : ''}<span class="zero">${e} excused</span>`;
    } else {
      const n = { done: 0, bad: 0, missed: 0, excused: 0 };
      for (const o of Object.values(c.must[t.id].org)) n[o.status]++;
      rule = t.type === 'once' ? dLong(t.date) : dayList(r.days) + (r.skipHol ? ', not on holidays' : '');
      if (r.bad) rule += `. Bad day: ${r.bad}`;
      const cb = comebacks(c.must[t.id], today());
      stat = n.done + n.bad + n.missed ? `<span class="good">${n.done + n.bad} finished</span>, <span class="${n.missed ? 'lost' : 'zero'}">${n.missed} missed</span>` : '';
      if (n.excused) stat += `${stat ? ', ' : ''}<span class="zero">${n.excused} excused</span>`;
      if (t.type === 'must' && cb.gaps.length) stat += `${stat ? '<br>' : ''}<span class="soft">Back after a miss in ${avgDays(cb.gaps)} on average</span>`;
      if (t.type === 'must' && cb.away > 1 && !ended(t)) stat += `${stat ? '<br>' : ''}<span class="due">Away for ${cb.away} days</span>`;
    }
    if (t.start > now && t.type !== 'once' && t.start > Y0) rule += `. Starts ${dShort(t.start)}`;
    if (t.end) rule += `. ${ended(t) ? 'Stopped' : 'Stops after'} ${dShort(t.end)}`;
    return `<li class="goal ${t.type === 'habit' ? 'badrow' : ''}">${ico(t.icon)}<div><div class="t">${esc(t.name)}</div>${t.note ? `<div class="soft">${esc(t.note)}</div>` : ''}</div><div class="rule">${esc(rule)}${stat ? `<div>${stat}</div>` : ''}</div>${r.reward ? amt(r.reward) : '<span class="amt soft">No coins</span>'}<button class="btn" data-act="edit" data-id="${esc(t.id)}" aria-label="Edit ${esc(t.name)}">Edit</button></li>`;
  };
  const any = mine().length + habits().length, L = state.letter;
  const halves = (clampDate(today()) >= '2027-06-01' ? ['H1', 'H2'] : ['H1'].concat(season(sid('H2')) ? 'H2' : [])).map(h => sid(h));
  const focusCard = id => {
    const x = season(id), H = half(id);
    return `<section class="card"><h3>${cap(ui.space)} focus for ${halfName(id)}</h3>${x ? `<p class="fgoal">${esc(x.goal)}</p>${track(id, x)}<ol class="miles">${H.months.slice(0, 5).map((ym, i) => `<li><b>${MO[+ym.slice(5) - 1]}</b><span class="${x.miles[i].text ? '' : 'soft'}">${esc(x.miles[i].text) || 'Not set'}</span></li>`).join('')}</ol><button class="btn" data-act="focus" data-id="${id}">Edit focus</button>` : `<p class="empty">One main ${ui.space} goal for six months, with a result you can check and a milestone for each month. It shows at the top of the Day page.</p><button class="btn main" data-act="focus" data-id="${id}">Choose your focus</button>`}</section>`;
  };
  const top = `<div class="pair">${halves.map(focusCard).join('')}${soloPro() ? '' : `<section class="card"><h3>Note to yourself</h3>${L.text ? `<p class="empty">Written. It comes up after a week or month with less than ${L.pct}% finished, and once about six weeks in. It stays until you acknowledge it.</p><button class="btn" data-act="letter">Read or edit</button>` : `<p class="empty">Write where you'll end up if nothing changes. The app shows it to you after a bad week or a bad month.</p><button class="btn main" data-act="letter">Write the note</button>`}</section>`}</div>`;
  return `${top}<div class="bar"><h2>${ui.space === 'personal' ? 'Personal' : 'Professional'} goals</h2><button class="btn badzone" data-act="newbad">New bad habit</button><button class="btn main" data-act="new">New goal</button></div>${any ? `<div class="stack">${groups.filter(g => g[1].length).map(g => `<section class="card ${g[0] === 'Bad habits' ? 'badzone' : ''}"><h3>${g[0]}</h3><ul>${g[1].map(row).join('')}</ul></section>`).join('')}</div>` : `<div class="card empty"><p>No ${ui.space} goals yet. A weekly goal is done on any day you like, such as practicing guitar 3 times a week. A must-do has fixed days and a lighter bad day version for when you miss it. A bad habit is something you count and cut down on.</p><button class="btn main" data-act="new">Create your first goal</button></div>`}`;
}

/* ---------- Report ---------- */
const span = (a, b) => `${MO[+a.slice(5, 7) - 1].slice(0, 3)} ${+a.slice(8)} to ${a.slice(5, 7) === b.slice(5, 7) ? '' : MO[+b.slice(5, 7) - 1].slice(0, 3) + ' '}${+b.slice(8)}`;
const avgDays = g => { const a = g.reduce((x, y) => x + y.days, 0) / g.length; return `${a.toFixed(1).replace('.0', '')} ${a === 1 ? 'day' : 'days'}`; };
const reportRange = () => {
  if (today() < Y0) return null;
  const hi = mondayOf(clampDate(today())), back = today() > Y1 ? hi : addDays(hi, -7);
  return { lo: WEEKS[0], hi, dflt: back >= WEEKS[0] ? back : hi };
};
const result = w => `<span class="res ${atLimit(w) ? 'full' : w.status}">${{ met: G.done, over: G.x }[w.status] || ''}${{ met: 'Goal met', over: `Over by ${w.n - w.goal}`, open: leftWords(w), count: 'Only counted' }[w.status]}</span>`;
function trend(h) {
  const k = C().habit[h.id], ws = Object.values(k.weeks).filter(w => !w.lead || w.n).slice(-12), max = Math.max(1, ...ws.map(w => Math.max(w.n, w.goal || 0))), at = v => `calc(${(v / max).toFixed(4)} * (100% - 8px))`, few = ws.length > 7;
  const w = ws[ws.length - 1], b = k.blocks[k.blocks.length - 1], cut = h.revs[h.revs.length - 1].cut;
  let now = 'Counting starts with your first mark.';
  if (h.end && h.end < today()) now = `Stopped on ${dLong(h.end)}.`;
  else if (w && w.goal !== null && b) now = `Goal now: ${perWeek(w.goal)}, until ${dLong(b.to)}. ` + (b.status === 'over' ? `This one went over, so it stays at ${b.next}.` : w.goal === 0 || !cut.value ? '' : `Stay within it both weeks and it drops to ${b.next}.`);
  else if (w) now = w.lead ? habitMsg(h, today()) : `Only counted until ${dLong(b.to)}. Then the first goal is your average, ${cut.value ? `minus ${cut.value}${cut.kind === 'p' ? '%' : ''}` : 'with no reduction'}.`;
  const has = x => ws.some(v => v.status === x);
  const row = x => `<tr><td>${span(x.from, x.to)}</td><td>${x.goal === null ? 'None' : x.goal}</td><td>${x.weeks.map(v => v.n).join(' and ')}</td><td>${x.status === 'met' ? `<span class="good">Met</span>, ${x.next < x.goal ? 'dropped to ' + x.next : 'stays at ' + x.next}` : x.status === 'over' ? `<span class="lost">Not met</span>, stays at ${x.next}` : x.status === 'open' ? 'Running' : x.avg !== undefined ? `Counted, average ${x.avg}` : 'Counted'}</td></tr>`;
  const list = [...k.blocks].reverse(), tbl = l => `<table class="blocks"><thead><tr><th scope="col">Two weeks</th><th scope="col">Goal</th><th scope="col">Times</th><th scope="col">Result</th></tr></thead><tbody>${l.map(row).join('')}</tbody></table>`;
  return `<section class="card trend"><div class="ttl"><div class="t h">${ico(h.icon)}${esc(h.name)}</div><p class="soft">${esc(now)}</p></div>
    <div><h3>Times per week</h3><div class="bars" role="img" aria-label="${esc(ws.map(v => `Week of ${dShort(v.mon)}: ${v.n}${v.goal === null ? '' : ', goal ' + v.goal}`).join('. '))}">${ws.map(v => `<div class="${v.status}" title="${esc(`${span(v.mon, v.last)}: ${times(v.n)}${v.goal === null ? ', only counted' : `, goal ${atMost(v.goal)}`}`)}"><i style="height:${at(v.n)}"></i>${v.goal === null ? '' : `<u style="bottom:${at(v.goal)}"></u>`}</div>`).join('')}</div>
      <div class="xax" aria-hidden="true">${ws.map((v, i) => `<span class="${v.status}"><b>${{ met: G.done, over: G.x }[v.status] || ''}${v.n}</b>${few && (ws.length - 1 - i) % 2 ? '' : `${MO[+v.mon.slice(5, 7) - 1].slice(0, 3)} ${+v.mon.slice(8)}`}</span>`).join('')}</div>
      <ul class="keys">${has('met') ? '<li><i style="background:var(--done)"></i>Within the goal</li>' : ''}${has('over') ? '<li><i style="background:#c2483a"></i>Over the goal</li>' : ''}${has('open') ? '<li><i style="background:#5d6a78"></i>This week so far</li>' : ''}${has('count') ? '<li><i style="background:#b9c1ca"></i>Only counted</li>' : ''}${ws.some(v => v.goal !== null) ? '<li><u></u>Goal</li>' : ''}</ul></div>
    <div><h3 style="margin-bottom:4px">Two-week goals</h3>${list.length ? tbl(list.slice(0, 6)) + (list.length > 6 ? `<details style="margin-top:8px"><summary class="link" style="cursor:pointer;display:inline-block">Older goals</summary>${tbl(list.slice(6))}</details>` : '') : `<p class="soft">The first two weeks start on ${dLong(k.first)}.</p>`}</div></section>`;
}
function comebackText(ym) {
  const gaps = mine().filter(t => t.type === 'must').flatMap(t => comebacks(C().must[t.id], today()).gaps), of = m => gaps.filter(g => g.from.slice(0, 7) === m);
  const a = of(ym), before = ym > '2027-01' ? `2027-${String(+ym.slice(5) - 1).padStart(2, '0')}` : null, b = before ? of(before) : [], mo = m => MO[+m.slice(5) - 1];
  if (!a.length && !b.length) return '';
  return `${a.length ? `After a miss in ${mo(ym)}, you came back in <b>${avgDays(a)}</b> on average.` : `No misses to come back from in ${mo(ym)}.`}${b.length ? ` In ${mo(before)} it was ${avgDays(b)}.` : ''}`;
}
function finText(mon) {
  const c = C(), n = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter(d => finDay(d)).length, cov = mine().filter(t => t.type === 'weekly' && c.week[t.id][mon] && c.week[t.id][mon].covered);
  return n ? `<b>${plural(n, 'finished day')}</b>${cov.length ? `, which covered what was missing on ${cov.map(t => esc(t.name)).join(' and ')}` : ''}.` : '';
}
function goalRows(mon) {
  const c = C(), sun = addDays(mon, 6), out = [];
  const must = (t, m) => { const n = { done: 0, bad: 0, missed: 0, owed: 0, excused: 0 }; for (let i = 0; i < 7; i++) { const x = c.must[t.id].org[addDays(m, i)]; if (x && n[x.status] !== undefined) n[x.status]++; } n.tot = n.done + n.bad + n.missed + n.owed; return n; };
  for (const t of mine()) {
    const got = c.lines.filter(l => l.id === t.id && l.date >= mon && l.date <= sun).reduce((a, l) => a + l.silver, 0);
    if (t.type === 'weekly') {
      const w = c.week[t.id][mon], p = c.week[t.id][addDays(mon, -7)]; if (!w) continue;
      out.push([t, `${w.checks.length} of ${w.target}`, p ? `${p.checks.length} of ${p.target}` : '', w.status === 'complete' ? ['met', (w.early ? 'Finished early' : 'Complete') + onBad(w)] : w.status === 'excused' ? ['excused', 'Excused'] : w.status === 'incomplete' ? ['over', `${w.target - w.checks.length} short`] : ['open', `${w.target - w.checks.length} to go`], got]);
    } else {
      const n = must(t, mon), p = must(t, addDays(mon, -7)); if (!n.tot && !n.excused) continue;
      out.push([t, n.tot ? `${n.done + n.bad} of ${n.tot}` : 'Excused', p.tot ? `${p.done + p.bad} of ${p.tot}` : '', !n.tot ? ['excused', `${n.excused} excused`] : n.missed ? ['over', `${n.missed} missed`] : n.owed ? ['full', 'Bad day still open'] : ['met', (n.bad ? `All done, ${n.bad} on a bad day` : 'All done') + (n.excused ? `, ${n.excused} excused` : '')], got]);
    }
  }
  return out;
}
function habitTable(mon, live) {
  const c = C(), rows = habits().map(h => [h, c.habit[h.id].weeks[mon], c.habit[h.id].weeks[addDays(mon, -7)]]).filter(x => x[1]);
  if (!rows.length) return '';
  const goals = rows.filter(x => x[1].goal !== null), met = goals.filter(x => x[1].status === 'met').length;
  const coins = rows.reduce((a, [h, w]) => a + c.lines.filter(l => l.id === h.id && l.date >= mon && l.date <= w.last).reduce((x, l) => x + l.silver, 0), 0);
  const change = (n, p) => { if (!p) return '<span class="soft">First week</span>'; const d = n - p.n; return d ? `<span class="${d < 0 ? 'good' : 'lost'}">${d < 0 ? '−' : '+'}${Math.abs(d)}${p.n ? ` (${d < 0 ? '−' : '+'}${Math.round(Math.abs(d) / p.n * 100)}%)` : ''}</span>` : '<span class="soft">Same</span>'; };
  return `<section class="card badzone" style="overflow-x:auto"><h3>Bad habits: ${live ? 'so far this week' : goals.length ? `${met} of ${plural(goals.length, 'goal')} met${coins ? ', which earned you' : ''} ${coins ? amt(coins) : ''}` : 'only counted this week'}</h3>
    <table class="rep"><thead><tr><th scope="col">Bad habit</th><th scope="col">Times</th><th scope="col">Week before</th><th scope="col">Change</th><th scope="col">Goal</th><th scope="col">Result</th></tr></thead><tbody>${rows.map(([h, w, p]) => `<tr><th scope="row"><div class="name">${ico(h.icon)}<span>${esc(h.name)}</span></div></th><td><span class="big">${w.n}</span></td><td>${p ? p.n : '<span class="soft">None yet</span>'}</td><td>${live && !w.over ? '<span class="soft">Week not over</span>' : change(w.n, p)}</td><td>${w.goal === null ? '<span class="soft">No goal</span>' : cap(atMost(w.goal))}</td><td>${result(w)}</td></tr>`).join('')}</tbody></table></section>`;
}
const momentsOf = id => Object.entries(state.moments).filter(([d, m]) => m.text && d >= HALF[id].from && d <= HALF[id].to).sort((a, b) => (a[0] < b[0] ? -1 : 1));
function momentsCard() {
  if (soloPro()) return '';
  const rows = ['H1', 'H2'].filter(id => HALF[id].from <= today()).map(id => {
    const n = momentsOf(id).length, open = HALF[id].to < today();
    return `<li><span><b>${halfName(id)}</b><br><span class="soft">${n ? plural(n, 'moment') + ' saved' : 'None saved'}${open || !n ? '' : `. They come back on ${id === 'H1' ? 'July 1' : 'January 1'}`}</span></span>${n && (open || demo) ? `<button class="btn" data-act="moments" data-id="${id}">${open ? 'Read them' : 'Read them early, demo only'}</button>` : ''}</li>`;
  });
  return rows.length ? `<section class="card"><h3>Good moments</h3><ul class="lines">${rows.join('')}</ul></section>` : '';
}
function viewReport() {
  const rg = reportRange(), title = '<h2>Weekly report</h2>';
  if (!rg) return `<div class="bar">${title}</div><div class="card empty"><p>The first weekly report is ready on Monday, January 4. It shows what you finished, how your bad habits went and two questions for you.</p></div>`;
  const mon = ui.rep && ui.rep >= rg.lo && ui.rep <= rg.hi ? ui.rep : rg.dflt, live = mon === rg.hi && today() <= Y1, last = minS(addDays(mon, 6), Y1), c = C();
  const rows = goalRows(mon), u = finished(c, maxS(mon, Y0), last, ui.space), coins = rows.reduce((a, x) => a + x[4], 0), back = [finText(mon), comebackText(last.slice(0, 7))].filter(Boolean).join('<br>');
  const key = `${ui.space}|${mon}`, rv = state.reviews[key] || { way: '', change: '' }, was = state.reviews[`${ui.space}|${addDays(mon, -7)}`];
  return `<div class="bar">${title}<div class="step"><button data-act="rep" data-val="${addDays(mon, -7)}" aria-label="Previous week" ${mon > rg.lo ? '' : 'disabled'}>‹</button><button data-act="rep" data-val="" title="Go to the latest report">${live ? 'This week, ' : ''}${span(maxS(mon, Y0), last)}</button><button data-act="rep" data-val="${addDays(mon, 7)}" aria-label="Next week" ${mon < rg.hi ? '' : 'disabled'}>›</button></div></div>
  <div class="stack"><section class="card" style="overflow-x:auto"><h3>${rows.length ? `Goals: ${live ? 'so far this week' : u.tot ? `${u.fin} of ${u.tot} finished, ${Math.round(u.fin / u.tot * 100)}%` : 'nothing settled yet'}${coins ? `, ${live ? 'earned' : 'which earned you'} ${amt(coins)}` : ''}` : 'Goals'}</h3>
    ${rows.length ? `<table class="rep"><thead><tr><th scope="col">Goal</th><th scope="col">Finished</th><th scope="col">Week before</th><th scope="col">Result</th><th scope="col">Earned</th></tr></thead><tbody>${rows.map(([t, a, b, [k, w], got]) => `<tr><th scope="row"><div class="name">${ico(t.icon)}<span>${esc(t.name)}</span></div></th><td><span class="big">${a}</span></td><td>${b || '<span class="soft">None yet</span>'}</td><td><span class="res ${k}">${{ met: G.done, over: G.x, excused: G.excused }[k] || ''}${w}</span></td><td>${got ? amt(got) : '<span class="soft">Nothing</span>'}</td></tr>`).join('')}</tbody></table>` : `<p class="empty">No ${ui.space} goals ran that week.</p>`}${back ? `<p class="backline">${back}</p>` : ''}</section>
  <section class="card"><h3>Look back</h3><form data-form="review" data-date="${key}" data-keep="1">${was && was.change ? `<p class="quote"><b>The week before, you wanted to change:</b> ${esc(was.change)}</p>` : ''}<div class="halves"><label class="f"><span>What got in the way?</span><textarea name="way" rows="3" maxlength="1000">${esc(rv.way)}</textarea></label><label class="f"><span>What are you going to change next week?</span><textarea name="change" rows="3" maxlength="1000">${esc(rv.change)}</textarea></label></div><p class="err" role="alert"></p><button class="btn main">Save answers</button></form></section>
  ${habitTable(mon, live)}${habits().filter(h => h.start <= today()).map(h => trend(h).replace('class="card trend"', 'class="card trend badzone"')).join('')}${momentsCard()}</div>`;
}

/* ---------- Shop ---------- */
const STARTERS = [['Soda pop', 'soda'], ['Cinema', 'cinema'], ['Restaurant', 'plate']];
function viewShop() {
  const items = state.shop.filter(s => !s.deleted), bal = C().balance, buys = state.buys.filter(b => !b.deleted).sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1));
  const free = STARTERS.filter(s => !items.some(i => i.icon === s[1]));
  return `<div class="bar"><h2>Shop</h2><button class="btn main" data-act="newitem">New item</button></div><div class="two"><div>
    ${items.length ? `<ul class="shelf">${items.map(i => `<li class="item ${i.price >= 10000 ? 'p' : i.price >= 100 ? 'g' : ''}" data-item="${esc(i.id)}">${ico(i.icon)}<div class="t">${esc(i.name)}</div>${amt(i.price)}<button class="btn ${bal >= i.price ? 'main' : ''}" data-act="buy" data-id="${esc(i.id)}" ${bal >= i.price ? '' : 'disabled'} aria-label="Buy ${esc(i.name)}">${bal >= i.price ? 'Buy' : `${esc(say(i.price - Math.max(0, bal)))} to go`}</button><button class="link" data-act="edititem" data-id="${esc(i.id)}" aria-label="Edit ${esc(i.name)}">Edit</button></li>`).join('')}</ul>` : `<p class="empty">The shop is empty. Put your treats here and set what each one costs.</p>`}
    ${items.length < 3 && free.length ? `<div class="starters" >${free.map(s => `<button data-act="newitem" data-val="${s[1]}">${ico(s[1])}Add ${s[0].toLowerCase()}</button>`).join('')}</div>` : ''}
    </div><aside class="card"><div class="h" style="margin-bottom:10px">Bought</div>${buys.length ? `<ul class="hist">${buys.slice(0, 40).map(b => `<li>${ico(b.icon, 'sm')}<div>${esc(b.name)}<small>${dShort(b.date)}</small></div>${amt(b.price)}<button class="link" data-act="refund" data-id="${esc(b.id)}" aria-label="Undo buying ${esc(b.name)}">Undo</button></li>`).join('')}</ul>` : '<p class="soft">Nothing bought yet.</p>'}</aside></div>`;
}

/* ---------- Settings ---------- */
function viewSettings() {
  const n = state.settings.names, last = ui.lastExport;
  return `<div class="bar"><h2>Settings</h2></div><div class="set">${syncCard()}${phoneCard()}
  <section class="card"><h3>Backup file</h3><p>${connected() ? 'Dropbox already keeps your devices in step. A file is an extra copy to keep.' : 'Your data stays in this browser, on this device. Export a file to keep a copy or to move it to another one.'} Importing merges, so check-offs from both are kept.</p>
    <div class="foot"><button class="btn ${connected() ? '' : 'main'}" data-act="export" data-val="all">Export everything</button>${soloPro() ? '' : '<button class="btn" data-act="export" data-val="professional">Export professional only</button><button class="btn" data-act="export" data-val="personal">Export personal only</button>'}<button class="btn" data-act="import">Import a file</button></div>
    <p class="hint">A one-sided export leaves out the other side's goals, bad habits and check-offs and sends only their coin total, so your purse stays right. The shop and purchases always go along. Your good moments, plans to look forward to and note to yourself never go in a professional export.</p>
    <p class="hint">${last ? `Last export: ${new Date(last).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'No export made from this device yet.'}</p></section>
  <section class="card"><h3>Coin names</h3><form data-form="names"><div class="trio">${[['p', 'Worth 100 of the next'], ['g', 'Worth 100 of the next'], ['s', 'Smallest coin']].map(([k, h]) => `<label class="f"><span style="display:flex;align-items:center;gap:7px"><svg width="28" height="28" aria-hidden="true"><use href="#coin-${k}"/></svg>${h}</span><input type="text" name="${k}" maxlength="20" value="${esc(n[k])}"></label>`).join('')}</div><button class="btn">Save names</button></form></section>
  <section class="card"><h3>Moving a bad day to Monday</h3><p>The button to move a bad day version appears only in this case:</p><div class="pick">${[['due', 'The bad day falls on a Friday'], ['missed', 'The must-do was missed on a Friday']].map(([v, l]) => `<label><input type="radio" name="pp" data-change="postpone" value="${v}" ${state.settings.postpone === v ? 'checked' : ''}><span class="o">${l}</span></label>`).join('')}</div></section>
  ${demo ? '' : `<section class="card"><h3>How it all works</h3><p>Every rule, why it is there, the coin table and the holidays are in the guide. It also has a demo you can play with.</p><button class="btn" data-act="view" data-val="guide">Open the guide</button></section>
  <section class="card"><h3>Start over</h3><p>Erases every goal, bad habit, check-off, coin and shop item from this browser. Export a file first if you may want them back.</p><button class="btn danger" data-act="erase">Erase everything</button></section>`}</div>`;
}

/* ---------- Notes above the page ---------- */
function notes() {
  const t = today(); let h = '';
  if (demo) h += `<div class="note demo"><p><b>Demo: ${dLong(t)}.</b> These goals are made up and nothing here is saved.</p><button class="btn" data-act="demoday" data-val="-1" ${t <= Y0 ? 'disabled' : ''}>Previous day</button><button class="btn" data-act="demoday" data-val="1" ${t >= Y1 ? 'disabled' : ''}>Next day</button><button class="btn" data-act="demoday" data-val="${8 - wd(t)}" ${addDays(t, 8 - wd(t)) > Y1 ? 'disabled' : ''}>Next Monday</button><button class="btn" data-act="leave">Leave the demo</button></div>`;
  else {
    if (!storageOk) h += '<div class="note bad"><p><b>This browser is not saving your data.</b> Open it in Chrome or Edge, outside a private window. Export before you close this page.</p></div>';
    if (broken) h += '<div class="note bad"><p><b>The saved data could not be read, so the app started empty.</b> Import your last export to get it back.</p></div>';
    const left = diffDays(t, Y0), noFocus = SIDES().filter(sp => !season(sid('H1', sp)));
    if (left > 0 && !flag('ack|start|2027')) h += `<div class="note"><p><b>Check-offs open on Friday, January 1, ${left === 1 ? 'tomorrow' : `in ${left} days`}.</b> Set up your goals and shop now${noFocus.length || (!state.letter.text && !soloPro()) ? `, along with ${[noFocus.length === 2 ? 'a focus for each side' : noFocus.length ? `your ${noFocus[0]} focus` : '', state.letter.text || soloPro() ? '' : 'the note to yourself'].filter(Boolean).join(' and ')} on the Goals page` : ''}. The guide explains how it all works, and the demo shows how it plays.</p>${ui.view === 'guide' ? '' : '<button class="btn main" data-act="view" data-val="guide">Read the guide</button>'}<button class="btn" data-act="demo">Open the demo</button><button class="btn" data-act="gotit">Got it</button></div>`;
    if (t > Y1) h += '<div class="note"><p><b>2027 is over.</b> You can still fix past days, spend coins and export your data.</p></div>';
    const days = ui.dirtySince ? Math.floor((Date.now() - ui.dirtySince) / DAY) : 0;
    if (days >= 7 && Date.now() > ui.snooze) h += `<div class="note"><p><b>${days} days of changes exist only in this browser.</b> Export a file to keep a copy.</p><button class="btn main" data-act="export" data-val="all">Export everything</button><button class="btn" data-act="snooze">Remind me tomorrow</button></div>`;
  }
  for (const id of ['H1', 'H2']) if (HALF[id].to < t && momentsOf(id).length && !flag('ack|moments|' + id)) h += `<div class="note"><p><b>Your ${plural(momentsOf(id).length, 'good moment')} from ${halfName(id)} ${momentsOf(id).length === 1 ? 'is' : 'are'} ready.</b> Read them all in one go, with their dates.</p><button class="btn main" data-act="moments" data-id="${id}">Read them</button></div>`;
  return h + wakeUp() + (ui.view === 'day' ? focusBand() : '') + (['day', 'week', 'month'].includes(ui.view) ? checkIn() : '');
}
/* The note to yourself. Three clicks to put it away. */
function wakeUp() {
  const why = roughPatch(state, C()); if (!why.length) return '';
  const key = why.map(x => x.kind + x.at).join(), n = ui.ack && ui.ack.key === key ? ui.ack.n : 0, both = new Set(live().map(t => t.space)).size > 1 ? ', both sides together' : '', words = why.map(x => (x.kind === 'week' ? `${addDays(x.last, 1) === mondayOf(today()) ? `Last week, ${span(x.at, x.last)},` : `In the week of ${span(x.at, x.last)}`} you finished ${x.fin} of ${x.tot}${both}.` : x.kind === 'month' ? `In ${MO[+x.at.slice(5) - 1]} you finished ${x.fin} of ${x.tot}${both}.` : "You're about six weeks in. This is when it gets boring, and that doesn't mean something is wrong."));
  return `<section class="wake" aria-label="Note to yourself"><p class="why">${words.join(' ')}</p><p class="letter">${esc(state.letter.text)}</p><div class="ack"><button class="btn" data-act="ack" data-val="${esc(key)}">I acknowledge</button><span class="three" role="img" aria-label="${n} of 3">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></div></section>`;
}
/* Monday check-in: look back, plan something nice, and on the month's first Monday a first time too.
   Each part stays for the week (or the month) until it is done or skipped. */
function checkIn() {
  const t = today(); if (t < WEEKS[1] || t > Y1) return '';
  const wk = mondayOf(t), sun = minS(addDays(wk, 6), Y1), prev = addDays(wk, -7), ym = t.slice(0, 7), fm = firstMonday(ym), c = C(), sp = ui.space, parts = [];
  const u = finished(c, maxS(prev, Y0), addDays(prev, 6), sp), hs = habits().map(x => c.habit[x.id].weeks[prev]).filter(w => w && !w.lead), goals = hs.filter(w => w.goal !== null), met = goals.filter(w => w.status === 'met'), pay = met.reduce((a, w) => a + w.reward, 0);
  const rv = state.reviews[`${sp}|${prev}`], was = state.reviews[`${sp}|${addDays(prev, -7)}`], skip = k => `<button type="button" class="link" data-act="skip" data-val="${k}">Skip</button>`;
  if ((u.tot || hs.length) && !(rv && (rv.way || rv.change)) && !flag(`skip|review|${sp}|${prev}`)) {
    const facts = [u.tot ? `${u.fin} of ${u.tot} finished.` : '', goals.length ? `${met.length} of ${plural(goals.length, 'bad-habit goal')} met${pay ? `, which earned you ${say(pay)}` : ''}.` : hs.length ? 'Your bad habits were only counted.' : ''].filter(Boolean).join(' ');
    parts.push(`<li><div><b>Look back at last week</b><p>${facts}${was && was.change ? ` You wanted to change: ${esc(was.change)}` : ''}</p></div><div class="do"><button class="btn main" data-act="view" data-val="report">Open the report</button>${skip(`review|${sp}|${prev}`)}</div></li>`);
  }
  const week = joysIn(wk, sun);
  if (soloPro()) return parts.length ? `<section class="card checkin"><h3>${t === wk ? 'Monday check-in' : 'Still open from Monday'}</h3><ul>${parts.join('')}</ul></section>` : '';
  if (!(wk === fm ? week.some(j => j.kind === 'week') : week.length) && !flag('skip|fun|' + wk)) {
    const days = []; for (let d = t; d <= sun; d = addDays(d, 1)) days.push(d);
    parts.push(`<li><div><b>Something to look forward to this week</b><p>Free, no coins needed. Dinner with a friend, a movie, the beach.</p></div><form class="do" data-form="joy" data-kind="week" data-date="fun" data-keep="1"><input type="text" name="name" maxlength="80" aria-label="What are you looking forward to?" placeholder="What is it?" autocomplete="off"><select name="date" aria-label="Day">${days.map(d => `<option value="${d}" ${d === days[Math.max(0, days.length - 2)] ? 'selected' : ''}>${WD[wd(d) - 1]}</option>`).join('')}</select><button class="btn main">Plan it</button>${skip('fun|' + wk)}</form></li>`);
  }
  if (t >= fm && !joysIn(ym + '-01', monthEnd(ym)).some(j => j.kind === 'first') && !flag('skip|first|' + ym)) parts.push(`<li><div><b>A first time in ${MO[+ym.slice(5) - 1]}</b><p>One thing you've never done before. It doesn't have to go well.</p></div><form class="do" data-form="joy" data-kind="first" data-date="first" data-keep="1"><input type="text" name="name" maxlength="80" aria-label="What will you do for the first time?" placeholder="What is it?" autocomplete="off"><input type="date" name="date" aria-label="Day" min="${t}" max="${monthEnd(ym)}" value="${t.slice(0, 8) + (wd(monthEnd(ym)) === 7 ? monthEnd(ym).slice(8) : maxS(t, addDays(mondayOf(monthEnd(ym)), -2)).slice(8))}"><button class="btn main">Plan it</button>${skip('first|' + ym)}</form></li>`);
  return parts.length ? `<section class="card checkin"><h3>${t === wk ? 'Monday check-in' : 'Still open from Monday'}</h3><ul>${parts.join('')}</ul></section>` : '';
}

/* ---------- Dialogs ---------- */
let dlg = null, fxTop = false;
const closeBtn = `<button class="x" data-act="close" aria-label="Close">${G.x}</button>`;
function openDlg(kind, data, html, wide) {
  dlg = { kind, ...data }; const el = $('#dlg');
  el.classList.toggle('wide', !!wide); el.classList.toggle('badzone', kind === 'habit'); $('#dlgc').innerHTML = html;
  if (!el.open) { el.showModal(); fxTop = false; }
  el.scrollTop = 0;
}
function closeDlg() { const el = $('#dlg'); if (el.open) el.close(); dlg = null; fxTop = false; }
const dayDlg = d => `<div class="dh"><h2 id="dlgt">${dLong(d)}</h2>${closeBtn}</div><div class="db">${HOL[d] ? `<p class="holname" style="margin-bottom:12px">${HOL[d]}, national holiday</p>` : ''}${dayPanel(d)}</div>`;
function confirmDlg(title, body, yes, fn, danger = true, no = 'Keep it') {
  openDlg('confirm', { fn }, `<div class="dh"><h2 id="dlgt">${esc(title)}</h2></div><div class="db"><p style="margin-bottom:18px">${esc(body)}</p><div class="foot"><button class="btn ${danger ? 'danger' : 'main'}" data-act="yes">${esc(yes)}</button><button class="btn" data-act="close">${no}</button></div></div>`);
}
/* A gentle reminder, never a block: three weekly goals or must-dos per side, plus the focus.
   Bad habits and one-offs don't count, and neither do goals that end before the new one starts. */
const ENOUGH = 3;
const running = (space, from) => live().filter(t => t.type !== 'once' && t.space === space && (t.end || Y1) >= from).length;
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const manyWords = (n, space) => `This would be your ${nth(n + 1)} ${space} goal at the same time. Three plus your focus is easier to keep.`;
function iconPick(set, cur) {
  const own = cur && !ICONS[cur];
  return `<div class="pick icons">${set.map(i => `<label title="${ICONS[i][0]}"><input type="radio" name="icon" value="${i}" ${cur === i ? 'checked' : ''} aria-label="${ICONS[i][0]}"><span class="o">${ico(i)}</span></label>`).join('')}<label class="emoji"><span class="sr">Or your own emoji</span><input type="text" name="emoji" maxlength="8" placeholder="Or an emoji" value="${own ? esc(cur) : ''}"></label></div>`;
}
const readIcon = (f, dflt) => f.elements.emoji.value.trim() || (f.querySelector('input[name=icon]:checked') || {}).value || dflt;

const sideField = space => `<fieldset class="f" ${soloPro() ? 'hidden' : ''}><legend>Side</legend><div class="pick">${['personal', 'professional'].map(v => `<label><input type="radio" name="space" value="${v}" ${space === v ? 'checked' : ''}><span class="o">${cap(v)}</span></label>`).join('')}</div></fieldset>`;
function taskDlg(t) {
  const isNew = !t, r = t ? t.revs[t.revs.length - 1] : { reward: 0, target: 3, days: [], bad: '', skipHol: ui.space === 'professional' };
  const type = t ? t.type : 'weekly', space = t ? t.space : ui.space, now = clampDate(today()), begun = t && t.start <= today() && today() >= Y0;
  const ended = t && t.end && t.end < now;
  const kinds = isNew ? `<fieldset class="f"><legend>What kind of goal?</legend><div class="pick kinds"><label><input type="radio" name="type" value="weekly" checked><span class="o">Weekly goal<em>A number of times a week, on any day</em></span></label><label><input type="radio" name="type" value="must"><span class="o">Must-do<em>On set days, with a bad day version if you miss it</em></span></label></div></fieldset>` : `<input type="hidden" name="type" value="${type}">`;
  openDlg('task', { id: t && t.id }, `<div class="dh"><h2 id="dlgt">${isNew ? 'New goal' : 'Edit ' + esc(t.name)}</h2>${closeBtn}</div><div class="db"><form data-form="task" novalidate>${kinds}
    <label class="f"><span>Name</span><input type="text" name="name" maxlength="60" value="${t ? esc(t.name) : ''}" autocomplete="off"></label>
    <label class="f"><span>Description (optional)</span><textarea name="note" rows="2" maxlength="400">${t ? esc(t.note) : ''}</textarea></label>
    <fieldset class="f"><legend>Icon</legend>${iconPick(TASK_ICONS, t ? t.icon : 'star')}</fieldset>
    ${sideField(space)}
    <fieldset class="f" data-for="weekly"><legend>Times a week</legend><div class="pick">${[1, 2, 3, 4, 5, 6, 7].map(n => `<label><input type="radio" name="target" value="${n}" ${r.target === n ? 'checked' : ''}><span class="o">${n}</span></label>`).join('')}</div></fieldset>
    <fieldset class="f" data-for="must"><legend>Which days?</legend><div class="pick">${WD.map((w, i) => `<label><input type="checkbox" name="days" value="${i + 1}" ${r.days.includes(i + 1) ? 'checked' : ''} aria-label="${w}"><span class="o">${w.slice(0, 3)}</span></label>`).join('')}</div><small>Pick none to place it by hand, by clicking days on the calendar.</small></fieldset>
    <label class="check" data-for="must"><input type="checkbox" name="skipHol" ${r.skipHol ? 'checked' : ''}><span>Not on national holidays</span></label>
    ${type === 'once' ? `<label class="f"><span>Day</span><input type="date" name="date" min="${minS(t.date, now)}" max="${Y1}" value="${t.date}"></label>` : ''}
    <label class="f"><span>Bad day version (optional)</span><input type="text" name="bad" maxlength="160" value="${esc(r.bad)}" placeholder="Something lighter, such as: read 10 pages" autocomplete="off"><small data-for="weekly">For a rough day. It counts as one of the week's times and pays 35%.</small><small data-for="must once">Done on the day itself, it pays 35%. After a miss, it is due the next day and pays 10%. Leave it empty and a miss counts as a loss right away.</small></label>
    <fieldset class="f"><legend>Pays each time</legend>${money('pay', r.reward)}</fieldset>
    ${type !== 'once' ? `<label class="f" ${begun ? 'hidden' : ''}><span>Starts on</span><input type="date" name="start" min="${now}" max="${Y1}" value="${t ? t.start : now}"></label>` : ''}
    <ul class="pay" id="paybox"></ul>
    ${begun && type !== 'once' && !ended ? `<p class="hint" style="margin:0 0 14px">${type === 'weekly' ? 'Changes to pay and target apply from this week. Past weeks keep what they had.' : 'Changes to pay and days apply from today. Past days keep what they had.'}</p>` : ''}
    <p class="err" role="alert"></p>
    <div id="many" class="many" role="alert" hidden></div><div class="foot end"><button class="btn main">${isNew ? 'Create goal' : 'Save changes'}</button>${isNew ? '' : `${type !== 'once' && begun && !t.end ? `<button type="button" class="btn" data-act="stop" data-id="${esc(t.id)}">${type === 'weekly' ? 'Stop after this week' : 'Stop from today'}</button>` : ''}${ended ? `<button type="button" class="btn" data-act="again" data-id="${esc(t.id)}">Start again</button>` : ''}<button type="button" class="btn danger push" data-act="del" data-id="${esc(t.id)}">Delete</button>`}</div>
  </form></div>`);
  syncTask();
}
function syncTask() {
  const f = $('form[data-form=task]'); if (!f) return;
  const type = f.elements.type.value;
  $$('[data-for]', f).forEach(e => { e.hidden = !e.dataset.for.split(' ').includes(type); });
  const p = readMoney(f, 'pay'), box = $('#paybox'), n = +(f.elements.target.value || 1), light = !!f.elements.bad.value.trim();
  const li = (a, v) => `<li><span>${a}</span>${amt(v)}</li>`;
  if (!p) { box.innerHTML = '<li class="soft">Set the pay to see what each result is worth.</li>'; return; }
  box.innerHTML = type === 'weekly'
    ? li(`${plural(n, 'time')} in the week`, p * n) + (light ? li('Each bad day version', samePay(p)) : '') + (n < 7 ? li('Finished before Sunday', p * n + earlyBonus(p * n)) + li('Each extra after that', extraPay(p)) : '<li class="soft">Every day is needed, so there is no early bonus and there are no extras.</li>')
    : li('Done on its day', p) + (light ? li('Bad day version, on the day', samePay(p)) + li('Bad day version, the day after', badPay(p)) : '');
}
function habitDlg(h) {
  const r = h ? h.revs[h.revs.length - 1] : { reward: 0, cut: { kind: 'n', value: 1 }, base: null }, space = h ? h.space : ui.space, now = clampDate(today()), begun = h && h.start <= today() && today() >= Y0, ended = h && h.end && h.end < now;
  const goal = begun ? C().habit[h.id].goal : null;
  openDlg('habit', { id: h && h.id, goal, begun }, `<div class="dh"><h2 id="dlgt">${h ? 'Edit ' + esc(h.name) : 'New bad habit'}</h2>${closeBtn}</div><div class="db"><form data-form="habit" novalidate>
    <label class="f"><span>Name</span><input type="text" name="name" maxlength="60" value="${h ? esc(h.name) : ''}" autocomplete="off"></label>
    <label class="f"><span>Description (optional)</span><textarea name="note" rows="2" maxlength="400">${h ? esc(h.note) : ''}</textarea></label>
    <fieldset class="f"><legend>Icon</legend>${iconPick(BAD_ICONS, h ? h.icon : 'down')}</fieldset>
    ${sideField(space)}
    ${begun ? `<label class="f"><span>Weekly goal now</span><input type="number" name="goal" min="0" max="9999" inputmode="numeric" style="width:110px" value="${goal === null ? '' : goal}"><small>${goal === null ? 'Still counting. Leave it empty and the goal comes from your average, or set one yourself from this week.' : 'The most times a week you want to allow. A change applies from this week.'}</small></label>`
      : `<label class="f"><span>How many times a week do you do it now?</span><input type="number" name="base" min="0" max="9999" inputmode="numeric" style="width:110px" value="${r.base === null ? '' : r.base}"><small>Not sure? Leave it empty. The first two weeks are only counted, and your average sets the first goal.</small></label>`}
    <fieldset class="f"><legend>Every two weeks, cut the goal by</legend><div class="cut"><input type="number" name="cut" min="0" max="9999" inputmode="numeric" aria-label="How much" value="${r.cut.value}"><div class="pick"><label><input type="radio" name="ckind" value="n" ${r.cut.kind === 'n' ? 'checked' : ''}><span class="o">times</span></label><label><input type="radio" name="ckind" value="p" ${r.cut.kind === 'p' ? 'checked' : ''}><span class="o">percent</span></label></div></div><small>It only drops after two weeks within the goal. Use 0 to keep the goal where it is.</small></fieldset>
    <fieldset class="f"><legend>Pays for each week within the goal</legend>${money('pay', r.reward)}<small>Leave it empty for no coins.</small></fieldset>
    <label class="f" ${begun ? 'hidden' : ''}><span>Starts on</span><input type="date" name="start" min="${now}" max="${Y1}" value="${h ? h.start : now}"></label>
    <ul class="pay" id="paybox"></ul><p class="err" role="alert"></p>
    <div class="foot"><button class="btn main">${h ? 'Save changes' : 'Add bad habit'}</button>${h ? `${begun && !h.end ? `<button type="button" class="btn" data-act="stop" data-id="${esc(h.id)}">Stop after this week</button>` : ''}${ended ? `<button type="button" class="btn" data-act="again" data-id="${esc(h.id)}">Start again</button>` : ''}<button type="button" class="btn danger push" data-act="del" data-id="${esc(h.id)}">Delete</button>` : ''}</div>
  </form></div>`);
  syncHabit();
}
const whole = v => (v.trim() === '' ? null : Math.max(0, Math.min(9999, Math.floor(+v) || 0)));
function syncHabit() {
  const f = $('form[data-form=habit]'); if (!f) return;
  const v = f.elements, cut = { kind: $('input[name=ckind]:checked', f).value, value: whole(v.cut.value) || 0 }, li = (a, b) => `<li><span>${a}</span><b>${b}</b></li>`;
  const src = whole((v.goal || v.base).value), out = [];
  if (cut.kind === 'p') cut.value = Math.min(100, cut.value);
  const start = v.start ? v.start.value : '', first = isDate(start) && wd(start) !== 1 ? addDays(mondayOf(start), 7) : start;
  if (src === null) out.push(li(dlg.begun ? 'Until the count is done' : 'Weeks 1 and 2', 'Only counted'), li('Next two weeks', cut.value ? `Your average minus ${cut.value}${cut.kind === 'p' ? '%' : ''}` : 'Your average'));
  else {
    let g = dlg.begun ? src : lowerGoal(src, cut);
    for (let i = 0; i < 3; i++) { out.push(li(dlg.begun ? ['Now', 'Then', 'Then'][i] : `Weeks ${i * 2 + 1} and ${i * 2 + 2}`, cap(perWeek(g)))); g = lowerGoal(g, cut); }
  }
  if (!dlg.begun && isDate(first) && first !== start) out.push(`<li class="soft">Week 1 starts on ${dLong(first)}. Marks before that are only counted.</li>`);
  $('#paybox').innerHTML = out.join('');
}
function itemDlg(i, preset) {
  const s = STARTERS.find(x => x[1] === preset);
  openDlg('item', { id: i && i.id }, `<div class="dh"><h2 id="dlgt">${i ? 'Edit ' + esc(i.name) : 'New shop item'}</h2>${closeBtn}</div><div class="db"><form data-form="item" novalidate>
    <label class="f"><span>Name</span><input type="text" name="name" maxlength="60" value="${esc(i ? i.name : s ? s[0] : '')}" autocomplete="off"></label>
    <fieldset class="f"><legend>Icon</legend>${iconPick(SHOP_ICONS, i ? i.icon : preset || 'gift')}</fieldset>
    <fieldset class="f"><legend>Price</legend>${money('price', i ? i.price : 0)}</fieldset><p class="err" role="alert"></p>
    <div class="foot"><button class="btn main">${i ? 'Save changes' : 'Add to the shop'}</button>${i ? `<button type="button" class="btn danger push" data-act="delitem" data-id="${esc(i.id)}">Delete</button>` : ''}</div></form></div>`);
}
/* One month at a time, one line per goal and per shop item. */
function purseDlg() {
  const c = C(), now = clampDate(today()).slice(0, 7), ym = ui.purseM || now, inM = d => d.slice(0, 7) === ym, mo = MO[+ym.slice(5) - 1];
  const sum = (list, key, val) => { const m = new Map(); for (const x of list) { const k = key(x), o = m.get(k) || { x, v: 0, n: 0 }; o.v += val(x); o.n++; m.set(k, o); } return [...m.values()].sort((a, b) => b.v - a.v); };
  const got = sum(c.lines.filter(l => inM(l.date)), l => l.id, l => l.silver), spent = sum(state.buys.filter(b => !b.deleted && inM(b.date)), b => b.name + b.icon, b => b.price), tot = l => l.reduce((a, x) => a + x.v, 0);
  let away = 0; for (const id in state.carry) if (!c.byId[id]) away += state.carry[id].silver;
  const row = (icon, name, v, cls = '') => `<li class="${cls}"><span class="nm">${ico(icon, 'sm')}${name}</span>${amt(v)}</li>`, all = (w, v) => `<li class="sum"><span>${w}</span>${amt(v)}</li>`;
  openDlg('purse', {}, `<div class="dh"><h2 id="dlgt">Your purse</h2>${closeBtn}</div><div class="db"><p class="have"><span>In the purse now</span>${amt(c.balance)}</p>
  <div class="bar" style="margin-bottom:12px"><div class="h" style="margin-right:auto">${mo}</div><div class="step"><button data-act="pursem" data-val="-1" aria-label="Previous month" ${ym > '2027-01' ? '' : 'disabled'}>‹</button><button data-act="pursem" data-val="1" aria-label="Next month" ${ym < now ? '' : 'disabled'}>›</button></div></div>
  <h3>Earned</h3>${got.length ? `<ul class="ledger">${got.map(o => row(c.byId[o.x.id].icon, esc(c.byId[o.x.id].name), o.v, c.byId[o.x.id].type === 'habit' ? 'badrow' : '')).join('')}${all(`Earned in ${mo}`, tot(got))}</ul>` : `<p class="soft">Nothing earned in ${mo}.</p>`}
  <h3 style="margin-top:20px">Spent</h3>${spent.length ? `<ul class="ledger">${spent.map(o => row(o.x.icon, esc(o.x.name) + (o.n > 1 ? `, ${times(o.n)}` : ''), o.v)).join('')}${all(`Spent in ${mo}`, tot(spent))}</ul>` : `<p class="soft">Nothing spent in ${mo}.</p>`}
  ${away ? `<p class="hint" style="margin-top:16px">The purse also holds ${esc(say(away))} from goals kept on your other devices.</p>` : ''}</div>`);
}
function focusDlg(id) {
  const sp = id.slice(3), x = season(id) || { goal: '', miles: Array.from({ length: 5 }, () => ({ text: '' })) }, H = half(id), had = !!season(id);
  openDlg('focus', { id }, `<div class="dh"><h2 id="dlgt">${cap(sp)} focus for ${halfName(id)}</h2>${closeBtn}</div><div class="db"><form data-form="focus" novalidate>
    <label class="f"><span>What will be true on ${MO[+H.to.slice(5, 7) - 1]} ${+H.to.slice(8)}?</span><textarea name="goal" rows="2" maxlength="200" placeholder="${sp === 'personal' ? 'I can play five songs on the guitar from start to finish' : 'I lead a whole meeting in English on my own'}">${esc(x.goal)}</textarea><small>One goal only, and clear enough that someone else could check it.</small></label>
    <fieldset class="f"><legend>Milestones</legend><div class="mform">${H.months.slice(0, 5).map((ym, i) => `<label><span>${MO[+ym.slice(5) - 1]}</span><input type="text" name="m${i}" maxlength="160" value="${esc(x.miles[i].text)}" autocomplete="off"></label>`).reverse().join('')}</div><small>Work backwards: what has to be true one month before? Only the next month needs detail, and you can change these as you learn.</small></fieldset>
    <p class="err" role="alert"></p><div class="foot"><button class="btn main">${had ? 'Save focus' : 'Set focus'}</button>${had ? `<button type="button" class="btn danger push" data-act="delfocus" data-id="${id}">Remove</button>` : ''}</div></form></div>`);
}
function letterDlg() {
  const L = state.letter;
  openDlg('letter', {}, `<div class="dh"><h2 id="dlgt">Note to yourself</h2>${closeBtn}</div><div class="db"><form data-form="letter" novalidate>
    <label class="f"><span>If nothing changes, where are you in five years?</span><textarea name="text" rows="9" maxlength="3000">${esc(L.text)}</textarea><small>Describe an ordinary day in that life. How does it start, what fills it, who is still around? It should be a bit uncomfortable.</small></label>
    <fieldset class="f"><legend>Show it when I finish less than</legend><div class="pick">${[40, 50, 60, 75].map(v => `<label><input type="radio" name="pct" value="${v}" ${(L.pct === v || (v === 50 && ![40, 50, 60, 75].includes(L.pct))) ? 'checked' : ''}><span class="o">${v}%</span></label>`).join('')}</div><small>Of everything planned in a week or a month, on both sides together. Bad day versions count as finished.</small></fieldset>
    <p class="err" role="alert"></p><div class="foot"><button class="btn main">Save note</button>${L.text ? '<button type="button" class="btn danger push" data-act="delletter">Remove</button>' : ''}</div></form></div>`);
}
function joyDlg(j, date) {
  const x = j || { name: '', kind: 'week', date };
  openDlg('joy', { id: j && j.id }, `<div class="dh"><h2 id="dlgt">${j ? 'Edit plan' : 'Plan something'}</h2>${closeBtn}</div><div class="db"><form data-form="joy" data-date="dlg" novalidate>
    <label class="f"><span>What is it?</span><input type="text" name="name" maxlength="80" value="${esc(x.name)}" autocomplete="off"></label>
    <label class="f"><span>Day</span><input type="date" name="date" min="${j ? minS(j.date, clampDate(today())) : clampDate(today())}" max="${Y1}" value="${x.date}"></label>
    <label class="check"><input type="checkbox" name="first" ${x.kind === 'first' ? 'checked' : ''}><span>I've never done this before (counts as the month's first time)</span></label>
    <p class="err" role="alert"></p><div class="foot"><button class="btn main">${j ? 'Save' : 'Plan it'}</button>${j ? `<button type="button" class="btn danger push" data-act="deljoy" data-id="${esc(j.id)}">Remove</button>` : ''}</div></form></div>`);
}
function momentsDlg(id) {
  let mo = '';
  openDlg('moments', {}, `<div class="dh"><h2 id="dlgt">Good moments, ${halfName(id)}</h2>${closeBtn}</div><div class="db">${momentsOf(id).map(([d, m]) => { const n = MO[+d.slice(5, 7) - 1], head = n === mo ? '' : `<h3 class="mhead">${n}</h3>`; mo = n; return `${head}<div class="mom"><span>${WD[wd(d) - 1].slice(0, 3)} ${+d.slice(8)}</span><p>${esc(m.text)}</p></div>`; }).join('')}</div>`);
}

/* ---------- Render ---------- */
const TABS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['tasks', 'Tasks'], ['goals', 'Goals'], ['report', 'Report'], ['quotes', 'Quotes'], ['shop', 'Shop'], ['guide', 'Guide'], ['settings', 'Settings']];
// On a phone the first four stay in a bar at the bottom, and the rest open from More.
const TABICO = { day: '<rect x="4" y="5" width="16" height="15" rx="2.500"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/><path d="M9 15l2.200 2.200L15 13"/>', week: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M9.200 5v14M14.800 5v14"/>', month: '<rect x="4" y="4" width="16" height="16" rx="2.500"/><path d="M4 9.500h16M4 14.800h16M9.300 9.500V20M14.700 9.500V20"/>', tasks: '<path d="M4 7l1.700 1.700L9 5.500M4 16.500l1.700 1.700L9 15M12.500 7.500H20M12.500 16.500H20"/>', goals: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.300"/><circle cx="12" cy="12" r=".6"/>', more: '<path d="M5 7h14M5 12h14M5 17h14"/>', report: '<path d="M5 20V11M12 20V5M19 20v-6"/>', quotes: '<path d="M10 7.500H5.500a1 1 0 0 0-1 1V13h5V8M9.500 13c0 2.200-1.200 3.500-3.500 4M19.500 7.500H15a1 1 0 0 0-1 1V13h5V8M19 13c0 2.200-1.200 3.500-3.500 4"/>', shop: '<path d="M5 9h14l-1 11H6zM8.500 9a3.500 3.500 0 0 1 7 0"/>', guide: '<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.600a2.400 2.400 0 1 1 3.300 2.300c-.7.300-1 .8-1 1.500M12 16.400v.1"/>', settings: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>' };
const SMALL = ['goals', 'report', 'quotes', 'shop', 'guide', 'settings'];
const VIEWS = { day: viewDay, week: viewWeek, month: viewMonth, tasks: () => viewTasks(), goals: viewGoals, report: viewReport, quotes: () => viewQuotes(), shop: viewShop, guide: viewGuide, settings: viewSettings };
const sig = e => e && e.dataset && e.dataset.act ? [e.dataset.act, e.dataset.id, e.dataset.date, e.dataset.kind, e.dataset.val].join('|') : null;
function render() {
  const solo = soloPro(); if (solo) ui.space = 'professional';
  document.body.dataset.space = ui.space; $('#side').hidden = solo; $('#which').textContent = cap(ui.space); $('meta[name=theme-color]').content = ui.space === 'personal' ? '#43378f' : '#0a5468';
  const FIELDS = 'form[data-keep] input[type=text], form[data-keep] input[type=number], form[data-keep] textarea', fkey = i => (i.closest('#dlg') ? 'd' : 'm') + i.form.dataset.date + i.name;
  const f = document.activeElement, fs = sig(f), typing = f && f.matches && f.matches(FIELDS) ? { key: fkey(f), a: f.selectionStart, b: f.selectionEnd } : null, inDlg = !!(f && f.closest && f.closest('#dlg')), sl = $$('#main .scroll').map(e => e.scrollLeft);
  const kept = {}; $$(FIELDS).forEach(i => { if (i.value && i.value !== i.defaultValue) kept[fkey(i)] = i.value; });
  $$('#side button').forEach(b => b.setAttribute('aria-pressed', b.dataset.val === ui.space));
  const soon = nearTodos().length;
  $('#tabs').innerHTML = TABS.map(([v, l]) => `${v === 'guide' ? '<span class="gap"></span>' : ''}<button class="${SMALL.includes(v) ? 'sub' : ''}" data-act="view" data-val="${v}" ${ui.view === v ? 'aria-current="page"' : ''}>${svgIcon(TABICO[v])}${l}${v === 'tasks' && soon ? `<em class="badge" aria-label="${soon} to look at">${soon}</em>` : ''}</button>`).join('') + `<button class="more" data-act="more" ${SMALL.includes(ui.view) ? 'aria-current="page"' : ''}>${svgIcon(TABICO.more)}More</button>`;
  $('#main').innerHTML = notes() + VIEWS[ui.view]();
  if (dlg && dlg.kind === 'day' && $('#dlg').open) { const y = $('#dlg').scrollTop; $('#dlgc').innerHTML = dayDlg(dlg.date); $('#dlg').scrollTop = y; }
  $$(FIELDS).forEach(i => { const v = kept[fkey(i)]; if (v) i.value = v; });
  if (typing) { const e = $$(FIELDS).find(i => fkey(i) === typing.key); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(typing.a, typing.b); } catch (x) { /* number fields have no cursor to restore */ } } } // a sync in the background must not close the keyboard
  $$('#main .scroll').forEach((e, i) => { if (sl[i]) e.scrollLeft = sl[i]; });
  if (fs) { const e = $$('[data-act]', inDlg ? $('#dlg') : document).find(x => sig(x) === fs); if (e) e.focus({ preventScroll: true }); }
  if (!purse.busy) purse.set(C().balance);
  showSync();
}

/* ---------- Purse, flying coins, toast ---------- */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const purse = {
  shown: 0, busy: false, run: 0,
  set(v) {
    this.shown = v; const x = split(v), el = $('#purse');
    for (const k of 'pgs') { $(`[data-c=${k}] b`, el).textContent = x[k]; $(`[data-c=${k}] small`, el).textContent = state.settings.names[k]; }
    el.classList.toggle('neg', v < 0); el.setAttribute('aria-label', `Your purse: ${say(v)}. Open coin history`);
  },
  to(v, wait) {
    const a = this.shown, id = ++this.run, before = split(a), after = split(v);
    if (calm() || document.hidden) { this.busy = false; this.set(v); return; }
    this.busy = true;
    const go = performance.now() + wait, len = 550;
    const tick = t => {
      if (id !== this.run) return;
      const p = Math.min(1, Math.max(0, (t - go) / len));
      this.set(Math.round(a + (v - a) * p));
      if (p < 1) return requestAnimationFrame(tick);
      this.busy = false;
      for (const k of 'pg') if (v > a && after[k] > before[k]) this.play(k, 'flip');
      if (after.s !== before.s) this.play('s', 'bump');
    };
    requestAnimationFrame(tick);
  },
  play(k, cls) { const e = $(`#purse [data-c=${k}]`); e.classList.remove('flip', 'bump'); void e.offsetWidth; e.classList.add(cls); }
};
function fxShow() {
  const fx = $('#fx'); if (fxTop || !fx.showPopover) return;
  try { if (fx.matches(':popover-open')) fx.hidePopover(); fx.showPopover(); fxTop = true; } catch (e) { /* older browser: stays in the page */ }
}
function fly(from, to, silver) {
  if (calm() || !from || !to || !to.width) return 0;
  fxShow();
  const x = split(silver), list = [...Array(Math.min(x.p, 4)).fill('p'), ...Array(Math.min(x.g, 6)).fill('g'), ...Array(Math.min(Math.ceil(x.s / 10), 7)).fill('s')];
  const ax = from.left + from.width / 2 - 15, ay = from.top + from.height / 2 - 15;
  list.forEach((k, i) => {
    const e = document.createElement('div'); e.className = 'fly'; e.innerHTML = `<svg width="28" height="28"><use href="#coin-${k}"/></svg>`; $('#fx').append(e);
    const tgt = to.coin ? to.coin(k) : to, bx = tgt.left + tgt.width / 2 - 15, by = tgt.top + tgt.height / 2 - 15;
    const a = Math.PI * 2 * i / list.length + .6, r = 26 + 16 * (i % 3), mx = ax + Math.cos(a) * r, my = ay + Math.sin(a) * r - 24;
    e.animate([
      { transform: `translate(${ax}px,${ay}px) scale(.3)`, opacity: 0 },
      { transform: `translate(${mx}px,${my}px) scale(1.1) rotateY(180deg)`, opacity: 1, offset: .3, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: `translate(${bx}px,${by}px) scale(.8) rotateY(720deg)`, opacity: 1, offset: .96 },
      { transform: `translate(${bx}px,${by}px) scale(.3) rotateY(720deg)`, opacity: 0 }
    ], { duration: 820, delay: i * 45, fill: 'both' }).onfinish = () => e.remove();
  });
  return 620;
}
const purseRects = () => { const r = k => $(`#purse [data-c=${k}] svg`).getBoundingClientRect(), base = r('g'); return { left: base.left, top: base.top, width: base.width, height: base.height, coin: r }; };
let toastT = 0;
function toast(html, words, ms = 3600, tone = '') {
  fxShow(); const t = $('#toast'); t.innerHTML = html; t.className = 'on ' + tone;
  const lv = $('#dlg').open ? $('#livedlg') : $('#live'); lv.textContent = words || t.textContent;
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}
const swapped = (a, b) => {
  const n = state.settings.names, x = split(a), y = split(b), out = [];
  if (a < 0 || b <= a) return '';
  if (Math.floor(b / 100) - Math.floor(a / 100) > Math.floor((b - a) / 100)) out.push(`100 ${n.s.toLowerCase()} became 1 ${n.g.toLowerCase()}`);
  if (y.p > x.p && b - a < 10000) out.push(`100 ${n.g.toLowerCase()} became 1 ${n.p.toLowerCase()}`);
  return out.length ? `<span>${esc(out.join(', '))}</span>` : '';
};

/* ---------- Actions ---------- */
function check(el) {
  const { id, date, kind } = el.dataset, t = task(id); if (!t) return;
  const x = t.type !== 'weekly' && C().must[id].org[date], when = kind === 'b' ? x && x.due : date;
  if (!when) return;
  if (when > today()) return toast(`You can check this off on ${dLong(when)}.`);
  const rect = el.getBoundingClientRect(), key = ck(id, date, kind), on = !isOn(state, key), before = C().balance, was = finDay(when, t.space);
  if (on) keepPicks(t.space, when);
  setFlag(state.checks, key, on);
  if (kind === 'r' && on && isOn(state, ck(id, date, 's'))) setFlag(state.checks, ck(id, date, 's'), false); // the full version replaces the lighter one
  const sel = sig(el), inD = !!el.closest('#dlg');
  purse.busy = true; commit();
  const after = C().balance, diff = after - before;
  const now = $$('.slot', inD ? $('#dlg') : $('#main')).find(e => sig(e) === sel); if (now && on) now.classList.add('pop');
  if (diff > 0) {
    const kinds = earnedOn(when, id).map(l => l.kind), why = kinds.includes('early') ? `${t.name} finished early, 20% bonus included` : kinds.includes('extra') ? `Extra ${t.name}, paid at 130%` : kind !== 'r' ? `Bad day version of ${t.name} done` : `${t.name} done`;
    purse.to(after, fly(rect, purseRects(), diff));
    const fin = !was && finDay(when, t.space);
    toast(`${amt(diff, '+')}<span>${esc(why)}</span>${swapped(before, after)}${fin ? `<span class="finline">${FLAG}${when === today() ? "You're done for today" : `${dShort(when)} is a finished day`}</span>` : ''}`, null, fin ? 6000 : 3600);
  } else if (diff < 0) { purse.to(after, 0); toast(`${amt(diff)}<span>${esc(t.name)} unchecked${after < 0 ? '. Your purse is below zero' : ''}</span>`); }
  else purse.to(after, 0);
}
function swapTo(old, id, d) {
  const p = picksOf(d), was = finDay(d); if (d !== today() || (old && (p.locked.includes(old) || pickDone(old, d))) || (!id && p.ids.length <= p.min)) return;
  savePicks(ui.space, d, old ? p.ids.map(x => (x === old ? id : x)).filter(Boolean) : [...p.ids, id].slice(0, 3)); commit();
  toast(!was && finDay(d) ? `<span class="finline">${FLAG}You're done for today</span>` : `<span>${id ? `${esc(task(id).name)} is one of today's ${picksOf(d).ids.length}` : `${esc(task(old).name)} is optional today`}.</span>`);
}
function tally(el) {
  const { id, date, val } = el.dataset, h = habitOf(id); if (!h) return;
  if (date > today()) return toast(`You can count this on ${dLong(date)}.`);
  const add = +val, key = `${id}|${date}|${DEV}`, o = state.tallies[key], before = C().balance; if (add < 0 && !tallyOn(id, date)) return;
  state.tallies[key] = { n: (o ? o.n : 0) + add, at: Math.max(Date.now(), (o ? o.at : 0) + 1) };
  purse.busy = true; commit();
  const after = C().balance, w = C().habit[id].weeks[mondayOf(date)], when = mondayOf(date) === mondayOf(today()) ? 'this week' : 'that week';
  purse.to(after, 0);
  const coins = after === before ? '' : amt(after - before, after > before ? '+' : '');
  if (add < 0) return toast(`${coins}<span>${esc(h.name)}: ${w.n} ${when}.</span>`, null, 3600, 'bad');
  toast(`${coins}<span>${esc(h.name)}: ${w.n} ${when}${w.goal !== null && w.n > w.goal ? `, ${w.n - w.goal} over the goal` : ''}. ${esc(habitMsg(h, date))}</span>`, null, 6500, 'bad');
}
function buy(id, el) {
  const i = state.shop.find(s => s.id === id && !s.deleted), before = C().balance; if (!i || before < i.price) return;
  const from = purseRects();
  state.buys.push({ id: uid(), itemId: i.id, name: i.name, icon: i.icon, price: i.price, date: clampDate(today()), at: Date.now(), updatedAt: Date.now(), deleted: false });
  purse.busy = true; commit();
  const card = $$('.item').find(e => e.dataset.item === id);
  fly(from, card.querySelector('.ico').getBoundingClientRect(), i.price); purse.to(C().balance, 0);
  setTimeout(() => { const c2 = $$('.item').find(e => e.dataset.item === id); if (c2) c2.classList.add('bought'); }, calm() ? 0 : 760);
  toast(`${amt(-i.price)}<span>Enjoy: ${esc(i.name)}</span>`);
}
function download(scope) {
  const blob = new Blob([JSON.stringify(exportData(state, scope, today()), null, 1)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `building-habits-2027${scope === 'all' ? '' : '-' + scope}-${today()}.json`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
  if (scope === 'all') { ui.lastExport = Date.now(); ui.dirtySince = 0; saveUi(); }
  render(); toast('Export saved to your downloads.');
}
function pickFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    let raw, data;
    try { raw = JSON.parse(await f.text()); data = readImport(raw); } catch (e) { return toast(`${esc(f.name)} isn't a Building Habits export. Pick the .json file you exported.`); }
    const n = data.tasks.filter(t => !t.deleted).length, k = Object.values(data.checks).filter(c => c.on).length, when = Date.parse(raw.exportedAt);
    const side = { personal: 'the personal side', professional: 'the professional side' }[raw.scope] || 'everything';
    openDlg('import', { data }, `<div class="dh"><h2 id="dlgt">Import this file?</h2>${closeBtn}</div><div class="db"><p style="margin-bottom:8px;overflow-wrap:anywhere"><b>${esc(f.name)}</b></p><p style="margin-bottom:18px">Holds ${side}: ${plural(n, 'goal')}, ${data.habits.length ? plural(data.habits.filter(x => !x.deleted).length, 'bad habit') + ', ' : ''}${plural(k, 'check-off')} and ${plural(data.buys.filter(b => !b.deleted).length, 'purchase')}${when ? `, exported on ${new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : ''}.</p>
      <div class="foot"><button class="btn main" data-act="merge">Merge with what's here</button>${connected() ? '' : '<button class="btn danger" data-act="replace">Replace what\'s here</button>'}</div><p class="hint" style="margin-top:14px">Merging keeps both sides, and the newest change wins when they disagree. ${connected() ? 'To replace everything with this file instead, disconnect Dropbox first.' : "Replacing is for restoring a backup: what's in this browser now is erased."}</p></div>`);
  };
  i.click();
}
function demoState() {
  const s = emptyState(); let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const add = (type, space, name, icon, note, r) => { const t = { id: 'demo' + s.tasks.length + 'x', type, space, name, icon, note, start: Y0, end: null, date: null, revs: [{ from: Y0, reward: 50, target: 3, days: [], bad: '', skipHol: false, ...r }], createdAt: 1, updatedAt: 1, deleted: false }; s.tasks.push(t); return t; };
  add('must', 'personal', 'Reading', 'book', '35 pages', { reward: 40, days: [1, 2, 3, 4, 5, 6, 7], bad: 'Read 10 pages' });
  add('must', 'personal', 'Clean the kitchen', 'broom', '', { reward: 30, days: [2, 5], bad: 'Only wash the dishes' });
  add('weekly', 'personal', 'Play the guitar', 'headphones', '', { reward: 50, target: 3, bad: 'Play one song' });
  add('weekly', 'personal', 'Practice English', 'globe', '20 minutes', { reward: 25, target: 5, bad: 'Review ten words' });
  add('must', 'professional', 'Check the backups', 'server', '', { reward: 60, days: [1, 2, 3, 4, 5], bad: 'Check only the main server', skipHol: true });
  add('must', 'professional', 'Weekly report', 'chart', '', { reward: 150, days: [5], bad: 'Send the three main numbers', skipHol: true });
  add('weekly', 'professional', 'Empty the inbox', 'mail', '', { reward: 30, target: 4 });
  const put = (t, d, k) => { s.checks[ck(t.id, d, k)] = { on: true, at: 1 }; };
  for (let d = Y0; d < '2027-03-19'; d = addDays(d, 1)) for (const t of s.tasks) {
    if (t.type === 'weekly') { if (rnd() < (wd(d) > 5 ? .25 : .62)) put(t, d, 'r'); continue; }
    const m = trackMust(s, t, d), late = d >= '2027-03-17';
    for (const o of m.due[d] || []) if (late || rnd() < .6) put(t, o, 'b');
    if (m.org[d] && (late ? !(t.icon === 'book' && d === '2027-03-18') : rnd() < .84)) put(t, d, 'r');
  }
  // What was picked each day: the must-dos. On March 16 the guitar took the place of the kitchen, which was excused.
  for (let d = Y0; d < '2027-03-19'; d = addDays(d, 1)) for (const sp of ['personal', 'professional']) {
    const ids = s.tasks.filter(t => { if (t.space !== sp || t.type === 'weekly') return false; const m = trackMust(s, t, '2027-03-19'); return m.org[d] || m.due[d]; }).map(t => t.id);
    if (ids.length) s.picks[sp + '|' + d] = { ids, at: 1 };
  }
  const [read, kitchen, guitar, english] = s.tasks; delete s.checks[ck(english.id, '2027-03-17', 'r')]; put(english, '2027-03-17', 's'); s.picks['personal|2027-03-16'] = { ids: [read.id, guitar.id], at: 1 };
  for (const d of ['2027-03-15', '2027-03-16', '2027-03-17']) put(read, d, 'r');
  put(guitar, '2027-03-16', 'r'); delete s.checks[ck(kitchen.id, '2027-03-16', 'r')]; put(kitchen, '2027-03-12', 'r');
  s.plans[guitar.id + '|2027-03-19'] = { on: true, at: 1 }; delete s.checks[ck(guitar.id, '2027-03-18', 'r')];
  const focus = (space, goal, miles) => s.seasons.push({ id: 'H1-' + space, space, goal, on: false, miles: miles.map(([text, on]) => ({ text, on: !!on })), updatedAt: 1, deleted: false });
  focus('personal', 'The first draft of my book is finished: 60,000 words', [['10,000 words', 1], ['20,000 words', 0], ['35,000 words, and one friend has read a chapter', 0], ['45,000 words', 0], ['55,000 words', 0]]);
  focus('professional', 'I lead a whole meeting in English on my own', [['Two classes a week booked', 1], ['I speak up in one meeting', 1], ['I present one topic for ten minutes', 0], ['I write the agenda and the follow-up in English', 0], ['I lead half a meeting', 0]]);
  s.letter = { text: 'Five years from now I still talk about the book, but nobody has read a page. I get home, sit down with my phone and it is midnight again. My friends stopped asking how it is going, and I tell everyone I never had the time.', pct: 75, from: Y0, updatedAt: 1 };
  for (const k of ['ack|week|2027-03-08', 'ack|month|2027-02', 'ack|middle|H1', 'ack|heart|2027-03-02', 'ack|heart|2027-03-09', 'ack|heart|2027-03-17']) s.flags[k] = { on: true, at: 1 };
  s.reviews['personal|2027-03-08'] = { way: 'Two late nights at work, so I skipped the reading.', change: 'Leave the phone in the kitchen at night.', at: 1 }; s.reviews['professional|2027-03-08'] = { way: 'Too many calls in the morning.', change: 'Check the backups before opening the e-mail.', at: 1 };
  [['week', 'Cinema with Ana', '2027-03-20'], ['week', 'Dinner with the team', '2027-03-11'], ['first', 'Cook a curry from scratch', '2027-03-30']].forEach(([kind, name, date], i) => s.joys.push({ id: 'joy' + i + 'x', kind, name, date, updatedAt: 1, deleted: false }));
  [['2027-01-09', 'Coffee on the balcony before anyone woke up.'], ['2027-01-23', 'Fixed the shelf on the first try.'], ['2027-02-06', 'The film was terrible and we laughed the whole way home.'], ['2027-02-27', 'Rain on the roof while I read.'], ['2027-03-11', 'Dinner with the team ran two hours late.']].forEach(([d, text]) => { s.moments[d] = { text, at: 1 }; });
  const hab = (space, name, icon, base, cut, reward, weeks) => {
    const h = { id: 'demoh' + s.habits.length, type: 'habit', space, name, icon, note: '', start: Y0, end: null, revs: [{ from: Y0, reward, cut, base, set: null }], createdAt: 1, updatedAt: 1, deleted: false }; s.habits.push(h);
    weeks.forEach((n, w) => { for (; n > 0; n--) { const d = addDays('2027-01-04', w * 7 + Math.floor(rnd() * (w === 10 ? 4 : 7))), k = `${h.id}|${d}|demo`; s.tallies[k] = { n: (s.tallies[k] ? s.tallies[k].n : 0) + 1, at: 1 }; } });
  };
  hab('personal', 'Soda', 'soda', 14, { kind: 'n', value: 2 }, 100, [12, 11, 10, 9, 9, 8, 7, 8, 8, 6, 3]);
  hab('personal', 'Phone in bed', 'phone', null, { kind: 'p', value: 20 }, 80, [9, 11, 8, 7, 7, 5, 6, 6, 5, 6, 4]);
  hab('professional', 'Late to a meeting', 'clock', 4, { kind: 'n', value: 1 }, 100, [3, 2, 2, 2, 1, 2, 1, 1, 1, 1, 0]);
  const todo = (space, text, st, subs = [], note = '') => { const id = 'todo' + s.todos.length + 'x', at = toT('2027-03-15') + s.todos.length * 1000, put = (id, up, text, st, note, k) => s.todos.push({ id, up, space, text, note, st, stAt: at, createdAt: at + k, updatedAt: 1, deleted: false }); put(id, null, text, st, note, 0); subs.forEach(([t, w], i) => put(id + 's' + i, id, t, w, '', i + 1)); };
  todo('personal', 'Cancel the old phone plan', 'done'); todo('personal', 'Fix the bike', 'wait', [], 'The shop calls when the part arrives.'); todo('personal', 'Renew the library card', 'todo');
  todo('personal', 'Weekend at the coast', 'doing', [['Book the bus', 'done'], ['Ask Ana for the tent', 'wait'], ['Shopping list', 'doing'], ['Check the weather', 'todo']]);
  todo('professional', 'Write the backup checklist', 'todo'); todo('professional', 'New laptop for Ana', 'wait', [['Ask for three quotes', 'done'], ['Approval from the manager', 'wait']]);
  const when = (id, o) => Object.assign(s.todos.find(x => x.text === id), o), done = toT('2027-03-08') + DAY / 2;
  todo('personal', 'Pay the internet', 'todo'); todo('personal', 'Water the plants', 'todo'); todo('personal', 'Change the bed sheets', 'todo');
  todo('professional', 'Restore one backup as a test', 'todo', [['Files', 'todo'], ['Database', 'todo']]); todo('professional', 'Pay the software licences', 'todo');
  todo('professional', 'Move the second floor to the new printer', 'doing', [['Install the driver on the server', 'done'], ['Print a test page', 'doing'], ['Tell everyone', 'todo']]);
  for (const x of s.todos) Object.assign(x, { due: null, lead: 0, rep: null, from: null, cov: null, doneAt: 0 });
  when('Renew the library card', { due: '2027-03-22', lead: 3 }); when('Weekend at the coast', { due: '2027-04-02', lead: 7 }); when('New laptop for Ana', { due: '2027-03-18', lead: 2 });
  when('Pay the internet', { rep: { k: 'm', on: [20] }, lead: 2, from: Y0, cov: '2027-02-20', doneAt: done }); when('Water the plants', { rep: { k: 'w', on: [2, 5] }, from: Y0, cov: '2027-03-16', doneAt: toT('2027-03-16') + DAY / 2 }); when('Change the bed sheets', { rep: { k: 'w', on: [7] }, from: Y0, cov: '2027-03-14', doneAt: toT('2027-03-14') + DAY / 2 });
  when('Restore one backup as a test', { rep: { k: 'w', on: [5] }, from: Y0, cov: '2027-03-12', doneAt: done }); when('Pay the software licences', { rep: { k: 'm', on: [5] }, lead: 3, from: Y0, cov: '2027-03-05', doneAt: toT('2027-03-05') + DAY / 2 });
  [['Soda pop', 'soda', 150], ['Cinema', 'cinema', 900], ['Restaurant', 'plate', 2500], ['New game', 'gamepad', 14000]].forEach(([name, icon, price], i) => s.shop.push({ id: 'shop' + i, name, icon, price, updatedAt: 1, deleted: false }));
  [['2027-02-06', 1], ['2027-02-20', 0], ['2027-03-06', 2]].forEach(([date, i], n) => { const x = s.shop[i]; s.buys.push({ id: 'buy' + n + 'x', itemId: x.id, name: x.name, icon: x.icon, price: x.price, date, at: toT(date), updatedAt: 1, deleted: false }); });
  return s;
}
function startDemo() {
  demo = { today: '2027-03-19', back: state, ui: { ...ui } }; state = demoState(); ver++;
  ui = { ...ui, view: 'day', date: demo.today, board: false, sel: { personal: null, professional: null }, rep: null, ack: null, purseM: null, qf: false }; closeDlg(); render(); scrollTo(0, 0);
}
function leaveDemo() { state = demo.back; ui = demo.ui; demo = null; ver++; ui.date = clampDate(today()); render(); scrollTo(0, 0); syncSoon(); }

const ACT = {
  more: () => openDlg('more', {}, `<div class="dh"><h2 id="dlgt">More</h2>${closeBtn}</div><div class="db">${soloPro() ? '' : `<div class="switch in" role="group" aria-label="Which side to show">${['personal', 'professional'].map(v => `<button data-act="side" data-val="${v}" aria-pressed="${ui.space === v}">${cap(v)}</button>`).join('')}</div>`}<ul class="opts two2">${TABS.filter(t => SMALL.includes(t[0])).map(([v, l]) => `<li><button data-act="view" ${ui.view === v ? 'aria-current="page"' : ''} data-val="${v}"><span class="ico">${svgIcon(TABICO[v])}</span><span><b>${l}</b></span></button></li>`).join('')}</ul></div>`),
  jump: e => { const x = $('#g-' + e.dataset.val); x.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); x.focus({ preventScroll: true }); },
  view: e => { const other = ui.view !== e.dataset.val; if (dlg && dlg.kind === 'more') closeDlg(); if (other) scrollTo(0, 0); ui.view = e.dataset.val; ui.rep = null; if (ui.view === 'day') ui.date = ui.date || clampDate(today()); saveView(); render(); },
  side: e => { if (dlg && dlg.kind === 'more') closeDlg(); ui.space = e.dataset.val; ui.rep = null; saveView(); render(); },
  rep: e => { ui.rep = e.dataset.val || null; render(); },
  tally, newbad: () => habitDlg(),
  focus: e => focusDlg(e.dataset.id), letter: letterDlg, moments: e => { momentsDlg(e.dataset.id); if (HALF[e.dataset.id].to < today() && !flag('ack|moments|' + e.dataset.id)) { setFlag(state.flags, 'ack|moments|' + e.dataset.id, true); commit(); } },
  moment: () => { ui.editMoment = true; render(); },
  joy: e => joyDlg(state.joys.find(j => j.id === e.dataset.id)), newjoy: e => joyDlg(null, e.dataset.date),
  deljoy: e => { const j = state.joys.find(x => x.id === e.dataset.id); j.deleted = true; stamp(j); closeDlg(); commit(); toast(`${esc(j.name)} removed.`); },
  delfocus: e => { const x = season(e.dataset.id); confirmDlg('Remove this focus?', 'The goal and its milestones disappear from the Day page.', 'Remove', () => { x.deleted = true; stamp(x); commit(); toast('Focus removed.'); }); },
  delletter: () => confirmDlg('Remove your note?', 'It will no longer come up after a bad week or month.', 'Remove', () => { state.letter = stamp({ ...state.letter, text: '' }); commit(); toast('Note removed.'); }),
  mile: e => {
    const id = e.dataset.id, i = +e.dataset.val, x = season(id), st = step(x, i), ym = half(id).months[i];
    if (!st.text) return focusDlg(id);
    if (ym > clampDate(today()).slice(0, 7) || today() < Y0) return toast(`${MO[+ym.slice(5) - 1]}: ${esc(st.text)}`);
    if (i < 5) x.miles[i].on = !x.miles[i].on; else x.on = !x.on;
    const on = step(x, i).on; stamp(x); commit(); toast(i < 5 ? `${MO[+ym.slice(5) - 1]} milestone ${on ? 'reached' : 'open again'}.` : on ? `You reached your focus: ${esc(x.goal)}` : 'Focus open again.');
  },
  hidequote: e => hideQuote(e.dataset.date), heart: e => heart(e.dataset.date), qf: () => { ui.qf = !ui.qf; saveView(); render(); },
  gotit: () => { setFlag(state.flags, 'ack|start|2027', true); commit(); toast('Put away. The guide has everything, with the demo at the end.'); },
  skip: e => { setFlag(state.flags, 'skip|' + e.dataset.val, true); commit(); },
  ack: e => {
    const key = e.dataset.val, n = ui.ack && ui.ack.key === key ? ui.ack.n + 1 : 1; if (n > 3) return;
    ui.ack = { key, n }; saveView(); render();
    if (n < 3) return;
    const keys = ackKeys(roughPatch(state, C()), today());
    setTimeout(() => { for (const k of keys) setFlag(state.flags, k, true); ui.ack = null; commit(); toast('Now start again from where you are, today.'); }, calm() ? 0 : 700);
  },
  pursem: e => { const m = Math.min(12, Math.max(1, +(ui.purseM || clampDate(today()).slice(0, 7)).slice(5) + +e.dataset.val)); ui.purseM = `2027-${String(m).padStart(2, '0')}`; purseDlg(); },
  purse: () => { ui.purseM = null; purseDlg(); },
  go: e => {
    const n = +e.dataset.val;
    if (ui.view === 'month') { const m = Math.min(12, Math.max(1, +ui.date.slice(5, 7) + n)); ui.date = `2027-${String(m).padStart(2, '0')}-01`; }
    else ui.date = clampDate(addDays(ui.view === 'week' ? mondayOf(ui.date) : ui.date, n * (ui.view === 'week' ? 7 : 1)));
    render();
  },
  today: () => { ui.date = clampDate(today()); render(); },
  day: e => openDlg('day', { date: e.dataset.date }, dayDlg(e.dataset.date), true),
  board: e => { ui.board = e.dataset.val === '1'; saveView(); render(); },
  tog: e => {
    const all = mine().map(t => t.id), cur = ui.sel[ui.space] || all, id = e.dataset.id;
    ui.sel[ui.space] = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]; saveView(); render();
  },
  togall: e => { ui.sel[ui.space] = e.dataset.val === 'all' ? null : []; saveView(); render(); },
  swap: e => {
    const { id, date } = e.dataset, p = picksOf(date), left = p.pool.filter(x => !p.ids.includes(x));
    if (left.length === 1 && (!id || p.ids.length <= p.min)) return swapTo(id, left[0], date); // only one choice, so no question
    swapDlg(id, date);
  },
  swapto: e => { const { id, val, date } = e.dataset; closeDlg(); swapTo(val, id, date); },
  check, close: closeDlg, new: () => taskDlg(), edit: e => (habitOf(e.dataset.id) ? habitDlg(habitOf(e.dataset.id)) : taskDlg(task(e.dataset.id))),
  yes: () => { const f = dlg.fn; closeDlg(); f(); },
  unplan: e => { setFlag(state.plans, e.dataset.id + '|' + e.dataset.date, false); commit(); },
  postpone: e => {
    const { id, date } = e.dataset, to = canPostpone(date, C().must[id].org[date]); if (!to) return;
    setFlag(state.checks, ck(id, date, 'p'), true, { to }); commit(); toast(`Moved to ${dLong(to)}.`);
  },
  unpostpone: e => { setFlag(state.checks, ck(e.dataset.id, e.dataset.date, 'p'), false); commit(); toast('Moved back.'); },
  stop: e => {
    const t = thing(e.dataset.id), now = today();
    t.end = t.type !== 'must' ? minS(addDays(mondayOf(now), 6), Y1) : isOn(state, ck(t.id, now, 'r')) ? now : addDays(now, -1);
    stamp(t); closeDlg(); commit(); toast(`${esc(t.name)} ${t.type !== 'must' ? 'stops after this week' : 'stopped'}. Its history and coins stay.`);
  },
  anyway: () => { const f = $('form[data-form=task]'); f.dataset.sure = '1'; f.requestSubmit(); },
  later: () => { // back to the form, with the start moved to the first Monday of next month
    const f = $('form[data-form=task]'), now = clampDate(today()), m = +now.slice(5, 7); f.dataset.sure = '1';
    f.elements.start.value = m < 12 ? firstMonday(`2027-${String(m + 1).padStart(2, '0')}`) : Y1;
    $('#many').innerHTML = '<p>Pick the day it starts, then create it.</p>'; $('.foot.end', f).hidden = false; f.elements.start.focus(); f.elements.start.scrollIntoView({ block: 'center' });
  },
  again: (e, sure) => {
    const t = thing(e.dataset.id), now = clampDate(today()), r = t.revs[t.revs.length - 1], bad = t.type === 'habit', n = bad ? 0 : running(t.space, now);
    if (n >= ENOUGH && sure !== true) return confirmDlg(`Start ${t.name} again?`, manyWords(n, t.space), 'Start anyway', () => ACT.again(e, true), false, 'Cancel');
    (bad ? state.habits : state.tasks).push(stamp({ ...t, id: uid(), start: now, end: null, revs: [{ ...r, from: now, ...(bad ? { base: null, set: null } : {}) }], createdAt: Date.now() })); closeDlg(); commit(); toast(`${esc(t.name)} starts again today.`);
  },
  del: e => {
    const t = thing(e.dataset.id), coins = C().earned[t.id], what = t.type === 'habit' ? 'marks' : 'check-offs';
    const go = () => { t.deleted = true; stamp(t); commit(); toast(`${esc(t.name)} deleted.`); };
    confirmDlg(`Delete ${t.name}?`, coins ? `Its ${what} disappear from the calendar, and the ${say(coins)} it earned leaves your purse. To keep them, use Stop instead.` : t.type === 'habit' ? 'Its marks disappear from the calendar and the report.' : 'It disappears from the calendar.', 'Delete', go);
  },
  newitem: e => itemDlg(null, e.dataset.val), edititem: e => itemDlg(state.shop.find(s => s.id === e.dataset.id)),
  delitem: e => { const i = state.shop.find(s => s.id === e.dataset.id); i.deleted = true; stamp(i); closeDlg(); commit(); toast(`${esc(i.name)} removed from the shop.`); },
  buy: e => buy(e.dataset.id, e),
  refund: e => { const b = state.buys.find(x => x.id === e.dataset.id); b.deleted = true; stamp(b); purse.busy = true; commit(); purse.to(C().balance, 0); toast(`${amt(b.price, '+')}<span>${esc(b.name)} returned</span>`); },
  export: e => (demo ? toast('Leave the demo to export your own data.') : download(e.dataset.val)),
  import: () => (demo ? toast('Leave the demo to import a file.') : pickFile()),
  merge: () => {
    if (soloPro()) dlg.data = readImport(syncFile(dlg.data, 'professional', today()));
    const { state: s, counts: n } = mergeState(state, dlg.data); state = s; broken = false; closeDlg(); commit();
    const w = [n.goals && plural(n.goals, 'goal'), n.todos && plural(n.todos, 'task or subtask', 'tasks or subtasks'), n.checks && plural(n.checks, 'check-off'), n.plans && plural(n.plans, 'scheduled day'), n.habits && plural(n.habits, 'bad habit'), n.tallies && plural(n.tallies, 'bad-habit mark'), n.notes && plural(n.notes, 'plan, review or note', 'plans, reviews or notes'), n.items && plural(n.items, 'shop item'), n.buys && plural(n.buys, 'purchase')].filter(Boolean);
    toast(w.length ? `Merged: ${w.join(', ')} added or updated.` : 'Everything in that file was already here.');
  },
  replace: () => { state = dlg.data; broken = false; closeDlg(); commit(); toast("Replaced with the file's data."); },
  erase: () => confirmDlg('Erase everything?', 'Every goal, task, bad habit, check-off, coin, note and shop item in this browser will be gone. ' + (connected() ? 'This device disconnects from Dropbox first, so the copy there and your other devices keep theirs.' : 'Only an exported file can bring them back.'), 'Erase everything', () => { if (connected()) unlink(); state = emptyState(); commit(); ui.dirtySince = 0; saveUi(); toast('Everything was erased.'); }),
  snooze: () => { ui.snooze = Date.now() + DAY; saveUi(); render(); },
  demo: startDemo, leave: leaveDemo,
  demoday: e => { const was = demo.today; demo.today = clampDate(addDays(was, +e.dataset.val)); if (ui.date === was) ui.date = demo.today; render(); }
};
function saveView() { if (!demo) saveUi(); }

const FORM = {
  focus: f => {
    const v = f.elements, goal = v.goal.value.trim(), id = dlg.id; if (!goal) { $('.err', f).textContent = 'Write the one goal for these six months.'; return v.goal.focus(); }
    const old = state.seasons.find(x => x.id === id), live = old && !old.deleted, miles = Array.from({ length: 5 }, (_, i) => { const text = v['m' + i].value.trim(); return { text, on: !!(text && live && old.miles[i].on) }; });
    const x = stamp({ id, space: id.slice(3), goal, on: !!(live && old.on), miles, updatedAt: old ? old.updatedAt : 0, deleted: false });
    state.seasons = state.seasons.filter(y => y.id !== id).concat(x); closeDlg(); commit(); toast('Focus saved.');
  },
  letter: f => {
    const text = f.elements.text.value.trim(); if (!text) { $('.err', f).textContent = 'Write a few lines first.'; return f.elements.text.focus(); }
    const L = state.letter; state.letter = stamp({ text, pct: +$('input[name=pct]:checked', f).value, from: L.text ? L.from : clampDate(today()), updatedAt: L.updatedAt }); closeDlg(); commit(); toast('Note saved. You will see it when you need it.');
  },
  joy: f => {
    const v = f.elements, name = v.name.value.trim(), date = v.date.value, inDlg = f.dataset.date === 'dlg', bad = m => { const e = $('.err', f); if (e) e.textContent = m; else toast(m); };
    if (!name) { bad('Write what it is first.'); return v.name.focus(); }
    if (!isDate(date) || date < Y0 || date > Y1) { bad('Pick a day in 2027.'); return v.date.focus(); }
    const kind = inDlg ? (v.first.checked ? 'first' : 'week') : f.dataset.kind, old = inDlg && dlg.id && state.joys.find(j => j.id === dlg.id);
    if (old) stamp(Object.assign(old, { name, date, kind })); else state.joys.push(stamp({ id: uid(), kind, name, date, deleted: false }));
    v.name.value = ''; if (inDlg) closeDlg(); commit(); toast(`${esc(name)}: ${dLong(date)}.`);
  },
  review: f => {
    const way = f.elements.way.value.trim(), change = f.elements.change.value.trim(), key = f.dataset.date, o = state.reviews[key];
    if (!way && !change && !o) { $('.err', f).textContent = 'Answer at least one of the two.'; return f.elements.way.focus(); }
    state.reviews[key] = { way, change, at: Math.max(Date.now(), (o ? o.at : 0) + 1) }; $$('textarea', f).forEach(x => { x.value = x.defaultValue; }); commit(); toast(change ? 'Saved. What you want to change shows on the Week page.' : 'Saved.');
  },
  moment: f => {
    const text = f.elements.text.value.trim(), d = f.dataset.date, o = state.moments[d]; if (!text && !o) return f.elements.text.focus();
    state.moments[d] = { text, at: Math.max(Date.now(), (o ? o.at : 0) + 1) }; ui.editMoment = false; f.elements.text.value = f.elements.text.defaultValue; commit(); toast(text ? `Saved. You'll read it again on ${halfOf(d) === 'H1' ? 'July 1' : 'January 1'}.` : 'Removed.');
  },
  plan: f => { const t = task(f.elements.id.value); setFlag(state.plans, t.id + '|' + f.dataset.date, true); commit(); toast(`${esc(t.name)} added to ${dShort(f.dataset.date)}.`); },
  once: f => {
    const name = f.elements.name.value.trim(), reward = readMoney(f, 'pay'), d = f.dataset.date;
    if (!name || !reward) { $('.err', f).textContent = name ? 'Set how much it pays, at least 1 silver.' : 'Give it a name.'; (name ? f.elements.pay_s : f.elements.name).focus(); return; }
    state.tasks.push(stamp({ id: uid(), type: 'once', space: ui.space, name, icon: 'star', note: '', start: d, end: null, date: d, revs: [{ from: Y0, reward, target: 1, days: [], bad: f.elements.bad.value.trim(), skipHol: false }], createdAt: Date.now(), deleted: false }));
    $$('input', f).forEach(i => { i.value = ''; }); commit(); toast(`${esc(name)} added to ${dShort(d)}.`);
  },
  task: f => {
    const v = f.elements, type = v.type.value, name = v.name.value.trim(), reward = readMoney(f, 'pay'), bad = m => { $('.err', f).textContent = m; };
    if (!name) { bad('Give the goal a name.'); return v.name.focus(); }
    if (!reward) { bad('Set how much it pays, at least 1 silver.'); return v.pay_s.focus(); }
    const old = dlg.id && task(dlg.id), now = clampDate(today());
    const rev = { reward, target: type === 'weekly' ? +v.target.value : 1, days: type === 'must' ? $$('input[name=days]:checked', f).map(i => +i.value) : [], bad: v.bad.value.trim(), skipHol: type === 'must' && v.skipHol.checked };
    const base = { name, note: v.note.value.trim(), space: $('input[name=space]:checked', f).value, icon: readIcon(f, 'star') };
    if (type === 'once') {
      const d = v.date.value; if (!isDate(d) || d < Y0 || d > Y1) { bad('Pick a day in 2027.'); return v.date.focus(); }
      Object.assign(old, base, { date: d, start: d, revs: [{ ...rev, from: Y0 }] }); stamp(old);
    } else {
      const begun = old && old.start <= today() && today() >= Y0;
      const start = begun ? old.start : v.start.value;
      if (!isDate(start) || start < Y0 || start > Y1) { bad('Pick a start day in 2027.'); return v.start.focus(); }
      const n = old ? 0 : running(base.space, start);
      if (n >= ENOUGH && f.dataset.sure !== '1') {
        $('#many').innerHTML = `<p><b>${manyWords(n, base.space)}</b></p><div class="foot"><button type="button" class="btn main" data-act="anyway">Create anyway</button><button type="button" class="btn" data-act="later">Start it later</button><button type="button" class="btn" data-act="close">Cancel</button></div>`;
        $('#many').hidden = false; $('.foot.end', f).hidden = true; $('#many .btn').focus(); return;
      }
      if (!old) state.tasks.push(stamp({ id: uid(), type, ...base, start, end: null, date: null, revs: [{ ...rev, from: start }], createdAt: Date.now(), deleted: false }));
      else {
        Object.assign(old, base);
        if (begun) { const a = JSON.stringify({ ...old.revs[old.revs.length - 1], from: '' }), b = JSON.stringify({ ...rev, from: '' }); if (ordered(a) !== ordered(b)) setRev(old, rev, type === 'weekly' ? maxS(mondayOf(now), old.start) : now); }
        else { old.start = start; old.revs = [{ ...rev, from: start }]; }
        stamp(old);
      }
    }
    closeDlg(); commit(); toast(`${esc(name)} ${old ? 'saved' : 'created'}.`);
  },
  habit: f => {
    const v = f.elements, name = v.name.value.trim(), bad = m => { $('.err', f).textContent = m; }, old = dlg.id && habitOf(dlg.id), now = clampDate(today());
    if (!name) { bad('Give the bad habit a name.'); return v.name.focus(); }
    const kind = $('input[name=ckind]:checked', f).value, value = whole(v.cut.value);
    if (value === null || (kind === 'p' && value > 100)) { bad(value === null ? 'Set how much to cut every two weeks. Use 0 for no reduction.' : 'A percentage goes up to 100.'); return v.cut.focus(); }
    const base = { name, note: v.note.value.trim(), space: $('input[name=space]:checked', f).value, icon: readIcon(f, 'down') }, rev = { reward: readMoney(f, 'pay'), cut: { kind, value }, base: null, set: null };
    if (dlg.begun) {
      const last = old.revs[old.revs.length - 1], from = mondayOf(now), g = whole(v.goal.value), changed = g !== null && g !== dlg.goal;
      Object.assign(old, base); rev.base = old.revs[0].base; rev.set = changed ? g : last.from === from ? last.set : null;
      if (changed || last.reward !== rev.reward || last.cut.kind !== kind || last.cut.value !== value) setRev(old, rev, from);
      stamp(old);
    } else {
      const start = v.start.value; if (!isDate(start) || start < Y0 || start > Y1) { bad('Pick a start day in 2027.'); return v.start.focus(); }
      rev.base = whole(v.base.value); rev.from = start;
      if (old) stamp(Object.assign(old, base, { start, revs: [rev] }));
      else state.habits.push(stamp({ id: uid(), type: 'habit', ...base, start, end: null, revs: [rev], createdAt: Date.now(), deleted: false }));
    }
    closeDlg(); commit(); toast(`${esc(name)} ${old ? 'saved' : 'added'}.`);
  },
  item: f => {
    const name = f.elements.name.value.trim(), price = readMoney(f, 'price'), bad = m => { $('.err', f).textContent = m; };
    if (!name) { bad('Give the item a name.'); return f.elements.name.focus(); }
    if (!price) { bad('Set a price, at least 1 silver.'); return f.elements.price_s.focus(); }
    const old = dlg.id && state.shop.find(s => s.id === dlg.id), v = { name, price, icon: readIcon(f, 'gift') };
    if (old) stamp(Object.assign(old, v)); else state.shop.push(stamp({ id: uid(), ...v, deleted: false }));
    closeDlg(); commit(); toast(`${esc(name)} ${old ? 'saved' : 'is in the shop'}.`);
  },
  names: f => {
    const n = state.settings.names, d = { p: 'Platinum', g: 'Gold', s: 'Silver' };
    for (const k of 'pgs') n[k] = f.elements[k].value.trim() || d[k];
    stamp(state.settings); commit(); toast('Coin names saved.');
  }
};
const ordered = s => { const o = JSON.parse(s); return JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])); };

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) { if (!el.disabled) ACT[el.dataset.act](el); return; }
  if (e.target.id === 'dlg' && dlg && ['day', 'purse', 'moments'].includes(dlg.kind)) closeDlg();
});
document.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.dataset.form](e.target); });
document.addEventListener('input', e => {
  if (e.target.closest('form[data-form=task]')) syncTask();
  if (e.target.closest('form[data-form=habit]')) syncHabit();
  if (e.target.name === 'emoji' && e.target.value) $$('input[name=icon]', e.target.form).forEach(i => { i.checked = false; });
  if (e.target.name === 'icon') e.target.form.elements.emoji.value = '';
});
document.addEventListener('change', e => { if (e.target.dataset.change === 'postpone') { state.settings.postpone = e.target.value; stamp(state.settings); commit(); toast('Saved.'); } });
window.addEventListener('storage', e => { if (e.key === SKEY) { let l = null; try { l = JSON.parse(e.newValue || 'null'); } catch (x) { /* gone */ } if (!WEB || !APPKEY) return; if (l && link && l.refresh === link.refresh) Object.assign(link, l); else link = l; return render(); } if (e.key !== KEY) return; const s = state, u = ui; state = emptyState(); load(); ui = { ...u, lastExport: ui.lastExport, dirtySince: ui.dirtySince }; if (demo) { demo.back = state; state = s; } else { ver++; render(); } });

function boot() {
  document.body.insertAdjacentHTML('afterbegin', COIN_DEFS);
  $('#dlg').addEventListener('close', () => { if (!$('#dlg').open) { dlg = null; fxTop = false; } });
  load(); ui.date = clampDate(today());
  if (!VIEWS[ui.view]) ui.view = 'day';
  render();
  let seen = today(), late = evening();
  bootSync();
  const roll = () => { const t = today(), e = evening(); if (demo || (t === seen && e === late)) return; late = e; if (ui.date === clampDate(seen)) ui.date = clampDate(t); seen = t; if (!$('#dlg').open || (dlg && dlg.kind === 'day')) render(); };
  setInterval(roll, 3e4); document.addEventListener('visibilitychange', roll);
}
