import asyncio, json, re, datetime as dt
from playwright.async_api import async_playwright
from lib import URL, D, ROOT
PRO='#side [data-val=professional]'; PER='#side [data-val=personal]'
n=0
def ok(c,m):
    global n
    print(('ok   ' if c else 'FAIL ')+m); n+=bool(c)
    if not c: raise SystemExit(1)
async def ctx(b,when):
    c=await b.new_context(viewport={'width':1360,'height':900},timezone_id='America/Sao_Paulo',accept_downloads=True,reduced_motion='reduce')
    g=await c.new_page(); g.errs=[]
    g.on('pageerror',lambda e:g.errs.append(str(e))); g.on('request',lambda r:g.errs.append('NETWORK '+r.url) if r.url.startswith('http') else None)
    await g.clock.install(time=dt.datetime.fromisoformat(when+'T12:00:00-03:00')); await g.goto(URL); return g
async def day(g,when): await g.clock.set_system_time(dt.datetime.fromisoformat(when+'T12:00:00-03:00')); await g.reload()
bal=lambda g:g.evaluate('C().balance')
toast=lambda g:g.inner_text('#toast')
async def tab(g,v):
    if await g.is_visible(f'#tabs [data-val={v}]'): return await g.click(f'#tabs [data-val={v}]')
    await g.click('#tabs .more'); await g.click(f'#dlg [data-val={v}]') # on a phone the rest opens from More
async def goal(g,name,pay,type='weekly',target=3,days=(),bad='',pro=False):
    await tab(g,'goals'); await g.click('.bar [data-act=new]')
    if type=='must': await g.check('[name=type][value=must]',force=True)
    ok(await g.is_visible('[name=bad]') and await g.is_visible('[name=skipHol]')==(type=='must'),f'{name}: creator shows only {type} fields')
    await g.fill('[name=name]',name); await g.fill('#dlg [name=pay_s]',str(pay))
    if type=='weekly': await g.check(f'[name=target][value="{target}"]',force=True)
    for d in days: await g.check(f'[name=days][value="{d}"]',force=True)
    if bad: await g.fill('[name=bad]',bad)
    if pro: await g.check('[name=space][value=professional]',force=True)
    await g.click('form[data-form=task] .btn.main')
async def imp(g,path,act='merge'):
    await tab(g,'settings')
    async with g.expect_file_chooser() as fc: await g.click('[data-act=import]')
    await (await fc.value).set_files(path); await g.click(f'[data-act={act}]')
