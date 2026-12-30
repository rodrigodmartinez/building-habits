/* ---------- Rules engine: dates, tracking, pay, merge ---------- */
const Y0 = '2027-01-01', Y1 = '2027-12-31';
const HOL = {
  '2027-01-01': "New Year's Day",
  '2027-03-26': 'Good Friday',
  '2027-04-21': 'Tiradentes',
  '2027-05-01': 'Labour Day',
  '2027-09-07': 'Independence Day',
  '2027-10-12': 'Nossa Senhora Aparecida',
  '2027-11-02': 'Finados',
  '2027-11-15': 'Republic Day',
  '2027-11-20': 'Consciência Negra',
  '2027-12-25': 'Christmas'
};
const DAY = 864e5;
const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const toT = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const toS = t => new Date(t).toISOString().slice(0, 10);
const addDays = (s, n) => toS(toT(s) + n * DAY);
const diffDays = (a, b) => Math.round((toT(b) - toT(a)) / DAY);
const wd = s => ((new Date(toT(s)).getUTCDay() + 6) % 7) + 1; // Monday = 1, Sunday = 7
const mondayOf = s => addDays(s, 1 - wd(s));
const clampDate = s => (s < Y0 ? Y0 : s > Y1 ? Y1 : s);
const maxS = (a, b) => (a > b ? a : b);
const minS = (a, b) => (a < b ? a : b);
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(toT(s)) && toS(toT(s)) === s;

/* Every date the app can touch, with its weekday, so the yearly walk stays cheap. */
const DATES = [], WDAY = {};
for (let d = Y0; d <= Y1; d = addDays(d, 1)) { DATES.push(d); WDAY[d] = wd(d); }

/* First day after `d` that is neither a Sunday nor a national holiday. */
function nextBadDay(d) {
  do d = addDays(d, 1); while (wd(d) === 7 || HOL[d]);
  return d;
}

/* The bad day can move from Friday to Monday, and on no other day.
   mode 'due':    the bad day itself falls on a Friday.
   mode 'missed': the task was missed on a Friday. */
function postponeTarget(origin, due, mode) {
  const friday = mode === 'missed' ? origin : due;
  if (wd(friday) !== 5) return null;
  let to = addDays(friday, 3);
  while (wd(to) === 7 || HOL[to]) to = addDays(to, 1);
  return to > due && to <= Y1 ? to : null;
}

const badPay = r => Math.ceil(r * 10 / 100);
const samePay = r => Math.ceil(r * 35 / 100); // bad day version done on the day itself
const extraPay = r => Math.ceil(r * 130 / 100);
const earlyBonus = sum => Math.ceil(sum * 20 / 100);

const ck = (id, date, kind) => id + '|' + date + '|' + kind;
const isOn = (st, key) => !!(st.checks[key] && st.checks[key].on);
const timeOn = (st, id, d) => isOn(st, ck(id, d, 'r')) || isOn(st, ck(id, d, 's')); // one time of a weekly goal, in full or in its bad day version

function emptyState() {
  return {
    tasks: [], todos: [], checks: {}, plans: {}, habits: [], tallies: {}, seasons: [], joys: [], moments: {}, reviews: {}, flags: {}, picks: {}, letter: { text: '', pct: 50, from: Y0, updatedAt: 0 }, shop: [], buys: [], carry: {},
    settings: { names: { p: 'Platinum', g: 'Gold', s: 'Silver' }, postpone: 'due', updatedAt: 0 }
  };
}

function revAt(t, date) {
  let r = t.revs[0];
  for (const x of t.revs) if (x.from <= date) r = x;
  return r;
}
function setRev(t, rev, from) {
  if (from <= t.revs[0].from) t.revs = [{ ...rev, from: minS(from, t.revs[0].from) }];
  else t.revs = t.revs.filter(r => r.from < from).concat({ ...rev, from });
}

function isScheduled(st, t, d, rv) {
  if (t.type === 'once') return d === t.date;
  const p = st.plans[t.id + '|' + d];
  if (p && p.on && d >= t.start) return true;
  return d >= t.start && d <= (t.end || Y1) && rv.days.includes(WDAY[d]) && !(rv.skipHol && HOL[d]);
}

/* Walk a must-do (or one-off) through the year.
   org[date]  one record per day the task was due: planned | todo | done | owed | bad | missed
   due[date]  the original dates whose bad day version lands on this date
   It goes one day at a time, because a finished day can excuse what was left over:
   open() reads what was done, close() settles what wasn't. */
