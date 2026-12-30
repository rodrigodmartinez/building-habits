const fs = require('fs'), vm = require('vm'), assert = require('assert');
vm.runInThisContext(fs.readFileSync(__dirname + '/../src/engine.js', 'utf8') + `
;globalThis.E={HOL,WDAY,DATES,WEEKS,nextBadDay,postponeTarget,emptyState,compute,trackWeek,exportData,readImport,mergeState,setRev,addDays,wd,ck,Y0,Y1,revAt,trackHabit,lowerGoal,finished,comebacks,roughPatch,ackKeys,firstMonday,monthEnd,HALF,autoPicks,canonData,syncFile,whenOf,covers,nextOcc,lastOcc,okRep,dropMoved,mondayOf};`);
const { emptyState, compute, ck, exportData, readImport, mergeState, setRev } = E;
let n = 0; const t = (name, f) => { try { f(); n++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } };
const eq = assert.deepStrictEqual;
const weekly = (o = {}) => ({ id: 'gym1', type: 'weekly', space: 'personal', name: 'Gym', icon: '', note: '', start: '2027-01-01', end: null, revs: [{ from: '2027-01-01', reward: 50, target: 3, days: [], bad: '' }], updatedAt: 1, ...o });
const must = (days, o = {}, r = {}) => ({ id: 'read1', type: 'must', space: 'personal', name: 'Read', icon: '', note: '', start: '2027-01-04', end: null, revs: [{ from: '2027-01-04', reward: 50, target: 1, days, bad: '10 pages', skipHol: false, ...r }], updatedAt: 1, ...o });
const S = (tasks, checks = [], extra = {}) => { const s = Object.assign(emptyState(), extra); s.tasks = tasks; for (const c of checks) s.checks[c] = { on: true, at: 1 }; return s; };
const W = (dates, target, today = '2027-02-01', mon = '2027-01-04') => { const g = weekly(); g.revs[0].target = target; return E.trackWeek(S([g], dates.map(d => ck('gym1', d, 'r'))), g, mon, today); };
const sum = w => w.lines.reduce((a, l) => a + l.silver, 0);