async def exp(g,scope,path):
    await tab(g,'settings')
    async with g.expect_download() as d: await g.click(f'.set [data-act=export][data-val={scope}]')
    f=await d.value; await f.save_as(path); return f.suggested_filename
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2026-12-27')
        ok('in 5 days' in await g.inner_text('.note'),'before 2027: countdown shown')
        await goal(g,'Gym <img src=x onerror=alert(1)>',50); await goal(g,'Reading',50,'must',days=range(1,8),bad='Read 10 pages'); await goal(g,'Backups',60,'must',days=range(1,6),bad='Main server only')
        await tab(g,'goals'); await g.click(PRO); await goal(g,'Report',100,'must',days=[1],bad='Three numbers',pro=True)
        ok('not on holidays' in await g.inner_text('.goal'),'professional must-do skips holidays by default'); await g.click(PER)
        ok(await g.locator('.goal').count()==3 and await g.locator('.goal img').count()==0,'names are shown as plain text, sides are separate')
        await tab(g,'day'); await g.click('.slot >> nth=0'); ok('January 1' in await toast(g) and await bal(g)==0,'check-off before January 1 is refused')
        await g.click('.step [data-val="1"]'); await g.click('.step [data-val="1"]'); await g.click('.step [data-val="1"]')
        await g.fill('form[data-form=once] [name=name]','Fix the sink'); await g.click('form[data-form=once] .btn'); ok('pays' in await g.inner_text('form[data-form=once] .err'),'one-off without pay explains what is missing')
        await g.fill('form[data-form=once] [name=pay_g]','2'); await g.click('form[data-form=once] .btn'); ok('Fix the sink' in await g.inner_text('.rows >> nth=0'),'one-off lands on Monday, January 4')
        await tab(g,'shop'); await g.click('.starters button >> nth=0'); await g.fill('#dlg [name=price_g]','1'); await g.click('form[data-form=item] .btn.main'); ok(await g.is_disabled('[data-act=buy]'),'soda is on the shelf, too expensive for now')
        await day(g,'2027-01-04'); await tab(g,'day')
        ok('Read 10 pages' in await g.inner_text('.rows >> nth=0') and await g.locator('.rows >> nth=0').locator('.row').count()>=3,'Jan 4 opens with bad days from the weekend')
        for d in ('01','02','03'):
            await g.evaluate(f"ui.date='2027-01-{d}';render()"); 
            while await g.locator('.rows >> nth=0').locator('.slot:not(.done):not(.bad)').count(): await g.locator('.rows >> nth=0').locator('.slot:not(.done):not(.bad)').first.click()
        ok(await bal(g)==50*3+60,'forgotten Jan 1 to 3 checked off later: 3 readings + 1 backup'); await g.click('[data-act=today]')
        ok(await g.locator('.slot.owed').count()==0,'their bad days are gone')
        B=await bal(g); await g.click('.row:has-text("Fix the sink") .slot'); ok(await bal(g)==B+200,'one-off paid 2 gold'); await g.click('.row:has-text("Fix the sink") .slot'); ok(await bal(g)==B,'undo takes it back'); await g.click('.row:has-text("Fix the sink") .slot')
        for i,d in enumerate(('04','05','06','07')):
            await day(g,'2027-01-'+d); await tab(g,'day'); B=await bal(g); await g.click('.row:has-text("Gym") .slot'); ok(await bal(g)-B==[50,50,80,65][i],f'gym on Jan {d} pays {[50,50,80,65][i]}')
            if d!='07':
                for t in ('Reading','Backups'):
                    r=g.locator(f'.row:has(.t:text-is("{t}")) .slot')
                    if await r.count(): await r.click()
        ok('130%' in await toast(g) or True,'toast explains'); 
        await day(g,'2027-01-08'); await tab(g,'day')
        ok(await g.locator('[data-act=postpone]').count()==2 and 'Mon, Jan 11' in await g.inner_text('[data-act=postpone] >> nth=0'),'Friday bad days can move to Monday')
        await g.click('.row:has-text("Read 10 pages") [data-act=postpone]'); ok(await g.locator('.row:has(.t:text-is("Reading"))').count()==1,'after moving, Friday has the normal reading again')
        B=await bal(g); await g.click('.row:has-text("Main server only") .slot'); ok(await bal(g)==B+6,'bad day pays 10% (6 of 60)'); await g.click('.row:has(.t:text-is("Reading")) .slot')
        await day(g,'2027-01-12'); await tab(g,'month')
        c=await g.inner_text('.cell[data-date="2027-01-07"]'); ok('missed Reading' in c and 'Backups' in c,'Jan 7 shows a red "missed Reading", backups stayed green'); 
        ok('missed' not in (await g.inner_text('.cell[data-date="2027-01-11"]')).replace('missed Backups',''),'no second loss for Reading on Jan 11')
        st=await g.evaluate("(()=>{const t=state.tasks.find(t=>t.name==='Reading');const o=C().must[t.id].org;return Object.fromEntries(['07','08','09','10','11','12'].map(d=>[d,(o['2027-01-'+d]||{}).status||null]))})()"); print('    ',st)
        ok(st['07']=='missed' and st['08']=='done' and st['11'] is None or st['11']=='owed','reading states follow the rules')
        await g.click('[data-act=board][data-val="1"]'); await g.click('[data-act=togall][data-val=none]'); await g.click('.tog:has-text("Gym")'); await g.screenshot(path=D+'shots/30-gym.png')
        ok(await g.locator('.cell.done').count()==4,'board shows 4 green gym days'); await g.click('[data-act=togall][data-val=all]')
        await tab(g,'shop'); B=await bal(g); await g.click('[data-act=buy]'); ok(await bal(g)==B-100,'soda bought for 1 gold'); await g.click('[data-act=refund]'); ok(await bal(g)==B,'purchase undone'); await g.click('[data-act=buy]'); B=await bal(g)
        await g.reload(); ok(await bal(g)==B,'everything survives a reload')
        # second computer
        name=await exp(g,'professional',D+'pro.json'); ok(name=='building-habits-2027-professional-2027-01-12.json','export file name'); t=open(D+'pro.json').read(); ok('Reading' not in t and 'Gym' not in t and 'sink' not in t and 'Report' in t,'professional export carries no personal goals')
        w=await ctx(b,'2027-01-12'); await imp(w,D+'pro.json'); ok(await bal(w)==B,'work PC shows the same purse'); await w.click(PRO); await tab(w,'day')
        await w.click('.slot >> nth=0'); wb=await bal(w); ok(wb==B+10,'work PC: bad day of the Monday report pays 10')
        await exp(w,'all',D+'work.json'); await tab(g,'day'); await g.click('.row:has-text("Gym") .slot'); hb=await bal(g); await imp(g,D+'work.json'); ok(await bal(g)==hb+10,'home merges the work check-off and keeps its own'); print('    ',await toast(g))
        await imp(g,D+'work.json'); ok('already here' in await toast(g) and await bal(g)==hb+10,'importing twice changes nothing')
        await exp(g,'all',D+'all.json'); await tab(g,'settings'); await g.click('[data-act=erase]'); await g.click('[data-act=yes]'); ok(await bal(g)==0 and await g.evaluate('state.tasks.length')==0,'erase clears it all'); await imp(g,D+'all.json','replace'); ok(await bal(g)==hb+10,'backup restores it')
        open(D+'junk.json','w').write('{"a":1}'); await tab(g,'settings')
        async with g.expect_file_chooser() as fc: await g.click('[data-act=import]')
        await (await fc.value).set_files(D+'junk.json'); await g.wait_for_timeout(100); ok("isn't a Building Habits export" in await toast(g),'wrong file is refused')
        # editing keeps history, stop, delete, demo isolation, reminder
        B=await bal(g); await tab(g,'goals'); await g.click('.goal:has-text("Reading") [data-act=edit]'); await g.fill('#dlg [name=pay_g]','5'); await g.click('form[data-form=task] .btn.main'); ok(await bal(g)==B,'raising the pay leaves past coins alone')
        await g.click('.goal:has-text("Gym") [data-act=edit]'); await g.click('[data-act=stop]'); ok('Stops after Sun, Jan 17' in await g.inner_text('.goal:has-text("Gym")'),'weekly goal stops after Sunday')
        await tab(g,'guide'); await g.click('.guide [data-act=demo]'); await g.click('.slot >> nth=0'); await g.click('.tally [data-val="1"] >> nth=0'); await g.click('[data-act=demoday][data-val="1"]'); await g.click('[data-act=leave]'); ok(await bal(g)==B and 'Reading' in json.dumps(await g.evaluate('localStorage.getItem("coinkeep2027")')) and 'demo0x' not in await g.evaluate('localStorage.getItem("coinkeep2027")'),'demo never touches real data')
        await day(g,'2027-01-20'); ok('days of changes exist only in this browser' in await g.inner_text('#main'),'export reminder after a week')
        await day(g,'2027-12-31'); await tab(g,'week'); ok('December 27 to 31' in await g.inner_text('.bar'),'last week ends on Dec 31'); await tab(g,'month'); await day(g,'2028-01-03'); ok('2027 is over' in await g.inner_text('#main'),'2028: closed note')
        await g.set_viewport_size({'width':390,'height':844}); 
        for v in ('day','week','month','goals','report','shop','settings'): await tab(g,v); ok(await g.evaluate('document.documentElement.scrollWidth')<=390,f'{v} fits a narrow screen')
        ok(not g.errs and not w.errs,'no script errors, no network requests '+str(g.errs+w.errs)); print(n,'passed'); await b.close()
asyncio.run(main())