function mustWalker(st, t, today) {
  const org = {}, due = {}, lines = [], first = t.type === 'once' ? t.date : t.start;
  let miss = null, was = false; // was: excused the last time it came up
  return {
    t, org, due, lines,
    open(d) {
      miss = null;
      if (d < first) return;
      const pend = due[d] || [];
      for (const o of pend) {
        const x = org[o];
        if (d <= today && isOn(st, ck(t.id, o, 'b'))) {
          x.status = 'bad';
          lines.push({ date: d, id: t.id, kind: 'bad', silver: badPay(x.reward) });
        } else x.status = d < today ? 'missed' : 'owed';
      }
      const rv = revAt(t, d);
      if (!isScheduled(st, t, d, rv)) return;
      const reg = isOn(st, ck(t.id, d, 'r'));
      const same = !reg && !!rv.bad && d <= today && isOn(st, ck(t.id, d, 's'));
      if (pend.length && !reg && !same) return; // the bad day version replaces the normal one
      const x = org[d] = { reward: rv.reward, bad: rv.bad, status: 'todo', due: null, baseDue: null, locked: was };
      if (d > today) x.status = 'planned';
      else if (reg) {
        x.status = 'done'; was = false;
        lines.push({ date: d, id: t.id, kind: 'done', silver: rv.reward });
      } else if (same) {
        x.status = 'bad'; x.same = true; was = false;
        lines.push({ date: d, id: t.id, kind: 'same', silver: samePay(rv.reward) });
      } else if (d < today) miss = x;
    },
    asks: d => !!(org[d] || (due[d] || []).length),
    done(d) { // everything this task asked for on that day
      const x = org[d], pend = due[d] || [];
      return !!(x || pend.length) && (!x || x.status === 'done' || !!x.same) && pend.every(o => org[o].status === 'bad');
    },
    close(d, finishedDay, picked) {
      const x = miss; if (!x) return;
      if (finishedDay && !picked && !was && t.type === 'must') { x.status = 'excused'; was = true; return; }
      was = false;
      const base = nextBadDay(d);
      if (!x.bad || base > Y1) { x.status = 'missed'; return; }
      const p = st.checks[ck(t.id, d, 'p')];
      const to = p && p.on && isDate(p.to) && p.to >= base && p.to <= Y1 ? p.to : base;
      x.status = 'owed'; x.due = to; x.baseDue = base;
      (due[to] = due[to] || []).push(d);
    }
  };
}
function trackMust(st, t, today) { // one task alone, with no finished days
  const w = mustWalker(st, t, today);
  for (const d of DATES) { w.open(d); w.close(d, false, false); }
  return w;
}

/* A side's must-dos together, with the finished days that connect them. A day is
   finished when every task picked for it was done. */
function trackSide(st, space, tasks, today) {
  const walk = tasks.filter(t => t.type !== 'weekly').map(t => mustWalker(st, t, today)), by = new Map(walk.map(w => [w.t.id, w])), all = new Map(tasks.map(t => [t.id, t])), day = {};
  for (const d of DATES) {
    for (const w of walk) w.open(d);
    const rec = st.picks[space + '|' + d], ids = rec ? rec.ids.filter(id => (by.has(id) ? by.get(id).asks(d) : all.has(id))) : [];
    const fin = d <= today && ids.length > 0 && ids.every(id => (by.has(id) ? by.get(id).done(d) : timeOn(st, id, d)));
    if (ids.length) day[d] = { ids, done: fin };
    for (const w of walk) w.close(d, fin, ids.includes(w.t.id));
  }
  return { by, day };
}

/* Finished days also give weekly goals some slack: one pass per finished day, shared by the
   side's goals. A pass covers one missing time, up to half of a goal, and never two weeks running. */
function excuseWeeks(tasks, week, day) {
  for (const m of WEEKS) {
    let passes = 0;
    for (let i = 0; i < 7; i++) { const x = day[addDays(m, i)]; if (x && x.done) passes++; }
    if (!passes) continue;
    const short = tasks.filter(t => week[t.id] && week[t.id][m] && week[t.id][m].status === 'incomplete').map(t => {
      const w = week[t.id][m], p = week[t.id][addDays(m, -7)];
      return { id: t.id, w, n: w.target - w.checks.length, ok: !(p && p.status === 'excused') };
    }).filter(x => x.ok && x.n <= Math.floor(x.w.target / 2)).sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : 1));
    for (const x of short) if (x.n <= passes) { x.w.status = 'excused'; x.w.covered = x.n; passes -= x.n; }
  }
}

/* What today's three would be. Excused goals come first and stay in; then bad day versions,
   must-dos, weekly goals planned for the day and weekly goals with no spare days left. */
