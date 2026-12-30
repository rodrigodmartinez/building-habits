import asyncio, sys
from lib import *
import lib as L
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2026-12-30'); T=lambda s='#main':g.inner_text(s)
        slot=lambda n:g.click(f'.row:has(.t:text-is("{n}")) .slot')
        for i,x in enumerate(('One','Two','Three','Four')): await goal(g,x,40,'must',days=range(1,8),bad='Small '+x) if i<3 else None
        await goal(g,'Four',40,'must',days=range(1,8),bad='Small Four') if False else None
        await tab(g,'goals'); await g.click('.bar [data-act=new]'); await g.check('[name=type][value=must]',force=True); await g.fill('[name=name]','Four'); await g.fill('#dlg [name=pay_s]','40')
        for d in range(1,8): await g.check(f'[name=days][value="{d}"]',force=True)
        await g.fill('[name=bad]','Small Four'); await g.click('form[data-form=task] .btn.main'); await g.click('[data-act=anyway]')
        await tab(g,'goals'); await g.click('.bar [data-act=new]'); await g.fill('[name=name]','Guitar'); await g.fill('#dlg [name=pay_s]','50'); await g.check('[name=target][value="4"]',force=True); await g.click('form[data-form=task] .btn.main'); await g.click('[data-act=anyway]')
        await g.evaluate("(()=>{for(const t of state.tasks){t.start='2027-01-04';t.revs[0].from='2027-01-04';stamp(t)}commit()})()"); await tab(g,'day'); ok(await g.locator('.picks').count()==0,'no finish line before 2027')
        await day(g,'2027-01-04'); await tab(g,'day'); t=await T('.picks'); ok('Today is a good day if you finish these three' in t and all(x in t for x in ('One','Two','Three')) and 'Four' not in t,'three must-dos are picked')
        ok('Four' in await T('.card:has(h3:text-is("Other must-dos"))') and await g.locator('.picks [data-act=swap]').count()==3,'the fourth is below, and each pick can be swapped')
        await g.click('.picks .row:has-text("Two") [data-act=swap]'); t=await T('#dlg'); ok('Swap Two' in t and 'Four' in t and 'Guitar' in t and 'Weekly goal, 0 of 4' in t and 'Just take it out' not in t,'swap offers the rest of the day, and three stay three')
        await g.click('#dlg [data-act=swapto]:has-text("Guitar")'); t=await T('.picks'); print(repr(await T('.stack'))) if '-v' in sys.argv else None; ok('Guitar' in t and 'Two' not in t,'Guitar took the place of Two')
        await slot('One'); ok("done for today" not in await toast(g) and '1 of 3 done' in await T('.picks'),'one done, two to go')
        await slot('Three'); await slot('Guitar'); t=await T('.picks'); ok("You're done for today" in await toast(g) and "You're done for today" in t and '2 must-dos are excused' in t and 'pass for your weekly goals' in t,'the third one finishes the day')
        ok(await g.locator('.row.opt').count()==2 and 'Nothing comes tomorrow if you skip it' in await T(),'the rest is optional'); ok(await bal(g)==130,'the finish pays nothing by itself')
        ok('Finished day' in await T('.bar h2'),'the day carries the flag'); await tab(g,'week'); ok(await g.locator('.dayb .fin').count()==1 and '1 finished day' in await T('.side') and 'it can cover one missing time' in await T('.side'),'week page counts it'); await tab(g,'month'); ok(await g.locator('.cell .fin').count()==1,'month shows the flag')
        await tab(g,'day'); await slot('Guitar'); ok("done for today" not in await T('.picks'),'unchecking reopens the day'); await slot('Guitar')
        await day(g,'2027-01-05'); t=await T('.picks'); ok(t.index('Two')<t.index('One') and 'Four' in t and 'Three' not in t and t.count("can't be swapped")==2,'the excused two come first and are locked')
        ok('Bad day' not in (await T('.picks')).replace('Bad day?','').replace('Bad day version:',''),'no bad day came from the excused ones'); ok(await bal(g)==130,'excused pays nothing')
        await tab(g,'month'); t=await T('.cell[data-date="2027-01-04"]'); ok('Two, excused' in t and 'missed' not in t,'calendar shows them as excused, not missed'); await tab(g,'week'); ok(await g.locator('.week .slot.excused').count()==2,'week page shows two grey marks')
        await tab(g,'day'); await slot('One'); await day(g,'2027-01-06'); await tab(g,'day'); t=await T(); ok(all('Small '+x in t for x in ('Two','Three','Four')),'an unfinished day keeps the bad day rules'); 
        # weekly: the example from the plan
        await g.evaluate("(()=>{const id=n=>state.tasks.find(t=>t.name===n).id;for(const d of ['2027-01-05','2027-01-06','2027-01-07','2027-01-08']){state.picks['personal|'+d]={ids:[id('One')],at:Date.now()};state.checks[id('One')+'|'+d+'|r']={on:true,at:1};for(const n of ['Two','Three','Four'])state.checks[id(n)+'|'+d+'|r']={on:true,at:1}}state.checks[id('Guitar')+'|2027-01-06|r']={on:true,at:1};commit()})()")
        await day(g,'2027-01-11'); await tab(g,'report'); t=await T(); ok('5 finished days' in t and 'covered what was missing on Guitar' in t and '2 of 4' in t and 'Excused' in t,'5 finished days and 2 of 4: the week is excused'); 
        u=await g.evaluate("(()=>{const c=C(),t=state.tasks.find(t=>t.name==='Guitar');return [c.week[t.id]['2027-01-04'].status,c.week[t.id]['2027-01-04'].covered,finished(c,'2027-01-04','2027-01-10').tot]})()"); ok(u[:2]==['excused',2],'covered two times')
        await tab(g,'day'); t=await T('.picks'); ok(t.index('Guitar')<t.index('One') and "can't be swapped" in t,'an excused weekly goal leads the next week'); await tab(g,'goals'); ok('1 excused' in await T('.goal:has-text("Guitar")'),'goals page counts it')
        await exp(g,'all',D+'f1.json'); h=await ctx(b,'2027-01-11'); await imp(h,D+'f1.json'); ok(await h.evaluate('canonData(state)')==await g.evaluate('canonData(state)'),'picks travel in the export')
        # focus for each side, guide, neutral wording
        await tab(g,'day'); await g.click('.focus [data-act=focus]'); ok(await g.get_attribute('[name=goal]','placeholder')=='I can play five songs on the guitar from start to finish' and await g.locator('#dlg [name=space]').count()==0,'neutral example, no side field'); await g.fill('[name=goal]','Book done'); await g.click('form[data-form=focus] .btn.main')
        await g.click(PRO); t=await T('.focus'); ok("professional focus for January to June isn't set" in t and 'Book done' not in t,'the other side has its own focus'); await g.click('.focus [data-act=focus]'); await g.fill('[name=goal]','Meeting in English'); await g.click('form[data-form=focus] .btn.main'); ok('Professional focus until June 30' in await T('.focus') and 'Meeting in English' in await T('.focus'),'professional focus set')
        await g.click(PER); ok('Book done' in await T('.focus'),'personal focus still there'); await exp(g,'professional',D+'f2.json'); t=open(D+'f2.json').read(); ok('Meeting in English' in t and 'Book done' not in t and 'personal|' not in t,'professional export carries only its own focus and picks')
        await tab(g,'guide'); t=await T(); ok(all(x in t for x in ('Weekly goals','Must-dos','Bad days','Bad habits','Focus and milestones','Note to yourself','Independence Day' if False else 'National holidays')) and t.count("Why it's there")==15 and t.count('What we want out of it')==15,'guide explains 14 parts, each with a why and a what for'); await g.click('.jumps [data-val=habits]'); ok(await g.evaluate("document.querySelector('#g-habits').getBoundingClientRect().top")<200,'the guide jumps to a part')
        src=open(ROOT+'out/Building-Habits-2027.html').read(); ok(not any(x in src for x in ('80 kg','I am heavier','Skipped lunch','What do you look like')),'no weight or body examples left')
        await g.click('.guide [data-act=demo]'); t=await T(); ok('60,000 words' in t and 'Today is a good day if' in t,'demo shows the finish line'); await g.click(PRO); ok('I lead a whole meeting in English' in await T('.focus'),'demo has a focus for each side'); await g.click(PER); await tab(g,'month'); ok('excused' in await T('.cell[data-date="2027-03-16"]') and await g.locator('.cell .fin').count()>4,'demo shows an excused must-do and finished days')
        ok(g.errs==[] and h.errs==[],f'no errors, no network {g.errs[:2]}'); print(L.n,'passed'); await b.close()
asyncio.run(main())
