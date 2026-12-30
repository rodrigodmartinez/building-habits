import asyncio, os, shutil
import lib; from lib import *
async def at(g,when,hour=12): await g.clock.set_system_time(dt.datetime.fromisoformat(f'{when}T{hour:02d}:00:00-03:00')); await g.reload()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2026-12-28'); T=lambda s='#main':g.inner_text(s)
        ok("personal focus for January to June isn't set" in await T(),'Day page asks for the focus')
        await g.click('[data-act=focus]'); await g.click('form[data-form=focus] .btn.main'); ok('one goal' in await T('#dlg .err'),'a focus needs a goal')
        await g.fill('[name=goal]','Weigh 80 kg <b>'); await g.fill('[name=m0]','87 kg'); await g.fill('[name=m1]','86 kg'); await g.click('form[data-form=focus] .btn.main')
        f=await T('.focus'); ok('Weigh 80 kg <b>' in f and 'January milestone' in f and '87 kg' in f and 'Personal focus until June 30' in f,'goal and monthly milestone sit on top of the Day page')
        await g.click('.focus .fm [data-act=mile]'); ok(await g.locator('.track .on').count()==0,'no milestone can be reached before 2027')
        await tab(g,'goals'); await g.click('[data-act=letter]'); await g.fill('[name=text]','Same desk, same tired evenings.'); await g.click('form[data-form=letter] .btn.main'); ok('less than 50% finished' in await T(),'note to yourself is written')
        await goal(g,'Reading',40,'must',days=range(1,8),bad='Read 10 pages'); await goal(g,'Gym',50); await goal(g,'Calls',100,'must',days=[1,3],bad='Call one',pro=True)
        # same-day bad day
        await at(g,'2027-01-01'); await tab(g,'day'); ok('Good moment' not in await T(),'no good moment prompt at noon'); await g.click('.row:has-text("Reading") [data-kind=s]')
        ok(await bal(g)==14 and 'Bad day version done on the day' in await T(),'same-day bad day version pays 35% (14 of 40)'); await g.click('.row:has-text("Reading") [data-kind=s]'); ok(await bal(g)==0,'it can be undone'); await g.click('.row:has-text("Reading") [data-kind=s]')
        await g.click('.row:has-text("Reading") .slot'); ok(await bal(g)==40,'doing the full task later pays the full 40, not both'); await g.click('.row:has-text("Reading") .slot'); ok(await bal(g)==0,'unchecking goes back to nothing done'); await g.click('.row:has-text("Reading") [data-kind=s]')
        # evening prompt without reloading
        await g.clock.set_system_time(dt.datetime.fromisoformat('2027-01-01T18:01:00-03:00')); await g.clock.run_for(31000); ok('Good moment of the day' in await T(),'at 18:00 the good moment appears by itself'); await g.fill('form[data-form=moment] input','Fireworks from the roof'); await g.click('form[data-form=moment] .btn'); ok('July 1' in await T('#toast'),'saved, back on July 1')
        await at(g,'2027-01-02',20); await tab(g,'day'); ok('Read 10 pages' not in await T('.rows >> nth=0') or await g.locator('.slot.owed').count()==0,'nothing owed after a same-day bad day'); ok(await g.locator('form[data-form=moment]').count()==1,'the prompt stays optional the next evening')
        await at(g,'2027-01-03'); ok(await g.locator('.slot.owed').count()==0,'missed Saturday: Sunday has no bad day')
        # first Monday
        await at(g,'2027-01-04'); await tab(g,'day'); c=await T('.checkin'); ok('Monday check-in' in c and 'look forward to this week' in c and 'A first time in January' in c and 'Look back' in c,'first Monday asks for all three'); ok(await g.locator('.slot.owed').count()==2,'neither version done on Saturday and Sunday: both come on Monday')
        await g.fill('.checkin [data-kind=week] [name=name]','Beach with friends'); await g.select_option('.checkin select','2027-01-09'); await g.click('.checkin [data-kind=week] .btn.main'); c=await T('.checkin'); ok('look forward' not in c and 'first time' in c,'one part done, the rest stays')
        await at(g,'2027-01-05'); c=await T('.checkin'); ok('Still open from Monday' in c and 'first time' in c,'still there on Tuesday'); await g.click('.checkin li:has-text("first time") [data-act=skip]'); await tab(g,'week'); ok('Beach with friends' in await T('.side') and 'Saturday' in await T('.side'),'week page shows the plan')
        await tab(g,'month'); ok('Beach with friends' in await T('.cell[data-date="2027-01-09"]'),'and the month too')
        await tab(g,'report'); await g.fill('[name=way]','Travelling'); await g.fill('[name=change]','Pack the book'); await g.click('form[data-form=review] .btn.main'); await tab(g,'week'); ok('Pack the book' in await T('.side') and await g.locator('.checkin').count()==0,'review saved, what to change shows this week, check-in closes')
        await tab(g,'day'); await g.click('.focus .fm [data-act=mile]'); ok(await g.locator('.track .on').count()==1 and 'Reached' in await T('.fm'),'January milestone reached')
        # purse: a line per goal
        for d in ('05','06','07'): await at(g,'2027-01-'+d); await tab(g,'day'); await g.click('.row:has(.t:text-is("Reading")) .slot') if await g.locator('.row:has(.t:text-is("Reading"))').count() else None; await g.click('.row:has-text("Gym") .slot')
        await g.click('#purse'); t=await T('#dlg'); ok(await g.locator('#dlg .ledger li').count()==3 and t.count('Reading')==1 and t.count('Gym')==1 and 'Earned in January' in t,'purse: one line per goal for the month, plus the total'); await g.click('#dlg .x')
        # bad week: three clicks
        await at(g,'2027-01-11'); await tab(g,'week'); ok('Same desk' not in await T(),'a decent week does not bring the note') if (await g.evaluate("(()=>{const u=finished(C(),'2027-01-04','2027-01-10');return u.fin/u.tot})()"))>=.5 else ok('Same desk' in await T('.wake'),'a week under 50% brings the note')
        await at(g,'2027-01-18'); w=await T('.wake'); ok('Same desk, same tired evenings.' in w and 'you finished 0 of' in w,'an empty week brings the note, on the Week page too'); await tab(g,'shop'); ok(await g.locator('.wake').count()==1,'it stays on every page')
        ok(await g.eval_on_selector('.wake .why','e=>getComputedStyle(e).backgroundColor')=='rgba(0, 0, 0, 0)','the reason on the note is readable')
        await g.click('[data-act=ack]'); ok(await g.locator('.three .on').count()==1,'first click fills one bar'); await g.reload(); ok(await g.locator('.three .on').count()==1,'the count survives a reload'); await g.click('[data-act=ack]'); await g.click('[data-act=ack]'); await g.clock.run_for(1500); ok(await g.locator('.wake').count()==0,'third click puts it away'); await g.reload(); ok(await g.locator('.wake').count()==0,'and it stays away')
        await tab(g,'day'); ok('You wanted to change' not in await T('.checkin') and 'look forward' in await T('.checkin') and 'first time' not in await T('.checkin'),'a normal Monday asks only for the week')
        await at(g,'2027-02-01'); c=await T('.checkin'); ok('A first time in February' in c,'first Monday of February asks for a first time again'); ok('In January you finished' in await T('.wake'),'bad month brings the note as well'); 
        for _ in range(3): await g.click('[data-act=ack]')
        await g.clock.run_for(1500); await tab(g,'report'); ok('came back in' in await T('.backline'),'report shows the comeback time'); await tab(g,'goals'); ok('Back after a miss in' in await T('.goal:has-text("Reading")') and 'Away for' in await T('.goal:has-text("Reading")'),'goals show average comeback and days away'); await tab(g,'day'); ok('86 kg' in await T('.fm'),'February milestone is on top')
        # two PCs
        await exp(g,'professional',D+'n1.json'); t=open(D+'n1.json').read(); ok(not any(x in t for x in ('Beach','Fireworks','Same desk','80 kg','Travelling')),'professional export leaves private notes at home')
        await exp(g,'all',D+'n2.json'); h=await ctx(b,'2027-02-01'); await imp(h,D+'n2.json'); await tab(h,'day'); ok('86 kg' in await h.inner_text('.fm') and await h.locator('.wake').count()==0,'full export brings focus and acknowledgements to the other PC')
        # half-year ends
        await at(g,'2027-06-30'); await tab(g,'report'); ok('1 moment saved' in await T() and 'Fireworks' not in await T() and await g.locator('[data-act=moments]').count()==0,'moments stay hidden until the half-year ends'); await tab(g,'day'); ok('The goal itself' in await T('.fm'),'June milestone is the goal'); await at(g,'2027-07-01'); await tab(g,'day'); ok('Your 1 good moment from January to June is ready' in await T(),'July 1: moments are ready'); await g.click('.note [data-act=moments]'); ok('Fireworks from the roof' in await T('#dlg') and 'Fri 1' in await T('#dlg'),'read back with their dates'); await g.click('#dlg .x'); ok('good moment from January' not in await T(),'notice goes away after reading'); ok("focus for July to December isn't set" in await T(),'and a new focus is asked for')
        # older data at the same place
        os.makedirs('/tmp/up3',exist_ok=True); f='/tmp/up3/Building-Habits-2027.html'; earlier('v3',f); c=await b.new_context(viewport={'width':1360,'height':900},timezone_id='America/Sao_Paulo',reduced_motion='reduce'); u=await c.new_page(); u.errs=[]; u.on('pageerror',lambda e:u.errs.append(str(e))); await u.clock.install(time=dt.datetime.fromisoformat('2027-01-05T12:00:00-03:00')); await u.goto('file://'+f); await goal(u,'Gym',50); await tab(u,'day'); await u.click('.slot.free'); shutil.copy(ROOT+'out/Building-Habits-2027.html',f); await u.reload(); ok(await bal(u)==50 and 'Gym' in await u.inner_text('#main') and 'Choose your focus' in await u.inner_text('#main'),"yesterday's data opens in this version")
        await g.set_viewport_size({'width':390,'height':844}); await g.evaluate("startDemo()"); await g.click('.note.demo >> text=Next Monday')
        for v in ('day','week','month','goals','report','shop','settings'): await tab(g,v); ok(await g.evaluate('document.documentElement.scrollWidth')<=390,f'{v} fits a narrow screen')
        ok(not g.errs and not h.errs and not u.errs,'no errors, no network '+str(g.errs+h.errs+u.errs)); print(lib.n,'passed'); await b.close()
asyncio.run(main())
