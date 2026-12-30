import asyncio, os, shutil, json
from lib import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2026-12-28')
        async def add(g,name,base='',cut='2',pct=False,gold=''):
            await tab(g,'goals'); await g.click('[data-act=newbad]'); await g.fill('#dlg [name=name]',name); await g.fill('[name=base]',base); await g.fill('[name=cut]',cut)
            if pct: await g.check('[name=ckind][value=p]',force=True)
            if gold: await g.fill('#dlg [name=pay_g]',gold)
            box=await g.inner_text('#paybox'); await g.click('form[data-form=habit] .btn.main'); return box
        box=await add(g,'Soda','12','2',gold='1'); ok('At most 10 a week' in box and 'At most 8' in box and 'January 4' in box,'creator previews 10, then 8, and says week 1 starts January 4')
        box=await add(g,'Phone in bed','','20',True); ok('Only counted' in box and 'minus 20%' in box,'no starting number: counts two weeks first')
        await tab(g,'goals'); ok('First goal: at most 10 a week. Drops by 2 every two weeks' in await g.inner_text('.goal:has-text("Soda")'),'goals page describes the plan'); ok('No coins' in await g.inner_text('.goal:has-text("Phone")'),'coins are optional')
        await tab(g,'day'); await g.click(f'.row:has-text("Soda") [data-val="1"]') if not await g.is_disabled('.row:has-text("Soda") [data-val="1"]') else None
        ok(await g.evaluate('Object.keys(state.tallies).length')==0,'nothing can be marked before 2027'); await tab(g,'report'); ok('January 4' in await g.inner_text('#main'),'report explains when it starts')
        plus=lambda n:f'.row.bh:has(.t:text-is("{n}")) [data-val="1"]'
        async def mark(g,name,k):
            for _ in range(k): await g.click(plus(name))
        await day(g,'2027-01-02'); await tab(g,'day'); await mark(g,'Soda',3); ok('The goal of at most 10 a week starts on Monday, January 4' in await toast(g),'January 1 to 3 only counts')
        await day(g,'2027-01-05'); await tab(g,'day'); await mark(g,'Soda',7); await mark(g,'Phone in bed',10); t=await g.inner_text('.row.bh:has-text("Soda")')
        ok("You did this 3 times last week. Let's aim for at most 10 this week." in t and 'This week: 7 of at most 10' in t,'day page: last week and the aim for this week')
        ok("Phone in bed: 10 this week." in await toast(g),'the message repeats while marking'); await g.click('.row.bh:has-text("Soda") [data-val="-1"]'); ok(await g.inner_text('.row.bh:has-text("Soda") output')=='6','a mark can be taken back')
        await day(g,'2027-01-10'); await tab(g,'day'); await mark(g,'Soda',4); ok('at the limit' in await g.inner_text('.row.bh:has-text("Soda")') and await bal(g)==0,'10 of 10: at the limit, nothing paid while the week runs')
        await day(g,'2027-01-11'); ok(await bal(g)==100 and '1 of 1 bad-habit goal met, which earned you 1 gold' in await g.inner_text('#main'),'Monday: report note, 1 gold earned')
        await g.click('.checkin [data-val=report]'); r=await g.inner_text('.badzone table.rep'); ok('Jan 4 to 10' in await g.inner_text('.bar') and 'Goal met' in r and 'Only counted' in r and '+7' in r,'report opens on last week, with change and result'); await tab(g,'day'); await g.click('.checkin li:has-text("Look back") [data-act=skip]'); ok('Look back at last week' not in await g.inner_text('#main'),'the look back can be skipped')
        await mark(g,'Soda',9); await mark(g,'Phone in bed',6)
        await day(g,'2027-01-18'); ok(await bal(g)==200,'second week met: another gold'); await tab(g,'day'); t=await g.inner_text('.card:has(.bh)'); ok('at most 8 this week' in t and 'at most 6 this week' in t,'goals dropped: 10 to 8, and average 8 minus 20% is 6')
        await mark(g,'Soda',9); ok('1 over the goal' in await toast(g),'going over is said right away'); await tab(g,'report'); ok('stays at 8' in await g.inner_text('.trend >> nth=0'),'report: goal will stay at 8')
        await tab(g,'week'); ok('Over by 1' in await g.inner_text('table.week >> nth=2'),'week page shows it'); await tab(g,'month'); ok('9×' in await g.inner_text('.cell[data-date="2027-01-18"]') and 'Soda 9/8' in await g.inner_text('.cell.wk >> nth=3'),'month shows the count and the week')
        await day(g,'2027-02-01'); await tab(g,'day'); ok('at most 8 this week' in await g.inner_text('.row.bh:has-text("Soda")'),'goal stayed at 8 after a bad two weeks')
        # edit goal by hand, two PCs marking the same day
        await tab(g,'goals'); await g.click('.goal:has-text("Soda") [data-act=edit]'); ok(await g.input_value('[name=goal]')=='8','edit shows the goal in force'); B=await bal(g); await g.fill('[name=goal]','5'); await g.fill('#dlg [name=pay_g]','3'); await g.click('form[data-form=habit] .btn.main'); ok(await bal(g)==B,'editing leaves paid weeks alone')
        await tab(g,'day'); ok('at most 5 this week' in await g.inner_text('.row.bh:has-text("Soda")'),'new goal applies this week'); await mark(g,'Soda',2)
        await exp(g,'all',D+'h1.json'); w=await ctx(b,'2027-02-01'); await imp(w,D+'h1.json'); await tab(w,'day'); await mark(w,'Soda',1); await exp(w,'all',D+'h2.json'); await tab(g,'day'); await mark(g,'Soda',1); await imp(g,D+'h2.json'); await tab(g,'day'); ok(await g.inner_text('.row.bh:has-text("Soda") output')=='4','2 + 1 at home and 1 at work on the same day make 4')
        await exp(g,'professional',D+'h3.json'); ok('Soda' not in open(D+'h3.json').read(),'professional export hides personal bad habits')
        await tab(g,'goals'); await g.click('.goal:has-text("Phone") [data-act=edit]'); await g.click('[data-act=stop]'); ok('Stops after Sun, Feb 7' in await g.inner_text('.goal:has-text("Phone")'),'bad habit can be stopped'); await g.click('.goal:has-text("Soda") [data-act=edit]'); await g.click('[data-act=del]'); await g.click('[data-act=yes]'); ok(await bal(g)==0,'deleting removes its coins, as warned')
        await tab(g,'shop'); m=await g.inner_text('#main'); ok('smallest' not in m.lower() and 'platinum' not in m.lower(),'no coin legend in the shop')
        # first version's data, same file path, new file
        os.makedirs('/tmp/up',exist_ok=True); f='/tmp/up/Building-Habits-2027.html'; earlier('v1',f)
        c=await b.new_context(viewport={'width':1360,'height':900},timezone_id='America/Sao_Paulo',reduced_motion='reduce'); u=await c.new_page(); u.errs=[]; u.on('pageerror',lambda e:u.errs.append(str(e)))
        await u.clock.install(time=dt.datetime.fromisoformat('2027-01-05T12:00:00-03:00')); await u.goto('file://'+f)
        await u.click('#tabs [data-val=goals]'); await u.click('.bar [data-act=new]'); await u.fill('[name=name]','Gym'); await u.fill('#dlg [name=pay_s]','50'); await u.click('form[data-form=task] .btn.main'); await u.click('#tabs [data-val=day]'); await u.click('.slot.free'); old=await u.evaluate('C().balance')
        shutil.copy(ROOT+'out/Building-Habits-2027.html',f); await u.reload(); ok(old==50 and await u.evaluate('C().balance')==50 and 'Gym' in await u.inner_text('#main') and await u.locator('.head').count()==1,"the first version's data opens in the new file"); 
        ok(not g.errs and not w.errs and not u.errs,'no errors, no network '+str(g.errs+w.errs+u.errs)); import lib; print(lib.n,'passed'); await b.close()
asyncio.run(main())
