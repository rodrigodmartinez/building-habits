# No quote is written out here on purpose: the texts come from the page itself.
from lib import *
import subprocess, html
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await ctx(b,'2026-12-29'); Q=lambda:g.locator('#main .qday'); L=lambda:g.locator('.qs li'); M=lambda:g.inner_text('#main')
        subprocess.run(['node',ROOT+'tools/quotes.mjs','out',D+'plain.json'],check=True,capture_output=True); plain=json.load(open(D+'plain.json')); days=[x['date'] for x in plain]
        want=[(dt.date(2027,1,1)+dt.timedelta(i)) for i in range(365)]; want=[d.isoformat() for d in want if d.weekday()<5]
        ok(days==want and len(want)==261,'one quote for each of the 261 weekdays of 2027'); ok(len({x['text'] for x in plain})==261,'no quote appears twice')
        ok(all(x['by'] and x['from'] and len(x['text'])<=180 for x in plain),'each has an author, a source and a length that fits')
        gap={}; near=999
        for i,x in enumerate(plain): near=min(near,i-gap.get(x['by'],-999)); gap[x['by']]=i
        ok(near>=15,f'the same author never comes back in under three weeks (closest: {near} weekdays)')
        ok(await g.evaluate('PILE.length===QDAYS.length&&QDAYS.every((d,i)=>{const q=unwrap(i);return q.text&&q.by&&q.from})'),'the app reads all of them')
        for f in ('out/Building-Habits-2027.html','docs/index.html','src/quotes.js'):
            s=open(ROOT+f).read(); ok(not any(x['text'] in s or html.escape(x['text']) in s for x in plain),f'{f} has none of them in plain sight')
        # the opening message can be put away
        note='#notes, .note'; ok('Check-offs open' in await g.inner_text('body'),'the opening message shows before January'); await g.click('[data-act=gotit]'); ok('Check-offs open' not in await g.inner_text('body'),'"Got it" puts it away'); await g.reload(); ok('Check-offs open' not in await g.inner_text('body'),'and it stays away after a reload')
        # before the year starts
        ok(await Q().count()==0,'no quote before 2027'); await tab(g,'quotes'); ok('Friday, January 1' in await M(),'the empty page says when the first one comes'); ok(await g.evaluate("quoteOn('2027-01-01')")is None,'the first one is not given away early')
        await exp(g,'all',D+'q0.json')
        # January
        T=lambda d:plain[days.index(d)]['text']
        await day(g,'2027-01-01'); await tab(g,'day'); ok(T('2027-01-01') in await Q().inner_text(),'January 1 shows its own quote'); await tab(g,'quotes'); ok('today' in await M() and T('2027-01-01') not in await M(),'and it is not on the Quotes page yet')
        await day(g,'2027-01-02'); await tab(g,'day'); ok(await Q().count()==0,'none on a Saturday'); await tab(g,'quotes'); ok(await L().count()==1 and T('2027-01-01') in await M(),'the day after, it is on the Quotes page')
        await day(g,'2027-01-04'); await tab(g,'day'); ok(T('2027-01-04') in await Q().inner_text(),'Monday has a new one'); await side(g,'professional'); ok(await Q().count()==1,'on both sides'); await side(g,'personal')
        await g.click('[data-act=step][data-val="1"], .bar .step button:last-child'); ok(await Q().count()==0,'looking at another day shows no quote'); await day(g,'2027-01-04'); await tab(g,'day')
        await g.click('[data-act=hidequote]'); ok(await Q().count()==0,'dismissing makes it disappear'); await g.click('#toast .tundo'); ok(await Q().count()==1,'Undo brings it back'); await g.click('[data-act=hidequote]'); await side(g,'professional'); ok(await Q().count()==0,'dismissed on one side is dismissed on both'); await side(g,'personal'); await g.reload(); ok(await Q().count()==0,'and after a reload')
        await exp(g,'all',D+'q1.json'); await day(g,'2027-01-05'); await tab(g,'day'); ok(T('2027-01-05') in await Q().inner_text(),'the next day has a new one'); await tab(g,'quotes'); ok(T('2027-01-04') in await M() and await L().count()==2,'a dismissed quote still reaches the Quotes page')
        # another device
        h=await ctx(b,'2027-01-04'); await tab(h,'day'); ok(await h.locator('.qday').count()==1,'another device shows it'); await imp(h,D+'q1.json'); await tab(h,'day'); ok(await h.locator('.qday').count()==0,'until it receives the dismissal')
        h2=await ctx(b,'2026-12-30'); ok('Check-offs open' in await h2.inner_text('body'),'the opening message shows on a new device'); await imp(h2,D+'q0.json'); ok('Check-offs open' not in await h2.inner_text('body'),'until it receives the "Got it"')
        # later in the year, without having opened the app
        await day(g,'2027-06-30'); await tab(g,'quotes'); t=await M(); past=[x for x in plain if x['date']<'2027-06-30']; ok(await L().count()==len(past),f'June 30: {len(past)} quotes, with the days the app was closed'); norm=lambda s:re.sub(r'\s+',' ',s)
        ok(await g.eval_on_selector_all('.qs time','l=>l.map(x=>x.dateTime)')==[x['date'] for x in past][::-1],'newest on top, January 1 at the bottom'); src=norm(await g.content()); ok(not any(norm(x['text'])in src or html.escape(x['text'],quote=False) in src for x in plain if x['date']>='2027-06-30'),'nothing of today or later anywhere in the page')
        await day(g,'2028-01-03'); await tab(g,'quotes'); ok(await L().count()==261 and (await g.get_attribute('.qs time >> nth=0','datetime'))=='2027-12-31','after the year, all 261 are there'); await tab(g,'day'); ok(await Q().count()==0,'and the Day page has none')
        # hearts
        k=await ctx(b,'2027-01-08'); H=lambda d:k.locator(f'#main [data-act=heart][data-date="{d}"]'); on=lambda d:H(d).get_attribute('aria-pressed'); await tab(k,'day'); ok(await H('2027-01-08').count()==1,'today\'s quote has a heart on the Day page'); await H('2027-01-08').click(); ok(await on('2027-01-08')=='true','it fills in, and the quote stays'); await k.click('[data-act=hidequote]')
        await tab(k,'quotes'); ok(await H('2027-01-08').count()==0 and await k.locator('.love b').inner_text()=='0','the heart on today\'s quote doesn\'t show on the Quotes page before its time'); await H('2027-01-05').click(); await H('2027-01-06').click(); ok(await k.locator('.love b').inner_text()=='2','each heart counts at the top')
        await k.click('.love'); D2=lambda:k.eval_on_selector_all('.qs time','l=>l.map(x=>x.dateTime)'); ok(await D2()==['2027-01-06','2027-01-05'],'the heart at the top shows only the favorites'); await k.reload(); ok(await D2()==['2027-01-06','2027-01-05'],'and stays that way after a reload')
        await H('2027-01-06').click(); ok(await D2()==['2027-01-05'],'taking a heart away takes it off the list'); await k.click('#toast .tundo'); ok(await D2()==['2027-01-06','2027-01-05'],'and Undo brings it back'); await H('2027-01-06').click(); await H('2027-01-05').click(); ok('No favorites yet' in await k.inner_text('#main') and await k.locator('.qs li').count()==0,'with none left it says how to add one'); await k.click('.love'); ok(len(await D2())==5,'the heart at the top shows all of them again')
        await H('2027-01-04').click(); await day(k,'2027-01-11'); await tab(k,'quotes'); ok(await on('2027-01-08')=='true' and await on('2027-01-04')=='true' and await on('2027-01-05')=='false','a heart given on the day is there when the quote arrives')
        await exp(k,'professional',D+'q2.json'); f=json.load(open(D+'q2.json'))['data']['flags']; ok('ack|heart|2027-01-04' in f and 'ack|quote|2027-01-08' in f,'hearts and dismissals also reach a Professional only device'); await k.evaluate("setFlag(state.flags,'ack|week|2027-01-04',true);commit()"); await exp(k,'professional',D+'q3.json'); ok('ack|week|2027-01-04' not in json.load(open(D+'q3.json'))['data']['flags'],'and nothing else of the kind does')
        # the demo has its own quotes
        real={x['text'] for x in plain}; own=await k.evaluate('DEMOQ.map(x=>x[0])'); ok(len(set(own))==20 and not real&set(own),'the demo has twenty of its own, none from the real list')
        await day(g,'2027-02-01'); await g.evaluate('ACT.demo()'); await tab(g,'quotes'); ok(await g.locator('.love b').inner_text()=='3','with three hearts already given'); seen=set()
        for i in range(24):
            await tab(g,'quotes'); shown=await g.eval_on_selector_all('.qs blockquote p:first-child','l=>l.map(x=>x.textContent)'); await tab(g,'day'); shown+=await g.eval_on_selector_all('.qday blockquote p:first-child','l=>l.map(x=>x.textContent)'); assert set(shown)<=set(own),'the demo gives a quote away'
            assert len(shown)==len(set(shown)),'the demo repeats one at once'
            seen|=set(shown); await g.click('[data-act=demoday][data-val="1"]')
        ok(seen==set(own),'only those show, on any day, and all twenty can be seen')
        ok(g.errs==[] and k.errs==[] and h.errs==[] and h2.errs==[],'no errors, no network'); await b.close()
        import lib; print(lib.n,'passed')
asyncio.run(main())
