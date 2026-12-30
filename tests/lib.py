import asyncio, json, re, datetime as dt
from playwright.async_api import async_playwright
import gzip, os, pathlib
ROOT=str(pathlib.Path(__file__).resolve().parent.parent)+'/'; URL='file://'+ROOT+'out/Building-Habits-2027.html'; D='/tmp/building-habits-tests/'; os.makedirs(D,exist_ok=True)
PRO='#side [data-val=professional]'; PER='#side [data-val=personal]'
n=0
def earlier(v,to): open(to,'wb').write(gzip.open(f'{ROOT}tests/old/{v}.html.gz').read()) # an earlier build, to check that its data still opens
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
async def side(g,which):
    if await g.is_visible('#side'): return await g.click(f'#side [data-val={which}]')
    await g.click('#tabs .more'); await g.click(f'#dlg [data-act=side][data-val={which}]') # on a phone it lives in More
async def goal(g,name,pay,type='weekly',target=3,days=(),bad='',pro=False):
    await tab(g,'goals'); await g.click('.bar [data-act=new]')
    if type=='must': await g.check('[name=type][value=must]',force=True)
    ok(await g.is_visible('[name=skipHol]')==(type=='must'),f'{name}: creator shows only {type} fields')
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