function autoPicks(st, c, space, d) {
  const order = [], locked = [], must = [], extra = [], open = [];
  const mine = st.tasks.filter(t => !t.deleted && t.space === space).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  for (const t of mine) {
    if (t.type === 'weekly') {
      const w = c.week[t.id][mondayOf(d)]; if (!w || !w.days.includes(d)) continue;
      const before = w.checks.filter(x => x < d).length, need = w.target - before, left = w.days.filter(x => x >= d).length, p = c.week[t.id][addDays(mondayOf(d), -7)], pl = st.plans[t.id + '|' + d];
      if (p && p.status === 'excused' && !before) locked.push(t.id);
      else if (pl && pl.on) extra.unshift(t.id);
      else if (need > 0 && need >= left) extra.push(t.id);
      else if (need > 0) open.push({ id: t.id, r: need / left });
      order.push(t.id);
    } else {
      const m = c.must[t.id], x = m.org[d], pend = (m.due[d] || []).length;
      if (!x && !pend) continue;
      order.push(t.id);
      if (x && x.locked) locked.push(t.id); else must.push({ id: t.id, r: pend ? 0 : 1 });
    }
  }
  must.sort((a, b) => a.r - b.r);
  let ids = [...locked, ...must.map(x => x.id), ...extra].slice(0, 3);
  if (!ids.length && open.length) ids = [open.sort((a, b) => b.r - a.r)[0].id];
  return { ids, locked: locked.slice(0, 3), pool: order, min: Math.max(1, Math.min(3, locked.length + must.length)) };
}

/* One week of a weekly goal. A week cut short by the start of the goal or
   the edge of the year asks for a proportional share of the target. */
function trackWeek(st, t, mon, today) {
  const lo = maxS(t.start, Y0), hi = minS(t.end || Y1, Y1), days = [];
  for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d >= lo && d <= hi) days.push(d); }
  if (!days.length) return null;
  const rv = revAt(t, addDays(mon, 6)), full = rv.target;
  const target = Math.min(days.length, Math.ceil(full * days.length / 7));
  const last = days[days.length - 1];
  const checks = days.filter(d => d <= today && timeOn(st, t.id, d)), light = checks.filter(d => !isOn(st, ck(t.id, d, 'r')));
  const nth = checks[target - 1];
  const early = !!nth && nth < last; // a 7-times goal can only finish on Sunday, so it is never early
  const lines = []; let paid = 0;
  checks.forEach((d, i) => { // a bad day version is one of the times and always pays 35%, so the early bonus shrinks with it
    const [kind, silver] = light.includes(d) ? ['same', samePay(rv.reward)] : i < target ? ['done', rv.reward] : ['extra', extraPay(rv.reward)];
    lines.push({ date: d, id: t.id, kind, silver });
    if (i < target) paid += silver;
    if (i === target - 1 && early) lines.push({ date: d, id: t.id, kind: 'early', silver: earlyBonus(paid) });
  });
  const status = checks.length >= target ? 'complete' : last < today ? 'incomplete' : 'open';
  return { mon, days, last, full, target, reward: rv.reward, bad: rv.bad, checks, light, early, lines, status, started: days[0] <= today };
}

const FIRST_MON = mondayOf(Y0), WEEKS = [];
for (let m = FIRST_MON; m <= Y1; m = addDays(m, 7)) WEEKS.push(m);

/* ---------- Bad habits ----------
   Counted per day. The weekly goal is a ceiling that drops every two weeks, but
   only after two weeks in a row (one block) at or under it. Blocks start on the
   first Monday on or after the habit's start. Each finished week at or under the
   goal pays the habit's reward on the last day of that week. */
const lowerGoal = (g, cut) => Math.max(0, cut.kind === 'p' ? Math.floor(g * (100 - cut.value) / 100) : g - cut.value);

function trackHabit(h, days, today) {
  const weeks = {}, blocks = [], lines = [], end = minS(h.end || Y1, Y1);
  const first = wd(h.start) === 1 ? h.start : addDays(mondayOf(h.start), 7);
  let goal = null, block = null;
  for (let m = mondayOf(h.start); m <= end && m <= today; m = addDays(m, 7)) {
    const last = minS(addDays(m, 6), end), lead = m < first, rv = revAt(h, addDays(m, 6));
    let n = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(m, i); if (d >= h.start && d <= last && d <= today) n += Math.max(0, days[d] || 0); }
    if (m === first && goal === null && h.revs[0].base !== null) goal = lowerGoal(h.revs[0].base, h.revs[0].cut);
    const set = h.revs.find(x => x.from === m && x.set !== null);
    if (set) goal = set.set;
    const w = weeks[m] = { mon: m, last, n, goal: lead ? null : goal, over: last < today, reward: rv.reward, lead };
    w.status = w.goal === null ? 'count' : n > w.goal ? 'over' : w.over ? 'met' : 'open';
    if (w.status === 'met' && w.reward) lines.push({ date: last, id: h.id, kind: 'goal', silver: w.reward });
    if (lead) continue;
    if (!block) blocks.push(block = { from: m, to: minS(addDays(m, 13), end), weeks: [], next: null });
    block.weeks.push(w); block.goal = w.goal;
    const cut = revAt(h, addDays(block.from, 14)).cut, done = block.weeks.length === 2 && w.over;
    if (goal === null) {
      const sum = block.weeks.reduce((a, x) => a + x.n, 0);
      block.status = 'count';
      if (done && sum > 0) { block.avg = Math.round(sum / 2); goal = lowerGoal(block.avg, cut); }
      block.next = done ? goal : null;
    } else {
      const over = block.weeks.some(x => x.status === 'over');
      block.status = over ? 'over' : done ? 'met' : 'open';
      block.next = over ? goal : lowerGoal(goal, cut);
      if (done && !over) goal = block.next;
    }
    if (block.weeks.length === 2) block = null;
  }
  return { weeks, blocks, lines, first, goal };
}

