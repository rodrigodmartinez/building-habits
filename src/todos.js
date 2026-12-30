/* ---------- Tasks: things to get done, with subtasks, each in one of four states ----------
   In the data these are "todos", because "tasks" already holds the goals. A task can have a date or repeat;
   the rules for that are in engine.js, under "Dates of tasks". */
const STATES = ['done', 'doing', 'wait', 'todo'], STWORD = { done: 'Finished', doing: 'Working on it', wait: 'Awaiting someone', todo: 'To do' };
const stIcon = st => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${{
  todo: '<circle cx="12" cy="12" r="8.500"/>',
  doing: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  wait: '<path d="M6.500 3.500h11M6.500 20.500h11M8 3.500v3.300c0 2.200 4 3.700 4 5.200s-4 3-4 5.200v3.300M16 3.500v3.300c0 2.200-4 3.700-4 5.200s4 3 4 5.200v3.300"/><path d="M9.300 19.500c.4-1.500 1.500-2.300 2.700-2.900 1.200.6 2.300 1.400 2.700 2.900z" fill="currentColor" stroke="none"/>',
  done: '<circle cx="12" cy="12" r="9.500" fill="currentColor" stroke="none"/><path d="M7.700 12.300l3 3 5.600-6.200" stroke="#fff" stroke-width="2.400"/>'
}[st]}</svg>`;
const allTodos = (sp = ui.space) => state.todos.filter(x => !x.deleted && x.space === sp);
const todoOf = id => state.todos.find(x => x.id === id && !x.deleted);
const subsOf = id => state.todos.filter(x => !x.deleted && x.up === id).sort((a, b) => (a.st === 'done') - (b.st === 'done') || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
const newTodo = (text, up, space, more) => stamp({ id: uid(), up, space, text, note: '', st: 'todo', stAt: Date.now(), createdAt: Date.now(), updatedAt: 0, deleted: false, due: null, lead: 0, rep: null, from: null, cov: null, doneAt: 0, ...more });
const stOf = x => (x.rep && !whenOf(x, today()).show ? 'done' : x.st); // a recurring task is finished while it waits for its next date

const stBtn = (x, st = stOf(x)) => `<button type="button" class="sti ${st}" data-act="st" data-id="${esc(x.id)}" title="${STWORD[st]}" aria-haspopup="true" aria-label="${esc(x.text)}: ${STWORD[st]}. Change">${stIcon(st)}</button>`;
/* Dates in words */
const LOOP = svgIcon('<path d="M5 11a7 7 0 0 1 12-4.500L19.500 9M19.500 4v5h-5M19 13a7 7 0 0 1-12 4.500L4.500 15M4.500 20v-5h5"/>'), CAL = svgIcon('<rect x="4" y="5" width="16" height="15" rx="2.500"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>'), BELL = svgIcon('<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4"/>');
const onDay = d => { const n = diffDays(today(), d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : dShort(d) + (Math.abs(n) > 300 ? ' ' + d.slice(0, 4) : ''); };
const dueText = w => (w.over ? `Due since ${onDay(w.due)}` : `Due ${onDay(w.due)}`);
const repText = r => (r.k === 'm' ? `Monthly, day ${r.on[0]}` : r.on.length === 7 ? 'Every day' : r.on.length === 1 ? `Every ${WD[r.on[0] - 1]}` : `Every ${r.on.map(d => WD[d - 1].slice(0, 3)).join(', ')}`);
const dueCls = w => (w.over ? 'over' : w.near ? 'near' : '');
const whenLine = x => { const w = whenOf(x, today()); return w.due && x.st !== 'done' ? `<p class="tw ${dueCls(w)}">${x.rep ? LOOP + `<span>${repText(x.rep)}</span>` : CAL}<b>${dueText(w)}</b></p>` : ''; };
/* What the Day page shows and the number on the Tasks tab counts: everything whose time has come. */
const nearTodos = (sp = ui.space) => { const t = today(); return allTodos(sp).filter(x => !x.up).map(x => ({ x, w: whenOf(x, t) })).filter(i => i.w.near).sort((a, b) => (a.w.due < b.w.due ? -1 : a.w.due > b.w.due ? 1 : a.x.createdAt - b.x.createdAt)); };
const dueOn = d => allTodos().filter(x => !x.up && x.due === d && x.st !== 'done');
function dayTasks(d) {
  if (d !== clampDate(today())) { const l = d > today() ? dueOn(d) : []; return l.length ? `<section class="card soon"><h3>Tasks due on this day</h3><ul>${l.map(x => `<li class="tl">${todoLine(x, x.id)}</li>`).join('')}</ul></section>` : ''; }
  const l = nearTodos(), sp = ui.space === 'personal' ? 'professional' : 'personal', more = soloPro() ? 0 : nearTodos(sp).length;
  return l.length || more ? `<section class="card soon ${l.some(i => i.w.over) ? 'over' : ''}"><h3>${BELL}Tasks to look at</h3>${l.length ? `<ul>${l.map(({ x, w }) => `<li class="tl">${todoLine(x, x.id)}<span class="td ${dueCls(w)}">${dueText(w)}</span></li>`).join('')}</ul>` : ''}${more ? `<button class="link" data-act="side" data-val="${sp}">${more}${l.length ? ' more' : ''} on the ${sp} side</button>` : ''}</section>` : '';
}
const todoLine = (x, card) => `${stBtn(x)}<button type="button" class="tx ${x.st}" data-act="edtodo" data-id="${esc(card)}" data-val="${esc(x.id)}">${esc(x.text)}</button>`;
function todoCard(x) {
  const subs = subsOf(x.id), done = subs.filter(s => s.st === 'done').length;
  return `<section class="tk ${x.st}"><div class="tl main">${todoLine(x, x.id)}${subs.length ? `<span class="tc" title="${done} of ${plural(subs.length, 'subtask')} finished">${done}/${subs.length}</span>` : ''}</div>${whenLine(x)}${x.note ? `<p class="tn">${esc(x.note)}</p>` : ''}
  ${subs.length ? `<ul>${subs.map(s => `<li class="tl">${todoLine(s, x.id)}</li>`).join('')}</ul>` : ''}
  <form class="subadd" data-form="sub" data-date="${esc(x.id)}" data-keep="1">${PLUS}<input type="text" name="text" maxlength="300" autocomplete="off" enterkeyhint="done" aria-label="Add a subtask to ${esc(x.text)}" placeholder="Subtask"></form></section>`;
}
function viewTasks() {
  const t = today(), all = allTodos(), top = all.filter(x => !x.up && !x.rep).sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1)), rank = { doing: 0, todo: 1, wait: 2 }, far = '9999';
  const reps = all.filter(x => x.rep).map(x => ({ x, w: whenOf(x, t) })).sort((a, b) => (a.w.due < b.w.due ? -1 : a.w.due > b.w.due ? 1 : a.x.createdAt - b.x.createdAt)), here = reps.filter(i => i.w.show).map(i => i.x), rest = reps.filter(i => !i.w.show);
  const near = x => whenOf(x, t).near, by = x => x.due || far, open = top.filter(x => x.st !== 'done').sort((a, b) => near(b) - near(a) || (near(a) ? (by(a) < by(b) ? -1 : by(a) > by(b) ? 1 : 0) : 0) || rank[a.st] - rank[b.st] || (by(a) < by(b) ? -1 : by(a) > by(b) ? 1 : 0));
  const fin = top.filter(x => x.st === 'done').sort((a, b) => b.stAt - a.stAt), has = (x, st) => x.st === st || subsOf(x.id).some(s => s.st === st), f = ui.tf, cut = l => (f ? l.filter(x => has(x, f)) : l), shown = cut(open), due = cut(here), every = open.concat(here), count = st => every.filter(x => has(x, st)).length;
  const zone = f && !due.length ? '' : `<section class="reps"><div class="rh">${LOOP}<h3>Recurring</h3>${rest.length ? `<button class="tfb" data-act="trest" aria-expanded="${!!ui.trest}" aria-label="${plural(rest.length, 'recurring task')} waiting for the next date"><span class="sti done">${stIcon('done')}</span><b>${rest.length}</b>${line(ui.trest ? 'M4 13l6-6 6 6' : 'M4 7l6 6 6-6')}</button>` : ''}<button class="link push" data-act="newrep">Add</button></div>
    ${due.length ? `<div class="tks">${due.map(todoCard).join('')}</div>` : `<p class="soft">${rest.length ? `Nothing due. Next is ${esc(rest[0].x.text)}, ${onDay(rest[0].w.due)}.` : 'For what comes back, such as a monthly payment or a weekly backup. It shows up when it is due, and hides again once you finish it.'}</p>`}
    ${rest.length && ui.trest ? `<ul class="rest">${rest.map(({ x, w }) => `<li class="tl">${stBtn(x, 'done')}<button type="button" class="tx" data-act="edtodo" data-id="${esc(x.id)}" data-val="">${esc(x.text)}<small>${repText(x.rep)}${x.doneAt ? `. Last done ${onDay(localDay(x.doneAt))}` : ''}</small></button><span class="td">${cap(onDay(w.due))}</span></li>`).join('')}</ul>` : ''}</section>`;
  return `<div class="bar"><h2>Tasks</h2>${every.length ? `<div class="stf" role="group" aria-label="Show only">${['doing', 'todo', 'wait'].map(s => `<button class="${s}" data-act="tf" data-val="${s}" aria-pressed="${f === s}" title="Show only: ${STWORD[s]}" aria-label="Show only: ${STWORD[s]}, ${count(s)}">${stIcon(s)}<b>${count(s)}</b></button>`).join('')}</div>` : ''}</div>
  <form class="tadd" data-form="todo" data-date="todo" data-keep="1"><input type="text" name="text" maxlength="300" autocomplete="off" enterkeyhint="done" aria-label="New ${ui.space} task" placeholder="New task"><button class="btn main" aria-label="Add the task">${PLUS}</button></form>${zone}
  ${shown.length ? `<div class="tks">${shown.map(todoCard).join('')}</div>` : top.length ? `<p class="soft tnone">${f && open.length ? (due.length ? '' : 'Nothing here right now.') : 'Everything else is finished.'}</p>` : reps.length ? '' : `<section class="card empty"><p><b>No ${ui.space} tasks yet.</b> Write one above. Tap its icon to change where it stands, and its name to add a date, a reminder or notes.</p><ul class="stkey">${['todo', 'doing', 'wait', 'done'].map(s => `<li><span class="sti ${s}">${stIcon(s)}</span>${STWORD[s]}</li>`).join('')}</ul></section>`}
  ${fin.length ? `<div class="tfin"><button class="tfb" data-act="tfin" aria-expanded="${!!ui.tfin}" aria-label="Finished tasks, ${fin.length}"><span class="sti done">${stIcon('done')}</span><b>${fin.length}</b>${line(ui.tfin ? 'M4 13l6-6 6 6' : 'M4 7l6 6 6-6')}</button>${ui.tfin ? `<button class="link" data-act="tclear">Delete finished tasks</button>` : ''}</div>${ui.tfin ? `<div class="tks old">${fin.map(todoCard).join('')}</div>` : ''}` : ''}`;
}
const localDay = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* Every change can be taken back from the message that follows it. */
let undo = null;
const snap = l => l.map(x => ({ id: x.id, text: x.text, note: x.note, st: x.st, stAt: x.stAt, deleted: x.deleted, due: x.due, lead: x.lead, rep: x.rep, from: x.from, cov: x.cov, doneAt: x.doneAt }));
function withUndo(before, words, more = '') {
  undo = () => { for (const o of before) { const x = state.todos.find(y => y.id === o.id); if (x) stamp(Object.assign(x, o)); } commit(); toast('Taken back.'); };
  toast(`<span>${words}</span>${more}<button class="tundo" data-act="undo">Undo</button>`, null, 6000);
}
function putSt(x, st) { if (x.st !== st) { x.st = st; x.stAt = Date.now(); stamp(x); } }
/* Finishing a recurring task moves it on to its next date, with its subtasks fresh again. */
function applySt(x, st) {
  if (x.rep && st === 'done') { x.cov = covers(x, today()); x.doneAt = demo ? toT(today()) + DAY / 2 : Date.now(); x.st = 'todo'; x.stAt = Date.now(); stamp(x); subsOf(x.id).forEach(s => putSt(s, 'todo')); }
  else if (x.rep && st === 'todo' && stOf(x) === 'done') { if (x.cov) { x.cov = addDays(x.cov, -1); stamp(x); } } // not done after all: the last one is due again
  else { putSt(x, st); if (!x.up && st === 'done') subsOf(x.id).forEach(s => putSt(s, 'done')); } // finishing a task finishes what is left of it
}
function setTodo(id, st) {
  const x = todoOf(id); if (!x || stOf(x) === st) return;
  const up = x.up && todoOf(x.up), subs = x.up ? [] : subsOf(id), before = snap([x, ...subs, ...(up ? [up] : [])]);
  applySt(x, st);
  if (up && ((up.st === 'done' && st !== 'done') || (up.st === 'todo' && ['doing', 'done'].includes(st)))) putSt(up, 'doing'); // a subtask in motion puts its task in motion
  commit();
  const left = before.slice(1).filter(o => !x.up && o.st !== 'done').length, last = up && up.st !== 'done' && subsOf(up.id).every(s => s.st === 'done');
  if (x.rep) { const w = whenOf(x, today()); if (st === 'done') withUndo(before, `${esc(x.text)} finished. ${w.show ? `The next one is due ${onDay(w.due)}` : `It comes back ${onDay(w.from)}`}.`); else if (!w.show) toast(`${esc(x.text)} comes back ${onDay(w.from)}.`); }
  else if (!x.up && st === 'done') withUndo(before, `${esc(x.text)} finished${left ? `, with ${plural(left, 'open subtask')}` : ''}.`);
  else if (last) withUndo(before, `That was the last subtask.`, `<button class="tundo" data-act="fintodo" data-id="${esc(up.id)}">Finish the task</button>`);
  else if (x.st === 'done') withUndo(before, `${esc(x.text)} finished.`);
}
function dropTodos(list, words) {
  const before = snap(list); list.forEach(x => { x.deleted = true; x.text = ''; x.note = ''; stamp(x); }); commit(); withUndo(before, words);
}

/* The four icons open right where you tapped, with Finished under your finger: tap twice to finish. */
let stp = null;
function closePick() { if (stp) { stp.box.remove(); stp.btn.removeAttribute('aria-expanded'); stp = null; } }
function openPick(btn, cur, fn) {
  const same = stp && stp.btn === btn; closePick(); if (same) return;
  const box = document.createElement('span'); box.className = 'stpick'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Where does it stand?');
  box.innerHTML = STATES.map(s => `<button type="button" class="sti ${s}" data-act="stset" data-val="${s}" title="${STWORD[s]}" aria-label="${STWORD[s]}" ${s === cur ? 'aria-current="true"' : ''}>${stIcon(s)}</button>`).join('');
  btn.after(box); btn.setAttribute('aria-expanded', 'true'); stp = { box, btn, fn }; $(`[data-val=${cur}]`, box).focus({ preventScroll: true });
}

/* The whole task in one window */
const subRow = (x, st = 'todo') => `<li class="tl" data-id="${x ? esc(x.id) : ''}" data-st="${x ? x.st : st}"><button type="button" class="sti ${x ? x.st : st}" data-act="dst" title="${STWORD[x ? x.st : st]}" aria-label="${STWORD[x ? x.st : st]}. Change">${stIcon(x ? x.st : st)}</button><input type="text" maxlength="300" autocomplete="off" aria-label="Subtask" value="${x ? esc(x.text) : ''}"><button type="button" class="x" data-act="dsub" aria-label="Remove this subtask">${G.x}</button></li>`;
const LEADS = [[0, 'On the day itself'], [1, '1 day before'], [2, '2 days before'], [3, '3 days before'], [5, '5 days before'], [7, '1 week before'], [14, '2 weeks before'], [30, '30 days before']];
function todoDlg(id, focus, fresh) {
  const now = today(), x = fresh ? newTodo('', null, ui.space, { rep: { k: 'w', on: [wd(now)] }, from: now }) : todoOf(id); if (!x) return;
  const st = fresh ? 'todo' : stOf(x), kind = x.rep ? x.rep.k : x.due ? 'd' : 'n', lead = LEADS.some(l => l[0] === x.lead) ? LEADS : LEADS.concat([[x.lead, `${x.lead} days before`]]).sort((a, b) => a[0] - b[0]), on = x.rep && x.rep.k === 'w' ? x.rep.on : [wd(now)];
  openDlg('todo', { id: fresh ? null : id, gone: [], st }, `<div class="dh"><h2 id="dlgt">${fresh ? 'New recurring task' : 'Task'}</h2>${closeBtn}</div><div class="db"><form data-form="edtodo" novalidate>
    <div class="tl main" data-st="${st}"><button type="button" class="sti ${st}" data-act="dst" title="${STWORD[st]}" aria-label="${STWORD[st]}. Change">${stIcon(st)}</button><input type="text" name="text" maxlength="300" autocomplete="off" aria-label="Task" placeholder="${fresh ? 'Such as: check the backups' : ''}" value="${esc(x.text)}"></div>
    <ul class="subs">${fresh ? '' : subsOf(id).map(s => subRow(s)).join('')}</ul><button type="button" class="link addsub" data-act="addsub">Add a subtask</button>
    <fieldset class="f"><legend>When?</legend><div class="pick when">${[['n', 'No date'], ['d', 'On a date'], ['w', 'Weekly'], ['m', 'Monthly']].map(([v, l]) => `<label><input type="radio" name="when" value="${v}" ${kind === v ? 'checked' : ''}><span class="o">${l}</span></label>`).join('')}</div></fieldset>
    <label class="f" data-when="d"><span>Deadline</span><input type="date" name="due" value="${x.due || ''}"></label>
    <fieldset class="f" data-when="w"><legend>Which days?</legend><div class="pick">${WD.map((w, i) => `<label><input type="checkbox" name="wdays" value="${i + 1}" ${on.includes(i + 1) ? 'checked' : ''} aria-label="${w}"><span class="o">${w.slice(0, 3)}</span></label>`).join('')}</div></fieldset>
    <label class="f" data-when="m"><span>Day of the month</span><input type="number" name="mday" inputmode="numeric" min="1" max="31" value="${x.rep && x.rep.k === 'm' ? x.rep.on[0] : +now.slice(8)}"><small>For 29, 30 or 31, shorter months use their last day.</small></label>
    <label class="f" data-when="dwm"><span>Remind me</span><select name="lead">${lead.map(([n, l]) => `<option value="${n}" ${n === x.lead ? 'selected' : ''}>${l}</option>`).join('')}</select><small id="twhen" role="status"></small></label>
    <label class="f"><span>Notes</span><textarea name="note" rows="${fresh ? 2 : 3}" maxlength="3000">${esc(x.note)}</textarea></label>${sideField(x.space)}
    <p class="err" role="alert"></p><div class="foot end"><button class="btn main">${fresh ? 'Create' : 'Save'}</button><button type="button" class="btn" data-act="close">Cancel</button>${fresh ? '' : `<button type="button" class="btn danger push" data-act="deltodo" data-id="${esc(id)}">Delete</button>`}</div></form></div>`);
  syncTodo(); const i = fresh ? $('#dlg .main input') : focus && focus !== id ? $(`.subs [data-id="${focus}"] input`) : null; if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
/* Reads the schedule from the window. Gives { rep, due, lead }, or { err, field } when something is missing. */
function readWhen(f) {
  const v = f.elements, k = v.when.value, lead = k === 'n' ? 0 : +v.lead.value;
  if (k === 'd') return isDate(v.due.value) ? { rep: null, due: v.due.value, lead } : { err: 'Pick the deadline, or choose No date.', field: v.due };
  if (k === 'w') { const on = $$('input[name=wdays]:checked', f).map(i => +i.value); return on.length ? { rep: { k, on }, due: null, lead } : { err: 'Pick at least one day of the week.', field: $('input[name=wdays]', f) }; }
  if (k === 'm') { const n = +v.mday.value; return Number.isInteger(n) && n >= 1 && n <= 31 ? { rep: { k, on: [n] }, due: null, lead } : { err: 'Write a day of the month, from 1 to 31.', field: v.mday }; }
  return { rep: null, due: null, lead };
}
/* The dates it would have with a new schedule. What was already done stays done. */
const reTime = (x, w) => (JSON.stringify(w.rep) === JSON.stringify(x.rep) ? { ...x, ...w } : { ...x, ...w, from: w.rep ? today() : null, cov: w.rep && x.rep ? x.cov : null, st: w.rep && x.st === 'done' ? 'todo' : x.st });
function syncTodo() {
  const f = $('form[data-form=edtodo]'); if (!f) return; const k = f.elements.when.value;
  if (k === 'd' && dlg.when !== 'd' && dlg.when && !f.elements.due.value && f.elements.lead.value === '0') f.elements.lead.value = '3'; // a deadline is only useful with some warning
  dlg.when = k; $$('[data-when]', f).forEach(e => { e.hidden = !e.dataset.when.includes(k); });
  const w = readWhen(f), x = (dlg.id && todoOf(dlg.id)) || newTodo('', null, ui.space), out = $('#twhen');
  if (w.err || k === 'n') { out.textContent = ''; return; }
  const n = whenOf({ ...reTime(x, w), st: 'todo' }, today());
  out.textContent = `${w.rep ? `Next: ${onDay(n.due)}. ` : ''}${n.near ? (n.over ? 'That date has passed, so it shows up right away.' : 'It shows up right away.') : `It shows up ${onDay(n.from)}.`}`;
}
document.addEventListener('input', e => { if (e.target.closest('form[data-form=edtodo]')) syncTodo(); });
Object.assign(ACT, {
  st: e => { const x = todoOf(e.dataset.id); if (x) openPick(e, stOf(x), st => { e.focus({ preventScroll: true }); setTodo(x.id, st); }); },
  stset: e => { const p = stp; closePick(); if (p) p.fn(e.dataset.val); },
  dst: e => { const row = e.parentElement; openPick(e, row.dataset.st, st => { row.dataset.st = st; e.className = 'sti ' + st; e.innerHTML = stIcon(st); e.title = STWORD[st]; e.setAttribute('aria-label', STWORD[st] + '. Change'); e.focus(); }); },
  edtodo: e => todoDlg(e.dataset.id, e.dataset.val),
  addsub: e => { $('.subs').insertAdjacentHTML('beforeend', subRow(null)); $('.subs li:last-child input').focus(); },
  dsub: e => { const li = e.parentElement, next = li.nextElementSibling || li.previousElementSibling; if (li.dataset.id) dlg.gone.push(li.dataset.id); li.remove(); (next ? $('input', next) : $('.addsub')).focus(); },
  deltodo: e => { const x = todoOf(e.dataset.id); closeDlg(); if (x) dropTodos([x, ...subsOf(x.id)], `${esc(x.text)} deleted.`); },
  fintodo: e => setTodo(e.dataset.id, 'done'),
  undo: () => { const f = undo; undo = null; if (f) f(); },
  tf: e => { ui.tf = ui.tf === e.dataset.val ? null : e.dataset.val; saveView(); render(); },
  newrep: () => todoDlg(null, null, true),
  trest: () => { ui.trest = !ui.trest; saveView(); render(); },
  tfin: () => { ui.tfin = !ui.tfin; saveView(); render(); },
  tclear: () => { const l = allTodos().filter(x => !x.up && x.st === 'done'); dropTodos(l.flatMap(x => [x, ...subsOf(x.id)]), `${plural(l.length, 'finished task')} deleted.`); }
});
Object.assign(FORM, {
  todo: f => {
    const i = f.elements.text, text = i.value.trim(); i.focus(); if (!text) return;
    state.todos.push(newTodo(text, null, ui.space)); i.value = ''; if (ui.tf && ui.tf !== 'todo') ui.tf = null; commit();
  },
  sub: f => {
    const i = f.elements.text, text = i.value.trim(), up = todoOf(f.dataset.date); i.focus(); if (!text || !up) return;
    state.todos.push(newTodo(text, up.id, up.space)); if (up.st === 'done') putSt(up, 'doing'); i.value = ''; commit();
  },
  edtodo: f => {
    const v = f.elements, fresh = !dlg.id, text = v.text.value.trim(), when = readWhen(f), bad = (m, i) => { $('.err', f).textContent = m; i.focus(); }, space = $('input[name=space]:checked', f).value;
    let x = fresh ? null : todoOf(dlg.id); if (!x && !fresh) { closeDlg(); return toast('This task was deleted on another device.'); }
    if (!text) return bad('Write what the task is.', v.text);
    if (when.err) return bad(when.err, when.field);
    if (fresh) { x = newTodo(text, null, space); state.todos.push(x); }
    const note = v.note.value.trim(), now = Date.now(), set = (o, t) => { if (o.text !== t) { o.text = t; stamp(o); } }, drop = s => { s.deleted = true; s.text = ''; s.note = ''; stamp(s); };
    for (const id of dlg.gone) { const s = todoOf(id); if (s) drop(s); }
    $$('.subs li', f).forEach((li, i) => {
      const t = $('input', li).value.trim(), s = li.dataset.id && todoOf(li.dataset.id);
      if (s) { if (t) { set(s, t); putSt(s, li.dataset.st); } else drop(s); } else if (t && !li.dataset.id) state.todos.push(newTodo(t, x.id, x.space, { st: li.dataset.st, createdAt: now + i }));
    });
    set(x, text); if (x.note !== note) { x.note = note; stamp(x); }
    const next = reTime(x, when); if (['rep', 'due', 'lead'].some(k => JSON.stringify(next[k]) !== JSON.stringify(x[k]))) stamp(Object.assign(x, { rep: next.rep, due: next.due, lead: next.lead, from: next.from, cov: next.cov, st: next.st }));
    const st = $('.tl.main', f).dataset.st; if (st !== dlg.st) applySt(x, st); else if (st === 'done' && !x.rep && subsOf(x.id).some(s => s.st !== 'done')) putSt(x, 'doing');
    // On the other side it starts over as new entries, so a device that holds only one side sees the old ones go.
    const moved = space !== x.space, w = whenOf(x, today());
    if (moved) { const subs = subsOf(x.id), copy = o => { const { id, up, space: a, text: b, updatedAt, deleted, ...rest } = o; return rest; }, y = newTodo(x.text, null, space, copy(x)); state.todos.push(y, ...subs.map(s => newTodo(s.text, y.id, space, copy(s)))); [x, ...subs].forEach(drop); }
    closeDlg(); commit(); toast(moved ? `Moved to ${cap(space)}.` : x.rep && !w.show ? `Saved. It comes back ${onDay(w.from)}.` : fresh ? 'Task created.' : 'Task saved.');
  }
});
document.addEventListener('pointerdown', e => { if (stp && !stp.box.contains(e.target) && !stp.btn.contains(e.target)) closePick(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && stp) { const b = stp.btn; e.preventDefault(); e.stopPropagation(); closePick(); b.focus(); }
  if (e.key === 'Enter' && e.target.matches && e.target.matches('.subs input')) { // the next line, like in a list
    e.preventDefault(); if (e.isComposing) return; const li = e.target.closest('li'); li.insertAdjacentHTML('afterend', subRow(null)); $('input', li.nextElementSibling).focus();
  }
}, true);
