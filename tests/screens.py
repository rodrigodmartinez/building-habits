# Contrast of every text, tap-target size on a phone, sideways overflow, and data from the version he uses now
import asyncio, os, shutil, sys
from lib import *
import lib as L
CON='''()=>{const L=c=>{const a=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},P=s=>{const m=s.match(/[\\d.]+/g).map(Number);return m.length>3?m:[...m,1]};const out=new Set();
for(const e of document.querySelectorAll('body *')){if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||!e.offsetWidth||e.disabled||e.closest('.sr,option,#toast'))continue;const s=getComputedStyle(e);let bg=null,x=e;while(x&&!bg){const b=P(getComputedStyle(x).backgroundColor);if(b[3]>.98)bg=b;x=x.parentElement}
bg=bg||[255,255,255];const f=P(s.color),a=L(f.slice(0,3)),b=L(bg.slice(0,3)),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),big=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.6&&+s.fontWeight>=700);if(r<(big?3:4.5))out.add(r.toFixed(2)+' '+e.className+' '+e.textContent.trim().slice(0,30))}return [...out]}'''
TAP='''()=>{const H=e=>{const s=getComputedStyle(e,'::after');return e.getBoundingClientRect().height+(s.content!=='none'&&s.position==='absolute'?-2*parseFloat(s.top):0)};return [...document.querySelectorAll('button,a,select,input:not([type=radio]):not([type=checkbox])')].filter(e=>e.offsetWidth&&!e.disabled&&H(e)<(e.matches('.link,.track button,.subadd input')?24:32)).map(e=>e.className+' '+e.textContent.trim().slice(0,20)+' '+Math.round(e.getBoundingClientRect().height)).slice(0,8)}'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); low=set(); tap=set()
        for w in (1360,390,320):
            for side in ('personal','professional'):
                g=await ctx(b,'2026-12-29'); await g.set_viewport_size({'width':w,'height':844}); await tab(g,'guide'); low|=set(await g.evaluate(CON)); await g.click('.guide [data-act=demo]'); await L.side(g,side)
                for step in range(2):
                    for v in ('day','week','month','tasks','goals','report','quotes','shop','guide','settings'):
                        await tab(g,v); low|=set(await g.evaluate(CON)); s=await g.evaluate('document.documentElement.scrollWidth')
                        if s>w: print('WIDE',w,v,s)
                        if w<760: tap|=set((v+': '+t) for t in await g.evaluate(TAP))
                    if step==0:
                        await tab(g,'day')
                        while await g.locator('.picks .slot:not(.done):not(.bad)').count(): await g.locator('.picks .slot:not(.done):not(.bad)').first.click()
                await g.click('[data-act=demoday][data-val="1"]')
                if g.errs: print('ERR',g.errs)
        print('low contrast:',sorted(low)); print('small targets:',sorted(tap)[:14])
        # upgrade from the version in use now
        os.makedirs('/tmp/up4',exist_ok=True); f='/tmp/up4/Building-Habits-2027.html'; earlier('v5',f); c=await b.new_context(viewport={'width':1360,'height':900},timezone_id='America/Sao_Paulo',reduced_motion='reduce'); u=await c.new_page(); await u.clock.install(time=dt.datetime.fromisoformat('2026-12-29T12:00:00-03:00')); await u.goto('file://'+f)
        await u.click('#tabs [data-val=goals]'); await u.click('.bar [data-act=new]'); await u.fill('[name=name]','Kept goal'); await u.fill('#dlg [name=pay_s]','50'); await u.click('form[data-form=task] .btn.main'); await u.click('[data-act=focus]'); await u.fill('[name=goal]','Kept focus'); await u.fill('[name=m0]','Step one'); await u.click('form[data-form=focus] .btn.main'); await u.click('[data-act=letter]'); await u.fill('[name=text]','Kept note'); await u.click('form[data-form=letter] .btn.main')
        shutil.copy(ROOT+'out/Building-Habits-2027.html',f); await u.reload(); await u.click('#tabs [data-val=goals]'); t=await u.inner_text('#main'); ok('Kept goal' in t and 'Kept focus' in t and 'Personal focus' in t and 'Step one' in t and await u.evaluate('state.letter.text')=='Kept note','goals, focus and note from the current version open in the new one')
        await b.close()
asyncio.run(main())