/* Everything the screens need, worked out from the raw check-offs each time. */
function compute(st, today) {
  const must = {}, week = {}, habit = {}, count = {}, byId = {}, earned = {};
  const day = {};
  let lines = [];
  for (const space of ['personal', 'professional']) {
    const ts = st.tasks.filter(t => !t.deleted && t.space === space), side = trackSide(st, space, ts, today);
    day[space] = side.day;
    for (const [id, w] of side.by) must[id] = w;
    for (const t of ts) if (t.type === 'weekly') { const w = week[t.id] = {}; for (const m of WEEKS) { const i = trackWeek(st, t, m, today); if (i) w[m] = i; } }
    excuseWeeks(ts.filter(t => t.type === 'weekly'), week, side.day);
  }
  for (const t of st.tasks) {
    byId[t.id] = t; earned[t.id] = 0;
    if (t.deleted) continue;
    let own = [];
    if (t.type === 'weekly') for (const m in week[t.id]) own = own.concat(week[t.id][m].lines); else own = must[t.id].lines;
    earned[t.id] = own.reduce((a, l) => a + l.silver, 0);
    lines = lines.concat(own);
  }
  for (const k in st.tallies) {
    const [id, d] = k.split('|'), c = count[id] = count[id] || {};
    c[d] = (c[d] || 0) + st.tallies[k].n;
  }
  for (const h of st.habits) {
    byId[h.id] = h; earned[h.id] = 0;
    if (h.deleted) continue;
    habit[h.id] = trackHabit(h, count[h.id] || {}, today);
    earned[h.id] = habit[h.id].lines.reduce((a, l) => a + l.silver, 0);
    lines = lines.concat(habit[h.id].lines);
  }
  let balance = 0;
  for (const l of lines) balance += l.silver;
  for (const id in st.carry) if (!byId[id]) balance += st.carry[id].silver;
  for (const b of st.buys) if (!b.deleted) balance -= b.price;
  return { must, week, day, habit, count, byId, earned, lines, balance, today };
}

/* ---------- Looking back ---------- */
const flagOn = (st, key) => !!(st.flags[key] && st.flags[key].on);

/* How much of what was planned between two dates got finished. Must-dos count per
   day, weekly goals per time asked for. Misses that can still be made up are left out, and so is
   everything a finished day excused. */
function finished(c, lo, hi, space) {
  let fin = 0, tot = 0;
  for (const id in c.must) {
    if (space && c.byId[id].space !== space) continue;
    for (const d in c.must[id].org) if (d >= lo && d <= hi && d < c.today) {
      const x = c.must[id].org[d].status;
      if (x === 'done' || x === 'bad') { fin++; tot++; } else if (x === 'missed') tot++;
    }
  }
  for (const id in c.week) {
    if (space && c.byId[id].space !== space) continue;
    for (const m in c.week[id]) { const w = c.week[id][m]; if (w.status === 'excused') continue; if (w.last >= lo && w.last <= hi && w.last < c.today) { fin += Math.min(w.checks.length, w.target); tot += w.target; } }
  }
  return { fin, tot };
}

/* Days between the first missed day and the next time the goal was done, one gap per slip. */
function comebacks(trk, today) {
  const back = new Set(trk.lines.map(l => l.date)), gaps = [];
  let open = null;
  for (const d of DATES) {
    if (d > today) break;
    if (open && back.has(d)) { gaps.push({ from: open, days: diffDays(open, d) }); open = null; }
    const x = trk.org[d];
    if (!open && x && (x.status === 'missed' || x.status === 'owed' || (x.status === 'bad' && !x.same))) open = d;
  }
  return { gaps, away: open ? diffDays(open, today) : 0 };
}

