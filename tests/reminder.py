import asyncio
import lib; from lib import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2027-01-12'); n=lambda:g.evaluate('live().length'); M=lambda:g.inner_text('#many')
        for x in ('A','B','C'): await goal(g,x,10)
        ok(await n()==3,'three goals: no reminder')
        async def fourth(name,pro=False,type='weekly'):
            await tab(g,'goals'); await g.click('.bar [data-act=new]'); await g.fill('[name=name]',name); await g.fill('#dlg [name=pay_s]','10')
            if type=='must': await g.check('[name=type][value=must]',force=True); await g.check('[name=days][value="1"]',force=True)
            if pro: await g.check('[name=space][value=professional]',force=True)
            await g.click('form[data-form=task] .foot.end .btn.main')
        await fourth('D'); ok('your 4th personal goal' in await M() and await n()==3,'the 4th brings the reminder and is not saved yet'); await g.screenshot(path='shots/many.png')
        await g.click('#many [data-act=close]'); ok(await n()==3,'Cancel creates nothing')
        await fourth('D'); await g.click('[data-act=anyway]'); ok(await n()==4 and not await g.is_visible('#dlg'),'Create anyway works')
        await fourth('E',type='must'); ok('5th' in await M(),'must-dos count too'); await g.click('[data-act=later]'); ok(await g.input_value('[name=start]')=='2027-02-01' and await g.input_value('[name=name]')=='E','Start it later suggests February 1 and keeps what was typed'); await g.click('form[data-form=task] .foot.end .btn.main'); ok(await n()==5 and 'Starts Mon, Feb 1' in await g.inner_text('.goal:has(.t:text-is("E"))') ,'it is created for that day')
        await fourth('Work',pro=True); ok(await n()==6,'the other side has its own count')
        await g.click('.goal:has(.t:text-is("A")) [data-act=edit]'); await g.fill('#dlg [name=pay_s]','20'); await g.click('form[data-form=task] .foot.end .btn.main'); ok(await n()==6 and not await g.is_visible('#dlg'),'editing never brings it up')
        await g.click('[data-act=newbad]'); await g.fill('#dlg [name=name]','Soda'); await g.click('form[data-form=habit] .btn.main'); ok(await g.evaluate('state.habits.length')==1,'bad habits do not count')
        await g.click('.goal:has(.t:text-is("B")) [data-act=edit]'); await g.click('[data-act=stop]'); await day(g,'2027-01-19'); await tab(g,'goals'); await g.click('.goal:has(.t:text-is("B")) [data-act=edit]'); await g.click('[data-act=again]'); ok('5th personal goal' in await g.inner_text('#dlg'),'Start again reminds too'); await g.click('[data-act=yes]'); ok(await g.locator('.goal:has(.t:text-is("B"))').count()==2,'and can go ahead')
        ok(not g.errs,'no errors '+str(g.errs)); print(lib.n,'passed'); await b.close()
asyncio.run(main())
