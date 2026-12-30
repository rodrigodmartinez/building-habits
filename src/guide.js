/* ---------- Guide: how each part works, why it is there and what we want out of it ---------- */
function guideParts() {
  const n = state.settings.names, s = n.s.toLowerCase(), g = n.g.toLowerCase(), p = n.p.toLowerCase();
  return [
    ['weekly', 'Weekly goals', [
      'Something you do a number of times a week, on any day you like. One check a day.',
      'Each check pays. Reach the number before Sunday and the week pays 20% more. Each extra after that pays 130%.',
      'A week that ends short still pays for what you did, and is marked incomplete.',
      '7 times a week never gets the 20%, because it needs every day. In a short week, such as January 1 to 3, the number shrinks in proportion.'],
      'Life moves your days around. When any day counts, one busy Tuesday breaks nothing. The 20% is there so it doesn\'t all pile up on Sunday.',
      'A habit that survives a messy week.'],
    ['must', 'Must-dos', [
      'Something with fixed weekdays, or that you place by hand on the calendar. It can skip national holidays.',
      'Done on its day, it pays in full. If you miss it, its bad day version is due.',
      'Something that comes up once goes in as "on the go", on the day itself.'],
      'Some things only work on their day. When the day is already decided, you don\'t have to decide again when you\'re tired.',
      'The few things that hold everything else up, done without a debate.'],
    ['bad', 'Bad days', [
      'Any goal can have a bad day version: something lighter, such as 10 pages instead of 35.',
      'Having a bad day? Do the lighter version on the day itself. It pays 35%, and nothing comes the next day.',
      'On a weekly goal, the lighter version counts as one of the week\'s times. It has no set day, so nothing is ever owed.',
      'On a must-do, if you did neither, the lighter version is due the next day, in place of the usual one. It pays 10%.',
      'Miss that too, and the original day turns red. A bad day never creates another bad day.',
      'Bad days skip Sundays and national holidays, and one that falls on a Friday can move to Monday. None goes past December 31.'],
      'One missed day is normal. Two or three in a row is how a habit fades. The lighter version is small enough to do on your worst day, so the thread doesn\'t break.',
      'Never missing twice. A bad day should cost you a little, not the habit.'],
    ['finish', 'Today is a good day if…', [
      'Each day the app picks up to three things, must-dos first. You can swap any of them. They are settled by your first check of the day.',
      'Finish them and you\'re done for today. The day gets a flag on the calendar, and the rest is optional.',
      'Must-dos you leave over that day are excused: no bad day, and no coins either.',
      'Each finished day is also a pass for your weekly goals. On Sunday, passes cover missing times, at most half of each goal. With 5 finished days, a goal of 4 times is excused if you did it twice, and incomplete if you did it once.',
      'What was excused goes first the next time, can\'t be swapped out, and can\'t be excused twice in a row.',
      'One-offs, bad day versions and bad habits are never excused. A finished day pays nothing by itself.'],
      'A list that never ends makes every day feel like a failure. Three things is a day you can win. The "never twice in a row" rule is there because a habit that is always excused is a habit you stopped.',
      'Evenings that feel finished, and no habit that disappears quietly.'],
    ['habits', 'Bad habits', [
      'Count it each time it happens. The weekly goal is a maximum, not a target.',
      'Know how often you do it? That sets the first goal. If you don\'t, the first two weeks are only counted and your average sets it.',
      'After two weeks in a row within the goal, it drops by the number or percentage you chose. Go over in either week and it stays where it is.',
      'Each finished week within the goal pays. A week with no marks counts as zero times.'],
      'Most bad habits run by themselves. Counting makes you notice them, and small cuts are easier to keep than stopping overnight. The goal waits for you, so a hard week doesn\'t start you over.',
      'An honest number each week, and a smaller one by summer.'],
    ['tasks', 'Tasks', [
      `Things that get done once, on their own page. Each task, and each subtask inside it, is in one of four states:<span class="stkey">${['todo', 'doing', 'wait', 'done'].map(x => `<span><span class="sti ${x}">${stIcon(x)}</span>${STWORD[x]}</span>`).join('')}</span>`,
      'Tap the icon to change it. Tap it twice and it is finished.',
      'When a subtask starts, its task counts as started. Finishing a task finishes what is left inside it, and Undo brings it back.',
      'Tap the name to add a date and choose how many days before it you want a reminder. From then on the task is at the top of the Day page, counts in the number on the Tasks tab, and turns red once the date has passed.',
      'Recurring tasks come back by themselves, on the weekdays you choose or on a day of the month. Finish one and it hides until the next time. If you miss one, it stays until you finish it, and it never piles up.',
      'Reminders show inside the app. It can\'t ring your phone while it is closed.',
      'Tasks pay no coins and never cause a bad day. If something has a day and deserves coins, add it on the go instead.'],
      'A habit repeats and a task ends. Mixed together, the tasks win every time, because they shout louder. "Awaiting" has its own icon because a task that is stuck on someone else isn\'t one you are failing at. And a payment or a backup is too important to depend on your memory.',
      'Nothing left in your head, and one look that tells you what you can move today and who you need to ask.'],
    ['coins', 'Coins and the shop', [
      `100 ${esc(s)} become 1 ${esc(g)}, and 100 ${esc(g)} become 1 ${esc(p)}, automatically. Fractions round up.`,
      'Both sides fill one purse and share one shop. You set the treats and what each one costs.',
      'Undo a check and its coins go back. Your purse keeps one line a month for each goal.'],
      'Good habits pay off in months. Coins pay today. And a treat you saved for is one you can enjoy without feeling guilty.',
      'A reason to do it on the days when the real reason feels far away.'],
    ['focus', 'Focus and milestones', [
      'One main result for each side, for each half of the year: January to June and July to December.',
      'Write it as something that is true on the last day, clear enough that someone else could check it.',
      'Then work backwards, one milestone a month. Only the next one needs detail, and you can change them as you learn.',
      'It stays on top of the Day page and pays no coins. The result is the reward.',
      'From the fourth goal running at the same time on one side, the app asks if you\'re sure. It never stops you.'],
      'Habits tell you what to do today. The focus says what they are for. Six months is long enough to change something and short enough to picture. A milestone a month shows early that you\'re off course, when it is still easy to fix.',
      'Two results you can point to on June 30, one for each side, instead of ten things half started.'],
    ['report', 'Weekly report and Monday check-in', [
      'Every Monday you see what you finished, how your bad habits went, and two questions: what got in the way, and what are you going to change?',
      'What you want to change shows on the Week page that week, and in the next report.',
      'You can skip any part of it.'],
      'Trying harder at a week that didn\'t work gives you the same week. Changing one thing gives you a different one.',
      'One small change a week. By December that is about fifty.'],
    ['joy', 'Something to look forward to', [
      'On Mondays you plan one nice thing for the week. On the first Monday of the month, also one thing you\'ve never done before.',
      'It is free, takes no coins, and shows on the calendar with a star.'],
      'A year of only discipline is hard to keep up and easy to forget. A plan gives the week something to pull you forward, and first times are what you remember later.',
      'Twelve first times, and weeks you can tell apart.'],
    ['moments', 'Good moments', [
      'After 18:00 you can write one sentence about something good that day. It is optional, and nothing reminds you.',
      'The sentences stay hidden and come back all together, with their dates, on July 1 and January 1.'],
      'Small good things are the first ones you forget.',
      'Proof, in your own words, that the half-year was better than you remember.'],
    ['quotes', 'Quote of the day', [
      'Every weekday of 2027 has its own, on the Day page. They come from philosophers, scientists, writers and leaders, with some from films, anime and book series.',
      'Read it and dismiss it. The next day it is on the Quotes page, even if you didn\'t open the app.',
      'Tap the heart on the ones you like. On the Quotes page, the heart at the top shows only those.',
      'The ones still to come stay hidden.'],
      'A good sentence in the morning gives you something to think about during the ordinary parts of the day.',
      'A page you enjoy reading again in December.'],
    ['note', 'Note to yourself', [
      'You write where you\'ll be in five years if nothing changes.',
      'It comes up after a week or a month with less than half finished, and once about six weeks in. You can change that limit. What was excused doesn\'t count against you.',
      'It stays until you press "I acknowledge" three times.'],
      'Motivation fades, and that is when it gets boring, not wrong. Your own words from a clear day say it better than any app could.',
      'Catching a slide in its first week, not its third month.'],
    ['back', 'Coming back, not streaks', [
      'There is no streak counter. The app shows how many days it takes you to come back after a miss, by month.'],
      'A streak drops to zero for one bad day, and that makes it tempting to quit. How fast you come back is something you can get better at.',
      'A smaller number each month.'],
    ['devices', 'On your phone and other devices', [
      'Each device keeps its own copy, so the app also works offline.',
      'Connect Dropbox in Settings and the devices keep each other up to date. The app only sees its own folder there.',
      'On a work computer, choose Professional only. Your personal goals and private notes then never reach it.',
      'If a friend sent you this link, your data stays on your devices and in your own Dropbox. Your friend can\'t see it.'],
      'A habit happens where you are, not where your computer is.',
      'Checking something off in the moment, in two seconds.']
  ];
}
function viewGuide() {
  const parts = guideParts(), jump = (id, t) => `<button data-act="jump" data-val="${id}">${t}</button>`;
  const pay = [['Done', '100%'], ['Weekly goal reached before Sunday', '20% more on the week'], ['Each extra on a weekly goal', '130%'], ['Bad day version, on the day itself', '35%'], ['Bad day version, the next day', '10%'], ['Excused by a finished day', 'Nothing'], ['A week within a bad habit\'s goal', 'What you set']];
  return `<div class="bar"><h2>How it works</h2></div><div class="guide">
  <section class="card lead"><h3>Why there are so many pieces</h3><p>Each one answers a different question, at a different distance. Together they keep today small and still pointed somewhere.</p>
    <table class="ladder"><thead><tr><th scope="col">When</th><th scope="col">What you use</th><th scope="col">The question it answers</th></tr></thead><tbody>
    <tr><th scope="row">Half a year</th><td>Focus, one for each side</td><td>Where am I going?</td></tr><tr><th scope="row">A month</th><td>Milestone</td><td>Am I still on course?</td></tr><tr><th scope="row">A week</th><td>Weekly goals and the report</td><td>What worked, and what do I change?</td></tr><tr><th scope="row">A day</th><td>Up to three things</td><td>What is enough for today?</td></tr><tr><th scope="row">A bad day</th><td>The lighter version</td><td>What can I still do?</td></tr></tbody></table>
    <p>You don't need all of it on the first day. Start with two or three goals and a focus. The rest shows up when it is useful.</p></section>
  <nav class="jumps" aria-label="Parts of the guide">${parts.map(x => jump(x[0], x[1])).join('')}${jump('holidays', 'Holidays')}</nav>
  ${parts.map(([id, t, how, why, want]) => `<section class="card part ${id === 'habits' ? 'badzone' : ''}" id="g-${id}" tabindex="-1"><h3>${t}</h3><div class="hw"><ul class="rules">${how.map(x => `<li>${x}</li>`).join('')}</ul><div class="why"><b>Why it's there</b><p>${why}</p><b>What we want out of it</b><p>${want}</p></div></div>${id === 'coins' ? `<table class="pays"><thead><tr><th scope="col">What you did</th><th scope="col">What it pays</th></tr></thead><tbody>${pay.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</tbody></table>` : ''}</section>`).join('')}
  <section class="card part" id="g-holidays" tabindex="-1"><h3>National holidays in 2027</h3><p class="soft">Bad days never land on these, or on a Sunday.</p><ul class="hol">${Object.entries(HOL).map(([d, h]) => `<li><b>${dShort(d)}</b>${h}</li>`).join('')}</ul></section>
  ${demo ? '' : '<section class="card part"><h3>Try it</h3><p>The demo opens a copy with made-up goals on a day in March. Move the date forward to see misses, bad days and finished days happen. Nothing you do there is saved.</p><button class="btn main" data-act="demo">Open the demo</button></section>'}</div>`;
}