const HALF = {
  H1: { from: '2027-01-01', to: '2027-06-30', middle: '2027-02-15', months: ['01', '02', '03', '04', '05', '06'].map(m => '2027-' + m) },
  H2: { from: '2027-07-01', to: '2027-12-31', middle: '2027-08-16', months: ['07', '08', '09', '10', '11', '12'].map(m => '2027-' + m) }
};
const halfOf = d => (d <= HALF.H1.to ? 'H1' : 'H2');
const monthEnd = ym => (ym === '2027-12' ? Y1 : addDays(`2027-${String(+ym.slice(5) + 1).padStart(2, '0')}-01`, -1));
const firstMonday = ym => { const d = ym + '-01'; return wd(d) === 1 ? d : addDays(mondayOf(d), 7); };

/* Reasons to show the note to yourself: the latest bad week, the latest bad month,
   and the boring stretch about six weeks into a half-year. Acknowledging a week or a
   month also settles every earlier one. */
function roughPatch(st, c) {
  const L = st.letter, today = c.today, out = [];
  if (!L.text) return out;
  const low = (u, min) => u.tot >= min && u.fin * 100 < L.pct * u.tot;
  for (const m of [...WEEKS].reverse()) {
    const last = minS(addDays(m, 6), Y1);
    if (last >= today || m < Y0) continue;
    if (last < L.from || flagOn(st, 'ack|week|' + m)) break;
    const u = finished(c, m, last);
    if (low(u, 3)) { out.push({ kind: 'week', at: m, last, ...u }); break; }
  }
  for (const ym of HALF.H1.months.concat(HALF.H2.months).reverse()) {
    const last = monthEnd(ym);
    if (last >= today) continue;
    if (last < L.from || flagOn(st, 'ack|month|' + ym)) break;
    const u = finished(c, ym + '-01', last);
    if (low(u, 5)) { out.push({ kind: 'month', at: ym, last, ...u }); break; }
  }
  for (const id in HALF) { const d = HALF[id].middle; if (today >= d && today <= addDays(d, 27) && L.from < d && !flagOn(st, 'ack|middle|' + id)) out.push({ kind: 'middle', at: id }); }
  return out;
}
/* The keys to set when the note is acknowledged. */
function ackKeys(reasons, today) {
  return reasons.map(x => {
    if (x.kind === 'week') return 'ack|week|' + [...WEEKS].reverse().find(m => minS(addDays(m, 6), Y1) < today);
    if (x.kind === 'month') return 'ack|month|' + HALF.H1.months.concat(HALF.H2.months).reverse().find(ym => monthEnd(ym) < today);
    return 'ack|middle|' + x.at;
  });
}

/* ---------- Moving data between computers ---------- */
const VERSION = 8; // raise it when the file gains fields, so older copies don't strip them while syncing
const SHARED = /^ack\|(quote|heart|start)\|/; // dates only, so they may travel with either side
function exportData(st, scope, today) {
  const c = compute(st, today);
  const tasks = scope === 'all' ? st.tasks : st.tasks.filter(t => t.space === scope);
  const habits = scope === 'all' ? st.habits : st.habits.filter(h => h.space === scope);
  const ids = new Set(tasks.concat(habits).map(t => t.id));
  const pick = o => Object.fromEntries(Object.entries(o).filter(([k]) => ids.has(k.split('|')[0])));
  const carry = {};
  for (const id in st.carry) if (!c.byId[id]) carry[id] = st.carry[id];
  // Goals left out of the file travel as a bare coin total, with no name or dates.
  for (const t of st.tasks.concat(st.habits)) if (!ids.has(t.id)) carry[t.id] = { silver: c.earned[t.id], at: Date.now() };
  // Private things (good moments, plans to look forward to, the note to yourself) never go in a professional export.
  const own = scope !== 'professional', part = o => Object.fromEntries(Object.entries(o).filter(([k]) => scope === 'all' || k.includes(scope)));
  const more = {
    seasons: scope === 'all' ? st.seasons : st.seasons.filter(x => x.space === scope), todos: scope === 'all' ? st.todos : st.todos.filter(x => x.space === scope), reviews: part(st.reviews), picks: part(st.picks),
    joys: own ? st.joys : [], moments: own ? st.moments : {}, flags: own ? st.flags : Object.fromEntries(Object.entries(st.flags).filter(([k]) => scope === 'all' || k.includes(scope) || SHARED.test(k))), letter: own ? st.letter : emptyState().letter
  };
  return {
    app: 'coin-keep', name: 'Building Habits', version: VERSION, year: 2027, scope, exportedAt: new Date().toISOString(),
    data: { tasks, checks: pick(st.checks), plans: pick(st.plans), habits, tallies: pick(st.tallies), ...more, shop: st.shop, buys: st.buys, carry, settings: st.settings }
  };
}

/* ---------- Dates of tasks ----------
   A recurring task has rep { k: 'w', on: weekdays } or { k: 'm', on: [day of the month] }. Its dates start at `from`,
   and `cov` is the last one already done. Nothing has to be written when it comes back: that follows from today's date. */