t('10 national holidays', () => eq(Object.keys(E.HOL).length, 10));
t('year is 365 days, starts on a Friday', () => { eq(E.DATES.length, 365); eq(E.wd(E.Y0), 5); });
t('weekly 3/3 by Wednesday pays 150 + 30', () => { const w = W(['2027-01-04', '2027-01-05', '2027-01-06'], 3); eq(sum(w), 180); eq(w.early, true); });
t('weekly 3/3 finished Saturday is still early', () => eq(sum(W(['2027-01-04', '2027-01-05', '2027-01-09'], 3)), 180));
t('weekly 3/3 finished on Sunday is not early', () => eq(sum(W(['2027-01-04', '2027-01-05', '2027-01-10'], 3)), 150));
t('4th visit pays 65', () => eq(sum(W(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'], 3)), 245));
t('7 times a week is never early, no extras', () => { const w = W([0, 1, 2, 3, 4, 5, 6].map(i => E.addDays('2027-01-04', i)), 7); eq(sum(w), 350); eq(w.early, false); eq(w.status, 'complete'); });
t('6 times by Saturday is early', () => eq(sum(W([0, 1, 2, 3, 4, 5].map(i => E.addDays('2027-01-04', i)), 6)), 360));
t('2 of 3 pays 100 and the week is incomplete', () => { const w = W(['2027-01-04', '2027-01-05'], 3); eq(sum(w), 100); eq(w.status, 'incomplete'); });
t('week is still open on its Sunday', () => eq(W(['2027-01-04'], 3, '2027-01-10').status, 'open'));
t('first short week (Fri-Sun) scales 3 to 2 and 7 to 3', () => { eq(W([], 3, '2027-02-01', '2026-12-28').target, 2); eq(W([], 7, '2027-02-01', '2026-12-28').target, 3); });
t('7x in the short week is not early either', () => eq(W(['2027-01-01', '2027-01-02', '2027-01-03'], 7, '2027-02-01', '2026-12-28').early, false));
t('last week (Mon-Fri) exists and is cut at Dec 31', () => { const w = W([], 3, '2027-12-31', '2027-12-27'); eq(w.last, '2027-12-31'); eq(w.target, 3); });

const LW = (full, light, target = 3, today = '2027-02-01') => { const g = weekly(); g.revs[0].target = target; g.revs[0].bad = '10 minutes'; return E.trackWeek(S([g], full.map(d => ck('gym1', d, 'r')).concat(light.map(d => ck('gym1', d, 's')))), g, '2027-01-04', today); };
t('a bad day version is one of the times of a weekly goal, at 35%', () => { const w = LW(['2027-01-04', '2027-01-10'], ['2027-01-06']); eq(w.status, 'complete'); eq(w.light, ['2027-01-06']); eq(sum(w), 118); });
t('the early bonus is 20% of what the times really paid', () => eq(sum(LW(['2027-01-04', '2027-01-05'], ['2027-01-06'])), 118 + 24));
t('a bad day version past the target pays 35%, not 130%', () => eq(LW(['2027-01-04', '2027-01-05', '2027-01-06'], ['2027-01-07']).lines.pop(), { date: '2027-01-07', id: 'gym1', kind: 'same', silver: 18 }));
t('done in full wins over the bad day version on the same day', () => { const w = LW(['2027-01-04'], ['2027-01-04']); eq(w.light, []); eq(sum(w), 50); });
t('a bad day version ahead of today does not count', () => eq(LW([], ['2027-01-06'], 3, '2027-01-05').checks, []));
t('a bad day version stays counted after its text is removed', () => { const g = weekly(); eq(E.trackWeek(S([g], [ck('gym1', '2027-01-05', 's')]), g, '2027-01-04', '2027-02-01').checks.length, 1); });
t('it finishes a picked day, and counts as finished in the report', () => { const s = S([weekly()], [ck('gym1', '2027-01-05', 's')], { picks: { 'personal|2027-01-05': { ids: ['gym1'], at: 1 } } }), c = compute(s, '2027-01-12'); eq(c.day.personal['2027-01-05'].done, true); eq(E.finished(c, '2027-01-04', '2027-01-10'), { fin: 1, tot: 3 }); });
t('it travels between devices', () => { const s = S([weekly({ revs: [{ from: '2027-01-01', reward: 50, target: 3, days: [], bad: '10 minutes' }] })], [ck('gym1', '2027-01-05', 's')]), r = readImport(JSON.parse(JSON.stringify(exportData(s, 'all', '2027-01-06')))); eq(r.tasks[0].revs[0].bad, '10 minutes'); eq(r.checks['gym1|2027-01-05|s'].on, true); });

const all = [1, 2, 3, 4, 5, 6, 7];
const M = (days, checks, today, extra, r) => compute(S([must(days, {}, r)], checks, extra), today).must.read1;
t('miss Monday -> bad day Tuesday replaces the normal one', () => { const m = M(all, [], '2027-01-05'); eq(m.org['2027-01-04'].status, 'owed'); eq(m.org['2027-01-04'].due, '2027-01-05'); eq(m.org['2027-01-05'], undefined); });
t('bad day done -> green, pays 10% on the bad day date', () => { const m = M(all, ['read1|2027-01-04|b'], '2027-01-05'); eq(m.org['2027-01-04'].status, 'bad'); eq(m.lines, [{ date: '2027-01-05', id: 'read1', kind: 'bad', silver: 5 }]); });
t('missed bad day -> original day is a loss, no second bad day, normal task returns', () => { const m = M(all, [], '2027-01-06'); eq(m.org['2027-01-04'].status, 'missed'); eq(m.org['2027-01-05'], undefined); eq(m.org['2027-01-06'].status, 'todo'); eq(m.due['2027-01-06'], undefined); });
t('Saturday miss skips Sunday', () => eq(E.nextBadDay('2027-01-09'), '2027-01-11'));
t('Friday miss lands on Saturday', () => eq(E.nextBadDay('2027-01-08'), '2027-01-09'));
t('Thu before Good Friday lands on Saturday', () => eq(E.nextBadDay('2027-03-25'), '2027-03-27'));
t('Sat before a holiday Monday (Nov 13) lands on Tuesday', () => eq(E.nextBadDay('2027-11-13'), '2027-11-16'));
t('Fri before holiday Saturday (Apr 30) lands on Monday', () => eq(E.nextBadDay('2027-04-30'), '2027-05-03'));
t('postpone: bad day on Friday moves to Monday', () => eq(E.postponeTarget('2027-01-07', '2027-01-08', 'due'), '2027-01-11'));
t('postpone: no other weekday can move', () => { for (const d of E.DATES) { const b = E.nextBadDay(d); if (b > E.Y1) continue; const p = E.postponeTarget(d, b, 'due'); if (E.wd(b) !== 5) eq(p, null); else if (p) assert(E.wd(p) !== 7 && !E.HOL[p] && p > b); } });
t('postpone: Friday to a holiday Monday (Nov 15) lands on Tuesday', () => eq(E.postponeTarget('2027-11-11', '2027-11-12', 'due'), '2027-11-16'));
t('postpone alt mode: Friday miss moves Sat -> Mon', () => { eq(E.postponeTarget('2027-01-08', '2027-01-09', 'missed'), '2027-01-11'); eq(E.postponeTarget('2027-01-07', '2027-01-08', 'missed'), null); });
t('postponed bad day: Friday gets its normal task back, Monday is replaced', () => { const s = S([must([1, 2, 3, 4, 5])], ['2027-01-04', '2027-01-05', '2027-01-06'].map(d => `read1|${d}|r`)); s.checks['read1|2027-01-07|p'] = { on: true, at: 1, to: '2027-01-11' }; const m = compute(s, '2027-01-08').must.read1; eq(m.org['2027-01-07'].due, '2027-01-11'); eq(m.org['2027-01-08'].status, 'todo'); const m2 = compute(s, '2027-01-12').must.read1; eq(m2.org['2027-01-07'].status, 'missed'); eq(m2.org['2027-01-11'], undefined); });
t('ticking a forgotten day cancels the bad day', () => { const m = M(all, ['read1|2027-01-04|r'], '2027-01-05'); eq(m.org['2027-01-04'].status, 'done'); eq(m.org['2027-01-05'].status, 'todo'); eq(m.due, {}); });
t('no bad version -> straight to missed', () => eq(M([1], [], '2027-01-05', {}, { bad: '' }).org['2027-01-04'].status, 'missed'));
t('Dec 31 miss has no 2028 bad day', () => { const m = compute(S([must(all)]), '2028-01-02').must.read1; for (const d in m.org) assert(['missed'].includes(m.org[d].status), d); });
t('skip holidays option', () => { const m = M(all, [], '2027-01-04', {}, { skipHol: true }); eq(m.org['2027-04-21'], undefined); eq(M(all, [], '2027-01-04').org['2027-04-21'].status, 'planned'); });
t('future ticks never pay', () => eq(compute(S([must(all)], ['read1|2027-03-01|r']), '2027-01-04').balance, 0));
t('one-off with bad day', () => { const o = { id: 'once1', type: 'once', space: 'personal', name: 'Fix', start: '2027-01-08', date: '2027-01-09', end: null, revs: [{ from: '2027-01-08', reward: 33, target: 1, days: [], bad: 'Buy the part' }], updatedAt: 1 }; const c = compute(S([o], ['once1|2027-01-09|b']), '2027-01-11'); eq(c.must.once1.org['2027-01-09'].status, 'bad'); eq(c.balance, 4); });
t('extra manual day on a must-do', () => { const s = S([must([1])]); s.plans['read1|2027-01-07'] = { on: true, at: 1 }; eq(compute(s, '2027-01-04').must.read1.org['2027-01-07'].status, 'planned'); });
t('reward edit leaves the past alone', () => { const g = must(all); setRev(g, { ...g.revs[0], reward: 100 }, '2027-01-06'); eq(compute(S([g], ['2027-01-04', '2027-01-05', '2027-01-06'].map(d => `read1|${d}|r`)), '2027-01-06').balance, 200); });

const roundtrip = (s, scope) => readImport(JSON.parse(JSON.stringify(exportData(s, scope, '2027-01-20'))));
const pro = must(all, { id: 'work1', space: 'professional', name: 'Backups' });
t('merge keeps ticks from both computers, twice is a no-op', () => {
  const a = S([weekly(), pro], ['gym1|2027-01-04|r']), b = S([weekly(), pro], ['gym1|2027-01-05|r', 'work1|2027-01-05|r']);
  const m = mergeState(a, roundtrip(b, 'all')); eq(m.counts.checks, 2); eq(Object.keys(m.state.checks).length, 3);
  const again = mergeState(m.state, roundtrip(b, 'all')); eq(Object.values(again.counts).reduce((x, y) => x + y), 0);
});
t('merge order does not matter', () => { const a = S([weekly()], ['gym1|2027-01-04|r']), b = S([weekly({ name: 'Gym B', updatedAt: 5 })], []); b.checks['gym1|2027-01-04|r'] = { on: false, at: 9 }; const x = mergeState(a, b).state, y = mergeState(b, a).state; eq(x.tasks, y.tasks); eq(x.checks, y.checks); });
t('professional-only export hides personal goals but keeps the balance', () => {
  const home = S([weekly({ note: 'secret' }), pro], ['gym1|2027-01-04|r', 'work1|2027-01-04|r'], { buys: [{ id: 'buy1', itemId: 'soda', name: 'Soda', icon: '', price: 20, date: '2027-01-05', at: 1, updatedAt: 1 }] });
  const file = exportData(home, 'professional', '2027-01-20'), text = JSON.stringify(file);
  assert(!text.includes('Gym') && !text.includes('secret') && !text.includes('gym1|'));
  const work = mergeState(emptyState(), readImport(JSON.parse(text))).state;
  eq(compute(work, '2027-01-20').balance, compute(home, '2027-01-20').balance);
  work.checks['work1|2027-01-05|r'] = { on: true, at: 5 };
  const back = mergeState(home, roundtrip(work, 'all')).state;
  eq(compute(back, '2027-01-20').balance, compute(home, '2027-01-20').balance + 50);
});
t('import rejects other files and cleans bad fields', () => {
  assert.throws(() => readImport({ hello: 1 })); assert.throws(() => readImport(null));
  const r = readImport({ app: 'coin-keep', data: { tasks: [{ id: 'x"><img', type: 'must', revs: [] }, { id: 'good1', type: 'weekly', name: 5, revs: [{ from: '2027-01-01', reward: -5, target: 99 }] }], checks: { 'a|b|c': { on: 1 } }, buys: 'no' } });
  eq(r.tasks.length, 1); eq(r.tasks[0].revs[0].reward, 1); eq(r.tasks[0].revs[0].target, 7); eq(r.checks, {});
});
t('invariant: every past due day of a daily task ends up done, bad, missed or replaced', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) { const s = S([must(all)]); for (const d of E.DATES) { if (rnd() < .6) s.checks[`read1|${d}|r`] = { on: true, at: 1 }; if (rnd() < .5) s.checks[`read1|${d}|b`] = { on: true, at: 1 }; }
    const m = compute(s, '2027-12-31').must.read1; for (const d of E.DATES) { if (d < '2027-01-04' || d >= '2027-12-30') continue; const o = m.org[d]; if (o) assert(['done', 'bad', 'missed'].includes(o.status), d + o.status); else assert(m.due[d], d); } }
});

// ---- bad habits
const bad = (r = {}, o = {}) => ({ id: 'soda1', type: 'habit', space: 'personal', name: 'Soda', icon: '', note: '', start: '2027-01-04', end: null, revs: [{ from: '2027-01-04', reward: 100, cut: { kind: 'n', value: 2 }, base: 12, set: null, ...r }], updatedAt: 1, ...o });
const wks = (...n) => Object.fromEntries(n.map((v, i) => [E.addDays('2027-01-06', i * 7), v])); // one lump on each Wednesday
const H = (h, days, today) => E.trackHabit(h, days, today);
const goals = x => Object.values(x.weeks).map(w => w.goal), stat = x => Object.values(x.weeks).map(w => w.status);
t('reduce by number and by percentage, never below 0, always drops', () => { eq(E.lowerGoal(10, { kind: 'n', value: 2 }), 8); eq(E.lowerGoal(1, { kind: 'n', value: 2 }), 0); eq(E.lowerGoal(10, { kind: 'p', value: 10 }), 9); eq(E.lowerGoal(15, { kind: 'p', value: 10 }), 13); eq(E.lowerGoal(3, { kind: 'p', value: 10 }), 2); eq(E.lowerGoal(7, { kind: 'n', value: 0 }), 7); });
t('starting at 12, minus 2: goal is 10 for two weeks, then 8 once met', () => { const x = H(bad(), wks(10, 9, 5), '2027-01-20'); eq(goals(x), [10, 10, 8]); eq(stat(x), ['met', 'met', 'open']); eq(x.blocks[0].status, 'met'); eq(x.blocks[0].next, 8); });
t('one week over: the goal stays at 10 for the next two weeks', () => { const x = H(bad(), wks(10, 11, 5, 5, 1), '2027-02-03'); eq(goals(x), [10, 10, 10, 10, 8]); eq(x.blocks.map(b => b.status), ['over', 'met', 'open']); });
t('coins: each finished week at or under the goal pays, on its Sunday', () => { const x = H(bad(), wks(10, 11, 5), '2027-01-20'); eq(x.lines, [{ date: '2027-01-10', id: 'soda1', kind: 'goal', silver: 100 }]); });
t('nothing is paid before the week is over', () => { eq(H(bad(), wks(3), '2027-01-10').lines, []); eq(H(bad(), wks(3), '2027-01-11').lines.length, 1); });
t('no starting number: two weeks counted, then average minus the cut', () => { const x = H(bad({ base: null }), wks(14, 11, 3), '2027-01-20'); eq(goals(x), [null, null, 11]); eq(stat(x), ['count', 'count', 'open']); eq(x.blocks[0].avg, 13); eq(x.lines, []); });
t('two empty counted weeks do not lock the goal at 0', () => { const x = H(bad({ base: null }), wks(0, 0, 6, 8, 1), '2027-02-03'); eq(goals(x), [null, null, null, null, 5]); });
t('percentage goal', () => eq(goals(H(bad({ base: 20, cut: { kind: 'p', value: 25 } }), wks(15, 15, 11, 11, 8), '2027-02-03')), [15, 15, 11, 11, 8]));
t('starting Friday January 1: Jan 1-3 only counted, goal from Monday January 4', () => { const h = bad({ from: '2027-01-01' }, { start: '2027-01-01' }), x = H(h, { '2027-01-02': 5, '2027-01-04': 1 }, '2027-01-05'); eq(x.first, '2027-01-04'); eq(goals(x), [null, 10]); eq(x.weeks['2026-12-28'].n, 5); });
t('setting the goal by hand applies from that week, past weeks keep theirs', () => { const h = bad(); setRev(h, { ...h.revs[0], set: 6, reward: 300 }, '2027-01-11'); const x = H(h, wks(10, 6, 1), '2027-01-20'); eq(goals(x), [10, 6, 4]); eq(x.lines.map(l => l.silver), [100, 300]); });
t('already over in the running week shows right away', () => { const x = H(bad(), wks(11), '2027-01-07'); eq(stat(x), ['over']); eq(x.blocks[0].next, 10); });
t('goal reaches 0 and stays', () => eq(goals(H(bad({ base: 3 }), wks(0, 1, 0, 0, 0, 0), '2027-02-10')), [1, 1, 0, 0, 0, 0]));
t('future marks are ignored', () => eq(H(bad(), { '2027-01-08': 4 }, '2027-01-07').weeks['2027-01-04'].n, 0));
t('last week of the year is cut at December 31', () => { const h = bad({ from: '2027-12-20' }, { start: '2027-12-20' }), x = H(h, {}, '2028-01-02'); eq(x.weeks['2027-12-27'].last, '2027-12-31'); eq(x.lines.length, 2); });
const HS = (tallies, extra = {}) => { const s = S([], [], extra); s.habits = [bad()]; s.tallies = tallies; return s; };
t('marks from two computers on the same day add up, import twice is a no-op', () => {
  const a = HS({ 'soda1|2027-01-05|home1': { n: 2, at: 5 } }), b = HS({ 'soda1|2027-01-05|work1': { n: 1, at: 9 } });
  const m = mergeState(a, roundtrip(b, 'all')); eq(m.counts.tallies, 1); eq(compute(m.state, '2027-01-06').count.soda1['2027-01-05'], 3);
  eq(mergeState(m.state, roundtrip(b, 'all')).counts.tallies, 0);
});
t('one computer can lower a count made on the other', () => eq(compute(HS({ 'soda1|2027-01-05|home1': { n: 2, at: 5 }, 'soda1|2027-01-05|work1': { n: -1, at: 6 } }), '2027-01-06').habit.soda1.weeks['2027-01-04'].n, 1));
t('professional-only export hides personal bad habits, keeps their coins', () => {
  const home = HS({ 'soda1|2027-01-05|home1': { n: 2, at: 5 } }), f = JSON.stringify(exportData(home, 'professional', '2027-01-20'));
  assert(!f.includes('Soda') && !f.includes('soda1|')); eq(compute(readImport(JSON.parse(f)), '2027-01-20').balance, compute(home, '2027-01-20').balance);
});
t('a file from the first version still imports', () => { const f = exportData(S([weekly()], ['gym1|2027-01-04|r']), 'all', '2027-01-20'); f.version = 1; delete f.data.habits; delete f.data.tallies; const x = readImport(f); eq(x.habits, []); eq(compute(x, '2027-01-20').balance, 50); });

// ---- same-day bad day, looking back
t('same-day bad day: green, pays 35%, no bad day tomorrow', () => { const m = M(all, ['read1|2027-01-04|s'], '2027-01-05'); eq(m.org['2027-01-04'].status, 'bad'); eq(m.lines, [{ date: '2027-01-04', id: 'read1', kind: 'same', silver: 18 }]); eq(m.org['2027-01-05'].status, 'todo'); eq(m.due, {}); });
t('same-day then the full task: only the full pay', () => eq(M(all, ['read1|2027-01-04|s', 'read1|2027-01-04|r'], '2027-01-04').lines.map(l => l.silver), [50]));
t('neither done: the next-day bad day still comes', () => eq(M(all, [], '2027-01-05').org['2027-01-04'].due, '2027-01-05'));
t('no bad day version set: the same-day mark does nothing', () => eq(M([1], ['read1|2027-01-04|s'], '2027-01-05', {}, { bad: '' }).org['2027-01-04'].status, 'missed'));
t('comeback time: bad day next day is 1, two lost days then done is 3', () => {
  const m = M(all, ['read1|2027-01-04|b', 'read1|2027-01-06|r', 'read1|2027-01-10|r'], '2027-01-10');
  eq(E.comebacks(m, '2027-01-10'), { gaps: [{ from: '2027-01-04', days: 1 }, { from: '2027-01-07', days: 3 }], away: 0 });
  eq(E.comebacks(M(all, ['read1|2027-01-04|r'], '2027-01-08'), '2027-01-08').away, 3);
});
t('same-day version is not a slip', () => eq(E.comebacks(M(all, ['read1|2027-01-04|s', 'read1|2027-01-05|r'], '2027-01-05'), '2027-01-05'), { gaps: [], away: 0 }));
const L = (o = {}) => ({ text: 'note', pct: 50, from: '2027-01-01', updatedAt: 1, ...o });
const RP = (checks, today, letter, flags = {}) => { const s = S([must([1, 2, 3, 4], {}, { bad: '' })], checks.map(d => `read1|${d}|r`), { letter: L(letter), flags }); return E.roughPatch(s, compute(s, today)); };
t('bad week: 1 of 4 shows the note, 2 of 4 does not', () => { eq(RP(['2027-01-04'], '2027-01-11').map(x => [x.kind, x.at, x.fin, x.tot]), [['week', '2027-01-04', 1, 4]]); eq(RP(['2027-01-04', '2027-01-05'], '2027-01-11'), []); });
t('no note written, nothing to show', () => eq(RP([], '2027-01-11', { text: '' }), []));
t('stays through a good week until acknowledged, then gone', () => {
  const ok = ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14']; const x = RP(ok, '2027-01-18'); eq(x[0].at, '2027-01-04');
  const f = Object.fromEntries(E.ackKeys(x, '2027-01-18').map(k => [k, { on: true, at: 1 }])); eq(Object.keys(f), ['ack|week|2027-01-11']); eq(RP(ok, '2027-01-18', {}, f), []);
  eq(RP(ok, '2027-01-25', {}, f).map(r => r.at), ['2027-01-18']);
});
t('bad month and the boring middle', () => { const x = RP([], '2027-02-15'); eq(x.map(r => r.kind), ['week', 'month', 'middle']); eq(E.ackKeys(x, '2027-02-15'), ['ack|week|2027-02-08', 'ack|month|2027-01', 'ack|middle|H1']); });
t('weeks before the note was written do not count', () => eq(RP(['2027-01-18', '2027-01-19'], '2027-01-25', { from: '2027-01-18' }), []));
t('first Mondays', () => eq(['2027-01', '2027-02', '2027-03', '2027-05', '2027-08'].map(E.firstMonday), ['2027-01-04', '2027-02-01', '2027-03-01', '2027-05-03', '2027-08-02']));
const full = () => S([weekly(), pro], [], { letter: L({ text: 'dearme' }), joys: [{ id: 'joy12', kind: 'week', name: 'Beach', date: '2027-01-09', updatedAt: 1, deleted: false }], moments: { '2027-01-05': { text: 'sunset', at: 1 } }, reviews: { 'personal|2027-01-04': { way: 'tired', change: 'sleep', at: 1 }, 'professional|2027-01-04': { way: 'calls', change: 'block', at: 1 } }, seasons: [{ id: 'H1-personal', space: 'personal', goal: 'Book', on: false, miles: Array.from({ length: 5 }, () => ({ text: 'x', on: false })), updatedAt: 1, deleted: false }], flags: { 'ack|week|2027-01-04': { on: true, at: 1 }, 'skip|review|professional|2027-01-04': { on: true, at: 1 } } });
t('everything new survives export and import', () => { const a = full(), b = roundtrip(a, 'all'); for (const k of ['letter', 'joys', 'moments', 'reviews', 'seasons', 'flags']) eq(b[k], a[k]); eq(mergeState(a, b).counts.notes, 0); eq(mergeState(emptyState(), b).counts.notes, 8); });
t('professional export leaves the private parts out', () => { const f = JSON.stringify(exportData(full(), 'professional', '2027-01-20')); for (const w of ['Beach', 'sunset', 'tired', 'Book', 'dearme']) assert(!f.includes(w), w); assert(f.includes('calls') && f.includes('skip|review|professional')); });

// ---- finished days and pity
const mk = (id, days, o = {}, r = {}) => must(days, { id, name: id, createdAt: +id.slice(-1), ...o }, r), wk = (id, target, o = {}) => { const g = weekly({ id, name: id, createdAt: +id.slice(-1), start: '2027-01-04', ...o }); g.revs = [{ ...g.revs[0], from: '2027-01-04', target }]; return g; };
const P = (tasks, checks, picks, today) => { const s = S(tasks, checks); for (const k in picks) s.picks['personal|' + k] = { ids: picks[k], at: 1 }; return compute(s, today); };
const five = [1, 2, 3, 4, 5].map(i => mk('task' + i, all)), D4 = '2027-01-04', D5 = '2027-01-05', D6 = '2027-01-06', on3 = d => ['task1', 'task2', 'task3'].map(i => `${i}|${d}|r`);
t('finished day: the other must-dos are excused, no bad day tomorrow, no pay', () => { const c = P(five, on3(D4), { [D4]: ['task1', 'task2', 'task3'] }, D5); eq(c.day.personal[D4].done, true); eq(['task4', 'task5'].map(i => c.must[i].org[D4].status), ['excused', 'excused']); eq(c.must.task4.due, {}); eq(c.must.task4.org[D5].status, 'todo'); eq(c.balance, 150); });
t('two of three picks done: not finished, old rules apply', () => { const c = P(five, on3(D4).slice(0, 2), { [D4]: ['task1', 'task2', 'task3'] }, D5); eq(c.day.personal[D4].done, false); eq(['task3', 'task4'].map(i => c.must[i].org[D4].status), ['owed', 'owed']); });
t('no picks recorded: never finished', () => eq(P(five, on3(D4), {}, D5).must.task4.org[D4].status, 'owed'));
t('never excused twice in a row, then it can be again after being done', () => {
  const pk = { [D4]: ['task1', 'task2', 'task3'], [D5]: ['task1', 'task2', 'task3'] }, c = P(five, [...on3(D4), ...on3(D5)], pk, D6); eq(c.must.task4.org[D4].status, 'excused'); eq(c.must.task4.org[D5].status, 'owed'); eq(c.must.task4.org[D5].due, D6);
  const e = P(five, [...on3(D4), ...on3(D5), 'task4|2027-01-05|r', ...on3(D6)], { [D4]: pk[D4], [D6]: pk[D4] }, '2027-01-07'); eq([D4, D5, D6].map(d => e.must.task4.org[d].status), ['excused', 'done', 'excused']);
});
t('an excused must-do is first and locked the next time', () => { const s = S(five, on3(D4)); s.picks['personal|' + D4] = { ids: ['task1', 'task2', 'task3'], at: 1 }; const a = E.autoPicks(s, compute(s, D5), 'personal', D5); eq(a.ids, ['task4', 'task5', 'task1']); eq(a.locked, ['task4', 'task5']); eq(a.min, 3); });
t('bad day versions come before other must-dos', () => { const s = S(five, ['task1', 'task2', 'task4', 'task5'].map(i => `${i}|${D4}|r`)); eq(E.autoPicks(s, compute(s, D5), 'personal', D5).ids[0], 'task3'); });
t('a same-day bad day version finishes a pick', () => eq(P(five, ['task1|2027-01-04|s', ...on3(D4).slice(1)], { [D4]: ['task1', 'task2', 'task3'] }, D5).day.personal[D4].done, true));
t('one-offs and bad day versions are never excused', () => { const o = { id: 'once9', type: 'once', space: 'personal', name: 'x', start: D4, date: D4, end: null, createdAt: 9, revs: [{ from: D4, reward: 10, target: 1, days: [], bad: 'less', skipHol: false }], updatedAt: 1 }; eq(P([...five, o], on3(D4), { [D4]: ['task1', 'task2', 'task3'] }, D5).must.once9.org[D4].status, 'owed'); const c = P(five, [...on3(D4), ...on3(D5)], { [D5]: ['task1', 'task2', 'task3'] }, D6); eq(c.must.task4.org[D4].status, 'missed'); });
const fin5 = [0, 1, 2, 3, 4].map(i => E.addDays(D4, i)), week4 = done => { const g = wk('gym4', 4), m = mk('task1', [1, 2, 3, 4, 5]); return P([m, g], [...fin5.map(d => `task1|${d}|r`), ...done.map(d => `gym4|${d}|r`)], Object.fromEntries(fin5.map(d => [d, ['task1']])), '2027-01-11').week.gym4[D4]; };
t('his example: 4 a week, 5 finished days. Done 2 is excused, done 1 or 0 is incomplete', () => { const w = week4([D4, D5]); eq([w.status, w.covered], ['excused', 2]); eq(w.lines.reduce((a, l) => a + l.silver, 0), 100); eq(week4([D4]).status, 'incomplete'); eq(week4([]).status, 'incomplete'); eq(week4([D4, D5, D6, '2027-01-07']).status, 'complete'); });
t('weekly goal: not two weeks in a row, and it leads the next week until done once', () => {
  const g = wk('gym4', 2), m = mk('task1', all), days = Array.from({ length: 14 }, (_, i) => E.addDays(D4, i)), s = S([m, g], [...days.map(d => `task1|${d}|r`), 'gym4|2027-01-04|r', 'gym4|2027-01-12|r']); for (const d of days) s.picks['personal|' + d] = { ids: ['task1'], at: 1 };
  const c = compute(s, '2027-01-18'); eq([c.week.gym4[D4].status, c.week.gym4['2027-01-11'].status], ['excused', 'incomplete']); const b = compute(s, '2027-01-11'); eq(E.autoPicks(s, b, 'personal', '2027-01-11').locked, ['gym4']); eq(E.autoPicks(s, compute(s, '2027-01-13'), 'personal', '2027-01-13').locked, []);
});
t('passes are shared: 1 finished day covers one goal, not two', () => { const c = P([mk('task1', [1]), wk('goal2', 2), wk('goal3', 2)], ['task1|2027-01-04|r', 'goal2|2027-01-05|r', 'goal3|2027-01-05|r'], { [D4]: ['task1'] }, '2027-01-11'); eq(['goal2', 'goal3'].map(i => c.week[i][D4].status), ['excused', 'incomplete']); });
t('a once-a-week goal is never excused', () => eq(P([mk('task1', [1]), wk('goal2', 1)], ['task1|2027-01-04|r'], { [D4]: ['task1'] }, '2027-01-11').week.goal2[D4].status, 'incomplete'));
t('excused is left out of the bad week and is not a slip', () => { const c = P(five, on3(D4), { [D4]: ['task1', 'task2', 'task3'] }, D5); eq(E.finished(c, D4, D4), { fin: 3, tot: 3 }); eq(E.comebacks(c.must.task4, D5), { gaps: [], away: 0 }); });
t('the two sides have separate finished days', () => { const a = mk('task1', [1]), b = mk('task2', [1], { space: 'professional' }); const c = P([a, b], ['task1|2027-01-04|r'], { [D4]: ['task1'] }, D5); eq(c.must.task2.org[D4].status, 'owed'); });
t('weekly goals are only suggested when planned, locked or out of spare days', () => { const s = S([mk('task1', [1]), wk('gym4', 4)], ['task1|2027-01-04|r']); eq(E.autoPicks(s, compute(s, D4), 'personal', D4).ids, ['task1']); eq(E.autoPicks(s, compute(s, '2027-01-07'), 'personal', '2027-01-07').ids, ['gym4']); eq(E.autoPicks(s, compute(s, D5), 'personal', D5).ids, ['gym4']); });
t('picks travel and old focus files land on their own side', () => { const s = S(five); s.picks['personal|' + D4] = { ids: ['task1'], at: 1 }; eq(roundtrip(s, 'all').picks, s.picks); eq(roundtrip(s, 'professional').picks, {}); const f = exportData(full(), 'all', '2027-01-20'); f.data.seasons = [{ id: 'H1', space: 'professional', goal: 'x', miles: [], updatedAt: 1 }]; eq(readImport(f).seasons[0].id, 'H1-professional'); });
t('random year: every excused day sits on a finished day and never twice in a row', () => { let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; const s = S(five); for (const d of E.DATES) { if (d < D4) continue; s.picks['personal|' + d] = { ids: ['task1', 'task2', 'task3'].map((x, i) => 'task' + (1 + (i + Math.floor(rnd() * 5)) % 5)).filter((x, i, a) => a.indexOf(x) === i), at: 1 }; for (const q of five) if (rnd() < .8) s.checks[`${q.id}|${d}|r`] = { on: true, at: 1 }; } const c = compute(s, '2027-12-31'); let n = 0; for (const q of five) { let prev = ''; for (const d in c.must[q.id].org) { const x = c.must[q.id].org[d].status; if (x === 'excused') { n++; assert(c.day.personal[d].done); assert(prev !== 'excused', d); } prev = x; } } assert(n > 50); });
// ---- sync helpers
t('same data gives the same text in any order', () => { const a = full(), b = roundtrip(a, 'all'); b.tasks.reverse(); eq(E.canonData(readImport(exportData(b, 'all', D5))), E.canonData(readImport(exportData(a, 'all', D5)))); });
t('moved to Personal: the professional-only device drops its copy', () => { const work = S([mk('task1', all, { space: 'professional', updatedAt: 5 })]), home = S([mk('task1', all, { updatedAt: 9 })]); const r = readImport(E.syncFile(home, 'professional', D5)); eq(mergeState(E.dropMoved(work, r), r).state.tasks, []); });

// ---- tasks page
const td = (id, o = {}) => ({ id, up: null, space: 'personal', text: id, note: '', st: 'todo', stAt: 1, createdAt: 1, updatedAt: 1, deleted: false, due: null, lead: 0, rep: null, from: null, cov: null, doneAt: 0, ...o }), withT = (...l) => { const s = emptyState(); s.todos = l; return s; };
t('tasks: export, import and side filter', () => { const s = withT(td('task1'), td('subs1', { up: 'task1', st: 'wait' }), td('work1', { space: 'professional', note: 'n' })); eq(readImport(exportData(s, 'all', D5)).todos, s.todos); eq(readImport(exportData(s, 'professional', D5)).todos.map(x => x.id), ['work1']); assert(!JSON.stringify(exportData(s, 'professional', D5)).includes('subs1')); });
t('tasks: two devices change two subtasks, both survive', () => { const a = withT(td('task1'), td('subs1', { up: 'task1', st: 'done', updatedAt: 5 }), td('subs2', { up: 'task1' })), b = withT(td('task1'), td('subs1', { up: 'task1' }), td('subs2', { up: 'task1', st: 'wait', updatedAt: 6 }), td('subs3', { up: 'task1' })); const m = mergeState(a, b).state.todos; eq(m.map(x => x.st), ['todo', 'done', 'wait', 'todo']); eq(E.canonData(mergeState(b, a).state), E.canonData(mergeState(a, b).state)); });
t('tasks: damaged entries are cleaned, older files have none', () => { const f = exportData(emptyState(), 'all', D5); f.data.todos = [null, { id: '<x>' }, { id: 'good1', st: 'nope', text: 5, up: '<b>' }]; eq(readImport(f).todos, [td('good1', { text: '', stAt: 0, createdAt: 0, updatedAt: 0 })]); delete f.data.todos; f.version = 4; eq(readImport(f).todos, []); });
t('tasks never touch the purse or the bad week', () => { const s = S([mk('task1', [1])]); s.todos = [td('todo1', { st: 'done' })]; const c = compute(s, '2027-01-11'), n = compute(S([mk('task1', [1])]), '2027-01-11'); eq(c.balance, 0); eq(E.finished(c, D4, '2027-01-10'), E.finished(n, D4, '2027-01-10')); });

// ---- dates of tasks
const rt = (k, on, o = {}) => td('rep01', { rep: { k, on }, from: '2027-01-01', ...o }), WH = (x, d) => { const w = E.whenOf(x, d); return [w.due, w.show, w.over]; }, fin1 = (x, d) => ({ ...x, cov: E.covers(x, d), st: 'todo' });
t('monthly on day 5: hidden, due, late, hidden again once done', () => { const x = rt('m', [5]); eq(WH(x, '2027-01-04'), [D5, false, false]); eq(WH(x, D5), [D5, true, false]); eq(WH(x, '2027-01-09'), [D5, true, true]); const y = fin1(x, '2027-01-09'); eq(WH(y, '2027-01-09'), ['2027-02-05', false, false]); eq(WH(y, '2027-02-05'), ['2027-02-05', true, false]); });
t('day 31 uses the last day of a shorter month, also in leap years', () => { const x = { k: 'm', on: [31] }; eq(['2027-01-31', '2027-02-01', '2027-03-01', '2027-04-02', '2028-02-01'].map(d => E.nextOcc(x, d)), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2028-02-29']); eq(E.nextOcc({ k: 'm', on: [30] }, '2027-02-01'), '2027-02-28'); eq(E.nextOcc({ k: 'm', on: [30] }, '2027-03-29'), '2027-03-30'); });
t('missed for months: still one task, and one done clears it', () => { const x = rt('m', [5]); eq(WH(x, '2027-04-10'), [D5, true, true]); eq(WH(fin1(x, '2027-04-10'), '2027-04-10'), ['2027-05-05', false, false]); });
t('weekly on two weekdays', () => { const x = rt('w', [1, 4]); eq(WH(x, '2027-01-02')[0], D4); const y = fin1(x, D4); eq(WH(y, D4), ['2027-01-07', false, false]); eq(WH(y, '2027-01-07')[1], true); });
t('done early counts for the next date, not the one after', () => { const x = rt('m', [10], { st: 'doing' }); eq(WH(x, D5), ['2027-01-10', true, false]); eq(WH(fin1(x, D5), '2027-01-10'), ['2027-02-10', false, false]); });
t('reminder: shows up the chosen days before, never before the previous date', () => { const x = rt('m', [10], { lead: 3, cov: '2027-01-10' }); eq(['2027-02-06', '2027-02-07'].map(d => WH(x, d)[1]), [false, true]); const y = rt('w', [5], { lead: 14, cov: '2027-01-08' }); eq(['2027-01-08', '2027-01-09'].map(d => WH(y, d)[1]), [false, true]); });
t('created on its own weekday it is due that day; the start is respected', () => { eq(WH(rt('w', [1], { from: D4 }), D4), [D4, true, false]); eq(WH(rt('m', [5], { from: D6 }), D6), ['2027-02-05', false, false]); });
t('deadline: near from the reminder on, over after it, silent when done', () => { const x = td('dead1', { due: '2027-01-10', lead: 3 }), n = d => { const w = E.whenOf(x, d); return [w.near, w.over]; }; eq(['2027-01-06', '2027-01-07', '2027-01-10', '2027-01-11'].map(n), [[false, false], [true, false], [true, false], [true, true]]); eq(E.whenOf({ ...x, st: 'done' }, '2027-01-20').near, false); eq(E.whenOf(td('none1'), D5).near, false); });
t('across the end of the year', () => { const x = rt('m', [5], { from: '2026-12-29', cov: null }); eq(WH(x, '2026-12-29'), [D5, false, false]); eq(WH(rt('w', [5], { cov: '2027-12-31' }), '2027-12-31')[0], '2028-01-07'); });
t('a whole year of doing it when it shows: every date once', () => { for (const [k, on, n] of [['m', [31], 12], ['w', [2], 52], ['w', [1, 3, 5], 157]]) { let x = rt(k, on), c = 0; for (const d of E.DATES) if (E.whenOf(x, d).show) { eq(E.whenOf(x, d).due, d); x = fin1(x, d); c++; } eq(c, n, k + on); } });
t('schedules travel, damaged ones are dropped', () => { const s = withT(rt('m', [31], { cov: '2027-01-31', lead: 2, doneAt: 5 }), td('dead1', { due: '2027-02-02', lead: 7 })); eq(readImport(exportData(s, 'all', D5)).todos, s.todos); eq([{ k: 'w', on: [] }, { k: 'w', on: [8, 0, 'x'] }, { k: 'm', on: [32] }, { k: 'y', on: [1] }, null, { k: 'w', on: [5, 1, 5] }, { k: 'm', on: [9, 3] }].map(E.okRep), [null, null, null, null, null, { k: 'w', on: [1, 5] }, { k: 'm', on: [3] }]); const f = exportData(withT(rt('w', [1], { st: 'done' })), 'all', D5); eq(readImport(f).todos[0].st, 'todo'); });
const big = S(Array.from({ length: 60 }, (_, i) => (i % 2 ? must(all, { id: 'm' + i + 'xx' }) : weekly({ id: 'w' + i + 'xx' }))));
const t0 = performance.now(); compute(big, '2027-12-31'); console.log(`60 goals, full year: ${(performance.now() - t0).toFixed(0)} ms`);
console.log(n, 'passed');
