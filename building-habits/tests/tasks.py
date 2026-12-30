import asyncio
from lib import *
import lib as L
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2026-12-29'); T=lambda s='#main':g.inner_text(s)
        S=lambda:g.evaluate("state.todos.filter(x=>!x.deleted).map(x=>x.text+':'+x.st).sort().join()")
        icon=lambda n:g.locator(f'.tl:has(> .tx:text-is("{n}")) > .sti')
        async def put(n,st): await icon(n).click(); await g.click(f'.stpick [data-val={st}]')
        await tab(g,'tasks'); t=await T(); ok('No personal tasks yet' in t and all(w in t for w in ('To do','Working on it','Awaiting someone','Finished')),'an empty page explains the four icons')
        await g.fill('.tadd input','Paint the wall'); await g.keyboard.press('Enter'); ok(await g.evaluate("document.activeElement.name")=='text' and await g.input_value('.tadd input')=='','after Enter the field is ready for the next one'); await g.keyboard.type('Call the bank'); await g.click('.tadd .btn')
        await g.fill('.tadd input','   '); await g.keyboard.press('Enter'); ok(await S()=='Call the bank:todo,Paint the wall:todo','two tasks, and an empty one is ignored')
        sub='.tk:has(.main .tx:text-is("Paint the wall")) .subadd input'
        await g.fill(sub,'Buy paint'); await g.keyboard.press('Enter'); await g.keyboard.type('Move the sofa'); await g.keyboard.press('Enter'); await g.keyboard.type('Borrow a ladder'); await g.keyboard.press('Enter'); ok(await g.locator('.tk li').count()==3 and '0/3' in await T(),'three subtasks typed one after another')
        t=await T(); ok(not any(w in t for w in ('To do','Working on it','Awaiting')),'only icons on the cards, no state words')
        await put('Borrow a ladder','wait'); ok('Paint the wall:todo' in await S() and 'Borrow a ladder:wait' in await S(),'awaiting a subtask leaves its task alone')
        await put('Buy paint','doing'); ok('Paint the wall:doing' in await S(),'a subtask in motion starts its task'); ok(await g.evaluate("document.activeElement.dataset.act")=='st','the keyboard stays where it was')
        i=await icon('Buy paint').bounding_box(); x,y=i['x']+i['width']/2,i['y']+i['height']/2; await g.mouse.click(x,y); await g.mouse.click(x,y); ok('Buy paint:done' in await S() and '1/3' in await T(),'tapping the icon twice finishes it'); ok('Undo' in await toast(g),'with Undo'); await g.click('[data-act=undo]'); ok('Buy paint:doing' in await S(),'and Undo takes it back')
        await icon('Buy paint').click(); await g.keyboard.press('Escape'); ok(await g.locator('.stpick').count()==0 and 'Buy paint:doing' in await S(),'Escape closes the icons'); await icon('Buy paint').click(); await g.click('h2'); ok(await g.locator('.stpick').count()==0,'so does a click elsewhere')
        # filters
        await g.click('.stf .wait'); ok('Paint the wall' in await T('.tks') and 'Call the bank' not in await T('.tks'),'filter shows tasks with something awaiting'); await g.click('.stf .wait'); ok('Call the bank' in await T('.tks'),'and clears'); ok((await T('.tks')).index('Paint')<(await T('.tks')).index('Call'),'what you are working on comes first')
        # finishing
        await put('Buy paint','done'); await put('Move the sofa','done'); await put('Borrow a ladder','done'); ok('last subtask' in await toast(g),'the last subtask offers to finish the task'); await g.click('[data-act=fintodo]'); ok('Paint the wall:done' in await S() and await g.locator('.tks:not(.old) .tk').count()==1,'finished tasks fold away'); await g.click('.tfb'); ok('Paint the wall' in await T('.tks.old'),'and open again')
        await put('Move the sofa','todo'); ok('Paint the wall:doing' in await S(),'reopening a subtask brings the task back'); await put('Paint the wall','done'); ok('with 1 open subtask' in await toast(g) and 'Move the sofa:done' in await S(),'finishing a task finishes what is left'); await g.click('[data-act=undo]'); ok('Move the sofa:todo' in await S() and 'Paint the wall:doing' in await S(),'Undo restores each one')
        # the window
        await g.click('.tx:text-is("Move the sofa")'); ok(await g.evaluate("document.activeElement.value")=='Move the sofa','tapping a subtask opens the task on that line'); await g.keyboard.press('Enter'); await g.keyboard.type('Cover the floor'); await g.fill('#dlg .subs li:nth-child(1) input','Move the big sofa'); await g.click('#dlg .main .sti'); await g.keyboard.press('Escape'); ok(await g.is_visible('#dlg'),'Escape on the icons does not close the window')
        await g.click('#dlg .main .sti'); await g.click('#dlg .stpick [data-val=wait]'); await g.fill('#dlg [name=note]','Two coats.\nWhite <b>'); await g.click('#dlg li:has(input[value="Buy paint"]) .x'); await g.click('#dlg .foot .btn.main')
        s=await S(); ok('Paint the wall:wait' in s and 'Move the big sofa:todo' in s and 'Cover the floor:todo' in s and 'Buy paint' not in s and 'White <b>' in await T(),'window saves names, notes, icon, new and removed lines')
        await g.click('.main .tx:text-is("Paint the wall")'); await g.fill('#dlg [name=text]',' '); await g.click('#dlg .foot .btn.main'); ok('Write what the task is' in await T('#dlg'),'a task needs words'); await g.click('#dlg .foot [data-act=close]')
        await g.reload(); await tab(g,'tasks'); ok(await S()==s,'still there after closing the app')
        # sides, delete
        await g.click('.main .tx:text-is("Call the bank")'); await g.check('#dlg [name=space][value=professional]',force=True); await g.click('#dlg .foot .btn.main'); ok('Call the bank' not in await T('#main') and 'Moved to Professional' in await toast(g),'moved to the other side'); await g.click(PRO); ok('Call the bank' in await T() and 'Paint' not in await T(),'each side has its own tasks')
        await g.click('.main .tx:text-is("Call the bank")'); await g.click('#dlg [data-act=deltodo]'); ok('Call the bank' not in await S(),'deleted'); await g.click('[data-act=undo]'); ok('Call the bank:todo' in await S(),'and undone'); await put('Call the bank','done'); await g.click('.tfb') if await g.locator('.tks.old').count()==0 else None; await g.click('[data-act=tclear]'); ok('Call the bank' not in await g.evaluate("localStorage.getItem('coinkeep2027')"),'deleted tasks leave no words behind')
        await exp(g,'all',D+'t.json'); h=await ctx(b,'2026-12-29'); await imp(h,D+'t.json'); ok('tasks or subtasks added' in await toast(h) and await h.evaluate('canonData(state)')==await g.evaluate('canonData(state)'),'tasks travel in the export')
        ok(await bal(g)==0,'no coins for tasks')
        # phone
        await h.set_viewport_size({'width':390,'height':844}); ok(await h.is_hidden('#side') and await h.inner_text('#which')=='Personal' and (await h.locator('.head .top').bounding_box())['height']<56,'phone: one slim line on top, showing the side you are on')
        await h.click('#tabs .more'); await h.click('#dlg [data-act=side][data-val=professional]'); ok(await h.inner_text('#which')=='Professional' and await h.is_hidden('#dlg') and await h.evaluate('document.body.dataset.space')=='professional','phone: you change sides in More'); ok([await h.is_visible(f'#tabs [data-val={v}]') for v in ('day','week','month','tasks','goals')]==[True]*4+[False],'phone: Tasks is in the bar, Goals in More'); await tab(h,'goals'); ok('Professional goals' in await h.inner_text('#main') or 'professional' in (await h.inner_text('#main')).lower(),'phone: Goals opens from More')
        ok(g.errs==[] and h.errs==[],f'no errors, no network {g.errs[:2]}{h.errs[:2]}'); print(L.n,'passed'); await b.close()
asyncio.run(main())