const daysIn = d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
const isOcc = (rep, d) => (rep.k === 'w' ? rep.on.includes(wd(d)) : +d.slice(8) === Math.min(rep.on[0], daysIn(d))); // day 31 is the last day of a shorter month
const nextOcc = (rep, d) => { while (!isOcc(rep, d)) d = addDays(d, 1); return d; };
const lastOcc = (rep, d) => { while (!isOcc(rep, d)) d = addDays(d, -1); return d; };
function okRep(r) {
  const top = r && r.k === 'w' ? 7 : r && r.k === 'm' ? 31 : 0, on = top && Array.isArray(r.on) ? [...new Set(r.on.map(Number))].filter(n => Number.isInteger(n) && n >= 1 && n <= top).sort((a, b) => a - b) : [];
  return on.length ? { k: r.k, on: r.k === 'm' ? on.slice(0, 1) : on } : null;
}
/* due: its date. near: time to look at it, counting the days of warning. over: the date has passed.
   show: a recurring task is on the page, because it is near or already being worked on. */
function whenOf(x, today) {
  if (!x.rep) { const from = x.due && addDays(x.due, -x.lead); return { due: x.due, from, near: !!x.due && x.st !== 'done' && today >= from, over: !!x.due && x.st !== 'done' && today > x.due, show: true }; }
  const due = nextOcc(x.rep, x.cov ? maxS(x.from, addDays(x.cov, 1)) : x.from);
  const from = maxS(addDays(due, -x.lead), addDays(lastOcc(x.rep, addDays(due, -1)), 1)), near = today >= from; // never before the date before it is behind you
  return { due, from, near, over: today > due, show: near || x.st !== 'todo' };
}
/* Which date a "done" is for: everything up to today, or the next one when it is done early. */
const covers = (x, today) => { const d = whenOf(x, today).due; return d <= today ? lastOcc(x.rep, today) : d; };

/* Rebuild an imported file field by field, so a damaged or edited file can't break the app. */
function readImport(raw) {
  if (!raw || !['coin-keep', 'building-habits'].includes(raw.app) || !raw.data) throw new Error('format');
  const d = raw.data, out = emptyState();
  const str = (v, n, dflt = '') => (typeof v === 'string' ? v.slice(0, n) : dflt);
  const num = (v, lo, hi, dflt) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : dflt);
  const okId = v => typeof v === 'string' && /^[\w-]{4,40}$/.test(v);
  const arr = v => (Array.isArray(v) ? v : []);
  const at = v => num(v, 0, 9e15, 0);
  for (const t of arr(d.tasks)) {
    if (!t || !okId(t.id) || !['weekly', 'must', 'once'].includes(t.type)) continue;
    const revs = arr(t.revs).filter(r => r && isDate(r.from)).map(r => ({
      from: r.from, reward: num(r.reward, 1, 1e8, 1), target: num(r.target, 1, 7, 1),
      days: [...new Set(arr(r.days).map(Number).filter(x => x >= 1 && x <= 7))].sort(),
      bad: str(r.bad, 160), skipHol: !!r.skipHol
    })).sort((a, b) => (a.from < b.from ? -1 : 1));
    const start = isDate(t.start) ? clampDate(t.start) : Y0;
    if (!revs.length || (t.type === 'once' && !isDate(t.date))) continue;
    out.tasks.push({
      id: t.id, type: t.type, space: t.space === 'professional' ? 'professional' : 'personal',
      name: str(t.name, 60, 'Untitled'), icon: str(t.icon, 16), note: str(t.note, 400), start,
      end: isDate(t.end) ? t.end : null, date: t.type === 'once' ? clampDate(t.date) : null, revs,
      createdAt: at(t.createdAt), updatedAt: at(t.updatedAt), deleted: !!t.deleted
    });
  }
  // The Tasks page. A subtask is an entry of its own that points up to its task, so two devices can each change one.
  for (const x of arr(d.todos)) if (x && okId(x.id)) { const up = okId(x.up) ? x.up : null, rep = up ? null : okRep(x.rep); out.todos.push({
    id: x.id, up, space: x.space === 'professional' ? 'professional' : 'personal', text: str(x.text, 300), note: str(x.note, 3000),
    st: ['doing', 'wait'].includes(x.st) || (x.st === 'done' && !rep) ? x.st : 'todo', stAt: at(x.stAt), createdAt: at(x.createdAt), updatedAt: at(x.updatedAt), deleted: !!x.deleted,
    due: !up && !rep && isDate(x.due) ? x.due : null, lead: num(x.lead, 0, 60, 0), rep, from: rep ? (isDate(x.from) ? x.from : Y0) : null, cov: rep && isDate(x.cov) ? x.cov : null, doneAt: at(x.doneAt)
  }); }
  for (const h of arr(d.habits)) {
    if (!h || !okId(h.id)) continue;
    const opt = v => (v === null || v === undefined || v === '' ? null : num(v, 0, 9999, null));
    const revs = arr(h.revs).filter(x => x && isDate(x.from)).map(x => {
      const c = x.cut || {}, kind = c.kind === 'p' ? 'p' : 'n';
      return { from: x.from, reward: num(x.reward, 0, 1e8, 0), cut: { kind, value: num(c.value, 0, kind === 'p' ? 100 : 9999, 1) }, base: opt(x.base), set: opt(x.set) };
    }).sort((a, b) => (a.from < b.from ? -1 : 1));
    if (!revs.length) continue;
    out.habits.push({
      id: h.id, type: 'habit', space: h.space === 'professional' ? 'professional' : 'personal', name: str(h.name, 60, 'Untitled'), icon: str(h.icon, 16), note: str(h.note, 400),
      start: isDate(h.start) ? clampDate(h.start) : Y0, end: isDate(h.end) ? h.end : null, revs, createdAt: at(h.createdAt), updatedAt: at(h.updatedAt), deleted: !!h.deleted
    });
  }
  for (const [k, v] of Object.entries(d.tallies || {})) {
    const [id, date, dev] = k.split('|');
    if (okId(id) && isDate(date) && okId(dev) && v) out.tallies[k] = { n: num(v.n, -9999, 9999, 0), at: at(v.at) };
  }
  for (const [k, v] of Object.entries(d.checks || {})) {
    const [id, date, kind] = k.split('|');
    if (!okId(id) || !isDate(date) || !['r', 'b', 'p', 's'].includes(kind) || !v) continue;
    out.checks[k] = { on: !!v.on, at: at(v.at) };
    if (kind === 'p' && isDate(v.to)) out.checks[k].to = v.to;
  }
  for (const [k, v] of Object.entries(d.plans || {})) {
    const [id, date] = k.split('|');
    if (okId(id) && isDate(date) && v) out.plans[k] = { on: !!v.on, at: at(v.at) };
  }
  for (const s of arr(d.shop)) if (s && okId(s.id)) out.shop.push({
    id: s.id, name: str(s.name, 60, 'Untitled'), icon: str(s.icon, 16), price: num(s.price, 1, 1e9, 1), updatedAt: at(s.updatedAt), deleted: !!s.deleted
  });
  for (const b of arr(d.buys)) if (b && okId(b.id) && isDate(b.date)) out.buys.push({
    id: b.id, itemId: okId(b.itemId) ? b.itemId : '', name: str(b.name, 60, 'Untitled'), icon: str(b.icon, 16),
    price: num(b.price, 1, 1e9, 1), date: b.date, at: at(b.at), updatedAt: at(b.updatedAt), deleted: !!b.deleted
  });
  for (const [k, v] of Object.entries(d.carry || {})) if (okId(k) && v) out.carry[k] = { silver: num(v.silver, 0, 1e10, 0), at: at(v.at) };
  // One focus per side and half-year. Files from before that had a single one, which goes to its own side.
  for (const x of arr(d.seasons)) if (x && typeof x.id === 'string' && HALF[x.id.slice(0, 2)]) out.seasons.push({
    id: x.id.slice(0, 2) + '-' + (x.space === 'professional' ? 'professional' : 'personal'), space: x.space === 'professional' ? 'professional' : 'personal', goal: str(x.goal, 200), on: !!x.on,
    miles: Array.from({ length: 5 }, (_, i) => { const m = arr(x.miles)[i] || {}; return { text: str(m.text, 160), on: !!m.on }; }), updatedAt: at(x.updatedAt), deleted: !!x.deleted
  });
  for (const j of arr(d.joys)) if (j && okId(j.id) && isDate(j.date)) out.joys.push({
    id: j.id, kind: j.kind === 'first' ? 'first' : 'week', name: str(j.name, 80, 'Untitled'), date: clampDate(j.date), updatedAt: at(j.updatedAt), deleted: !!j.deleted
  });
  for (const [k, v] of Object.entries(d.moments || {})) if (isDate(k) && v) out.moments[k] = { text: str(v.text, 300), at: at(v.at) };
  for (const [k, v] of Object.entries(d.reviews || {})) if (/^(personal|professional)\|\d{4}-\d\d-\d\d$/.test(k) && v) out.reviews[k] = { way: str(v.way, 1000), change: str(v.change, 1000), at: at(v.at) };
  for (const [k, v] of Object.entries(d.flags || {})) if (/^(ack|skip)\|[a-z]+\|[\w|-]{2,40}$/.test(k) && v) out.flags[k] = { on: !!v.on, at: at(v.at) };
  for (const [k, v] of Object.entries(d.picks || {})) if (/^(personal|professional)\|\d{4}-\d\d-\d\d$/.test(k) && v) out.picks[k] = { ids: [...new Set(arr(v.ids).filter(okId))].slice(0, 3), at: at(v.at) };
  const L = d.letter || {};
  out.letter = { text: str(L.text, 3000), pct: num(L.pct, 10, 90, 50), from: isDate(L.from) ? L.from : Y0, updatedAt: at(L.updatedAt) };
  const s = d.settings || {}, n = s.names || {};
  out.settings = {
    names: { p: str(n.p, 20) || 'Platinum', g: str(n.g, 20) || 'Gold', s: str(n.s, 20) || 'Silver' },
    postpone: s.postpone === 'missed' ? 'missed' : 'due', updatedAt: at(s.updatedAt)
  };
  return out;
}

/* Newest version of each goal, check-off, plan, item and purchase wins. */
/* On an exact tie both devices must choose the same one, whichever is asking. */
const newer = (x, y, k) => x[k] > y[k] || (x[k] === y[k] && x !== y && JSON.stringify(x) > JSON.stringify(y));
function mergeState(a, b) {
  const out = emptyState(), n = { goals: 0, todos: 0, checks: 0, plans: 0, habits: 0, tallies: 0, notes: 0, picks: 0, items: 0, buys: 0 };
  const list = (x, y, key) => {
    const m = new Map(x.map(r => [r.id, r]));
    for (const r of y) { const o = m.get(r.id); if (!o || newer(r, o, 'updatedAt')) { m.set(r.id, r); n[key]++; } }
    return [...m.values()];
  };
  const map = (x, y, key) => {
    const m = { ...x };
    for (const k in y) if (!m[k] || newer(y[k], m[k], 'at')) { if (!m[k] || JSON.stringify({ ...m[k], at: 0 }) !== JSON.stringify({ ...y[k], at: 0 })) n[key]++; m[k] = y[k]; }
    return m;
  };
  out.tasks = list(a.tasks, b.tasks, 'goals');
  out.todos = list(a.todos, b.todos, 'todos');
  out.checks = map(a.checks, b.checks, 'checks');
  out.plans = map(a.plans, b.plans, 'plans');
  out.habits = list(a.habits, b.habits, 'habits');
  out.tallies = map(a.tallies, b.tallies, 'tallies'); // one counter per computer, so marks from both add up
  out.seasons = list(a.seasons, b.seasons, 'notes'); out.joys = list(a.joys, b.joys, 'notes');
  for (const k of ['moments', 'reviews', 'flags']) out[k] = map(a[k], b[k], 'notes');
  out.picks = map(a.picks, b.picks, 'picks');
  if (b.letter.updatedAt > a.letter.updatedAt) { out.letter = b.letter; n.notes++; } else out.letter = a.letter;
  out.shop = list(a.shop, b.shop, 'items');
  out.buys = list(a.buys, b.buys, 'buys');
  out.carry = { ...a.carry };
  for (const k in b.carry) if (!out.carry[k] || b.carry[k].at > out.carry[k].at) out.carry[k] = b.carry[k];
  for (const t of out.tasks.concat(out.habits)) delete out.carry[t.id]; // a goal that is here counts by itself
  out.settings = b.settings.updatedAt > a.settings.updatedAt ? b.settings : a.settings;
  return { state: out, counts: n };
}

/* ---------- Comparing and splitting for sync ---------- */
/* The same data always gives the same text, whatever order it was added in. */
function canonData(d) {
  const sort = v => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v), byId = a => [...a].sort((x, y) => (x.id < y.id ? -1 : 1));
  const carry = Object.fromEntries(Object.entries(d.carry).map(([k, v]) => [k, v.silver]));
  return JSON.stringify(sort({ ...d, carry, tasks: byId(d.tasks), todos: byId(d.todos), habits: byId(d.habits), seasons: byId(d.seasons), joys: byId(d.joys), shop: byId(d.shop), buys: byId(d.buys) }));
}
/* What goes in each Dropbox file. Only the professional file needs the other side's coin total. */
function syncFile(st, scope, today) {
  const f = exportData(st, scope, today);
  if (scope === 'personal') f.data.carry = {};
  return f;
}
/* On a device that syncs only Professional: a goal that moved to Personal elsewhere shows up as a
   bare coin total, so the old copy here goes away instead of being sent back. */
function dropMoved(st, remote) {
  const there = new Set(remote.tasks.concat(remote.habits).map(t => t.id)), gone = t => remote.carry[t.id] && !there.has(t.id) && remote.carry[t.id].at > t.updatedAt;
  return { ...st, tasks: st.tasks.filter(t => !gone(t)), habits: st.habits.filter(t => !gone(t)) };
}
