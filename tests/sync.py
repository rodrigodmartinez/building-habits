import asyncio, base64, hashlib, json, os, shutil, sys, threading, http.server, functools, urllib.parse as U
from lib import *
import lib as L
SITE='/tmp/bhsite/building-habits'; PORT=8123; BASE=f'http://localhost:{PORT}/building-habits/'
class Dropbox:
    """Stands in for Dropbox: checks PKCE, hands out short tokens, keeps versions, refuses stale writes."""
    def __init__(s): s.files={}; s.log=[]; s.codes={}; s.ok=set(); s.refresh={'R1'}; s.n=0; s.down=False; s.hook=None; s.space=True; s.scope=True; s.deny=False; s.slow=''
    def new(s,p): s.n+=1; return p+str(s.n)
    async def route(s,r):
        if s.slow and s.slow in r.request.url: await asyncio.sleep(.4)
        q=r.request; u=U.urlparse(q.url); H={'access-control-allow-origin':'*','access-control-expose-headers':'Dropbox-API-Result, Dropbox-Request-Id','access-control-allow-headers':'*'}
        async def js(o,st=200,h={}): await r.fulfill(status=st,headers={**H,'content-type':'application/json',**h},body=o if isinstance(o,(str,bytes)) else json.dumps(o))
        if s.down: return await r.abort('internetdisconnected')
        if u.path=='/oauth2/authorize':
            a={k:v[0] for k,v in U.parse_qs(u.query).items()}; s.auth=a; code=s.new('code'); s.codes[code]=a
            if 'redirect_uri' not in a: return await r.fulfill(status=200,content_type='text/html',body=f'<p id="code">{code}</p>')
            return await r.fulfill(status=302,headers={'location':a['redirect_uri']+'?'+U.urlencode({'error':'access_denied','state':a['state']} if s.deny else {'code':code,'state':a['state']})})
        s.log.append((u.path.split('/')[-1],json.loads(q.headers.get('dropbox-api-arg','{}')).get('path','')))
        if u.path=='/oauth2/token':
            b={k:v[0] for k,v in U.parse_qs(q.post_data).items()}; assert b['client_id']=='testkey' and 'client_secret' not in b
            if b['grant_type']=='authorization_code':
                a=s.codes.pop(b['code'],None); good=a and base64.urlsafe_b64encode(hashlib.sha256(b['code_verifier'].encode()).digest()).rstrip(b'=').decode()==a['code_challenge'] and b.get('redirect_uri')==a.get('redirect_uri')
                if not good: return await js({'error':'invalid_grant'},400)
                t=s.new('A'); s.ok.add(t); f=s.new('R'); s.refresh.add(f); return await js({'access_token':t,'refresh_token':f,'expires_in':14400,'token_type':'bearer'})
            if b['refresh_token'] not in s.refresh: return await js({'error':'invalid_grant'},400)
            t=s.new('A'); s.ok.add(t); return await js({'access_token':t,'expires_in':14400})
        tok=q.headers.get('authorization','')[7:]
        if tok not in s.ok: return await js({'error_summary':'expired_access_token/..'},401)
        if u.path.endswith('get_current_account'): return await js({'email':'me@example.com'})
        if u.path.endswith('revoke'): s.ok.discard(tok); return await js('null')
        if not s.scope: return await js({'error_summary':'missing_scope/..'},401)
        arg=json.loads(q.headers['dropbox-api-arg']); p=arg['path']
        if u.path.endswith('download'):
            if p not in s.files: return await js({'error_summary':'path/not_found/..'},409)
            f=s.files[p]; await js(f['b'],200,{'dropbox-api-result':json.dumps({'rev':f['rev'],'name':p[1:]})})
            if s.hook: h=s.hook; s.hook=None; h()
            return
        if u.path.endswith('upload'):
            if not s.space: return await js({'error_summary':'path/insufficient_space/..'},409)
            m=arg['mode']; cur=s.files.get(p)
            if (cur and (m=='add' or m['update']!=cur['rev'])) or (not cur and m!='add'): return await js({'error_summary':'path/conflict/file/..'},409)
            s.files[p]={'b':q.post_data_buffer,'rev':s.new('rev')}; return await js({'rev':s.files[p]['rev']})
        raise Exception('unexpected '+q.url)
    get=lambda s,p:json.loads(s.files[p]['b'])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
def serve():
    shutil.rmtree('/tmp/bhsite',ignore_errors=True); shutil.copytree(ROOT+'docs',SITE); shutil.copy(ROOT+'src/web/config.js',SITE+'/config.js') # starts without a key, whatever the real one is
    srv=http.server.ThreadingHTTPServer(('localhost',PORT),functools.partial(Quiet,directory='/tmp/bhsite')); threading.Thread(target=srv.serve_forever,daemon=True).start(); return srv
KEYED="window.BUILDING_HABITS = { dropboxAppKey: 'testkey' };"
async def device(b,dbx,when='2027-01-05',path='',sw='block',**kw):
    c=await b.new_context(viewport=kw.get('vp',{'width':1360,'height':900}),timezone_id='America/Sao_Paulo',accept_downloads=True,reduced_motion='reduce',service_workers=sw)
    for h in ('https://www.dropbox.com/**','https://api.dropboxapi.com/**','https://content.dropboxapi.com/**'): await c.route(h,dbx.route)
    g=await c.new_page(); g.errs=[]; g.on('pageerror',lambda e:g.errs.append(str(e))); g.on('console',lambda m:g.errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    await g.clock.install(time=dt.datetime.fromisoformat(when+'T12:00:00-03:00')); await g.goto(BASE+path); return g
async def until(g,js):
    for _ in range(200):
        try:
            if await g.evaluate(js): return
        except Exception: pass
        await asyncio.sleep(.05)
    raise SystemExit('waited too long for '+js+' '+str(await g.evaluate("[typeof link==='undefined'?0:JSON.stringify(link),String(syncErr&&syncErr.message),document.querySelector('#toast').innerText]")))
async def settle(g):
    await g.evaluate("(async()=>{for(let i=0;i<40&&(syncing||i<2);i++)await syncing,await Promise.resolve()})()")
async def sync(g): await g.evaluate('syncNow()'); await settle(g)
async def connect(g,scope='all'):
    await tab(g,'settings'); await g.check(f'[name=scope][value={scope}]',force=True); await g.click('[data-act=link]')
    if await g.locator('#dlg [data-act=yes]').count(): await g.click('#dlg [data-act=yes]')
    await until(g,"typeof connected==='function'&&connected()&&!syncing&&link.last>0"); await g.wait_for_timeout(100)
names=lambda g:g.evaluate("live().map(t=>t.name).sort().join()")
canon=lambda g:g.evaluate('canonData(state)')
async def main():
    srv=serve()
    async with async_playwright() as p:
        b=await p.chromium.launch(); box=Dropbox()
        x=await device(b,box); await tab(x,'settings'); t=await x.inner_text('#main'); ok(BASE in t and "isn't set up yet" in t and 'Put it on your phone' in t,'without an app key, Settings says what is missing and shows the redirect address'); await goal(x,'Alone',10); ok(box.log==[],'and nothing is sent anywhere')
        open(SITE+'/config.js','w').write(KEYED)
        # first device
        g=await device(b,box); await goal(g,'Read',40,'must',days=range(1,8),bad='10 pages'); await goal(g,'Guitar',50); await goal(g,'Backups',60,'must',days=range(1,6),bad='Main server',pro=True)
        await g.evaluate("(()=>{for(const t of state.tasks){t.start='2027-01-05';t.revs[0].from='2027-01-05';stamp(t)}state.letter=stamp({text:'private words',pct:50,from:'2027-01-01',updatedAt:0});commit()})()")
        await connect(g); ok(box.auth['client_id']=='testkey' and box.auth['code_challenge_method']=='S256' and box.auth['token_access_type']=='offline' and box.auth['redirect_uri']==BASE,'asks Dropbox with PKCE and no secret')
        ok(g.url==BASE and await g.evaluate("localStorage.getItem('coinkeep2027.connecting')")==None,'the one-time code is gone from the address'); ok('hold the same data' in await toast(g) and 'me@example.com' in await g.inner_text('#main') and 'Synced just now' in await g.inner_text('#syncst'),'connected, and it says so')
        ok(set(box.files)=={'/personal.json','/professional.json'},'two files in the app folder'); pro=json.dumps(box.get('/professional.json')); ok('Backups' in pro and not any(w in pro for w in ('Read','Guitar','private words')),'the professional file has nothing personal in it')
        box.log.clear(); await sync(g); ok([l[0] for l in box.log]==['download','download'],'nothing changed, so nothing is written')
        # second device, phone size
        h=await device(b,box,vp={'width':390,'height':844}); await connect(h); ok(await names(h)=='Backups,Guitar,Read' and await canon(h)==await canon(g),'a second device gets everything')
        await tab(h,'day'); await h.click('.row:has(.t:text-is("Read")) .slot'); ok(await h.evaluate('!!syncTimer'),'a check is queued to sync'); await h.clock.run_for(2600); await settle(h); await g.evaluate("setFlag(state.checks,ck(state.tasks.find(t=>t.name==='Guitar').id,'2027-01-05','r'),true);commit()"); await sync(g); await sync(h)
        ok(await bal(g)==90 and await bal(h)==90 and await canon(h)==await canon(g),'checks made on both devices add up')
        # both write at the same moment
        await h.evaluate("state.shop.push(stamp({id:uid(),name:'Cinema',icon:'cinema',price:50,deleted:false}));ver++;store()"); await g.evaluate("state.shop.push(stamp({id:uid(),name:'Pizza',icon:'pizza',price:60,deleted:false}));ver++;store()")
        done=[]; other=asyncio.get_event_loop()
        def race(): done.append(other.create_task(sync(h)))
        box.hook=race; await sync(g); await done[0]; await sync(g); await sync(h); ok(await g.evaluate("state.shop.map(s=>s.name).sort().join()")=='Cinema,Pizza' and await canon(h)==await canon(g),'two devices writing at once lose nothing')
        # offline
        box.down=True; await tab(h,'day'); await h.click('.row:has(.t:text-is("Guitar")) .slot'); await h.click('.row:has(.t:text-is("Guitar")) .slot'); await h.click('.row.bh .tally button') if False else None; await h.evaluate("state.shop.push(stamp({id:uid(),name:'Offline treat',icon:'gift',price:5,deleted:false}));commit()"); await sync(h); await tab(h,'settings'); ok('Offline, changes are saved here' in await h.inner_text('#syncst') and 'Offline treat' in await h.evaluate("localStorage.getItem('coinkeep2027')"),'offline: kept on the device, and it says so'); box.down=False; await h.evaluate("dispatchEvent(new Event('online'))"); await settle(h); await sync(g); ok('Offline treat' in await g.evaluate('JSON.stringify(state.shop)'),'back online: it goes up')
        # work computer that already has a personal side: saved first, then removed
        w=await device(b,box); await goal(w,'Work PC secret',30); await tab(w,'settings'); await w.check('[name=scope][value=professional]',force=True); await w.click('[data-act=link]'); ok('saved to Dropbox first' in await w.inner_text('#dlg'),'Professional only warns when there is a personal side'); await w.click('[data-act=yes]'); await until(w,"connected()&&!syncing&&link.scope==='professional'"); await settle(w)
        raw=await w.evaluate("localStorage.getItem('coinkeep2027')"); ok('Work PC secret' in json.dumps(box.get('/personal.json')) and not any(k in raw for k in ('Work PC secret','Read','Guitar','private words')) and await names(w)=='Backups','its personal goals are in Dropbox and gone from that computer')
        ok(await bal(w)==await bal(g),'the purse there is still the whole purse'); ok(await w.is_hidden('#side') and await w.evaluate('document.body.dataset.space')=='professional','the switch is gone there')
        # a clean work computer never fetches the personal file
        box.log.clear(); v=await device(b,box); await connect(v,'professional'); await sync(v); ok(('download','/personal.json') not in box.log and ('upload','/personal.json') not in box.log and await names(v)=='Backups','a clean work computer never touches the personal file')
        for a in ('day','week','month','goals','report'): await tab(v,a); t=await v.inner_text('#main'); ok('look forward' not in t and 'Note to yourself' not in t and 'Good moment' not in t,f'no private prompts on {a} there')
        await v.click('#tabs [data-val=goals]'); await v.click('.bar [data-act=new]'); ok(await v.is_hidden('#dlg [name=space][value=personal]'),'and no personal goals can be made there'); await v.click('#dlg .x')
        await tab(v,'day'); await v.click('.row:has(.t:text-is("Backups")) .slot'); await sync(v); await sync(g); ok(await g.evaluate("C().must[state.tasks.find(t=>t.name==='Backups').id].org['2027-01-05'].status")=='done' and await bal(v)==await bal(g),'work checks reach the other devices')
        # a goal that moves to Personal leaves the work computer, and comes back
        await g.evaluate("(()=>{const t=state.tasks.find(t=>t.name==='Backups');t.space='personal';stamp(t);commit()})()"); await sync(g); await sync(v); ok(await names(v)=='' and await bal(v)==await bal(g),'moved to Personal: gone from the work computer, coins stay'); await sync(v); await sync(g); ok('Backups' in await names(g) and await g.evaluate("state.tasks.find(t=>t.name==='Backups').space")=='personal','and the work computer does not bring it back')
        await g.clock.run_for(5); await g.evaluate("(()=>{const t=state.tasks.find(t=>t.name==='Backups');t.space='professional';stamp(t);commit()})()"); await sync(g); await sync(v); ok(await names(v)=='Backups' and await bal(v)==await bal(g),'moved back: it returns with its coins')
        # tasks
        await g.evaluate("(()=>{const a=newTodo('Trip',null,'personal'),b=newTodo('Server move',null,'professional');state.todos.push(a,b,newTodo('Tent',a.id,'personal'),newTodo('Bus',a.id,'personal',{createdAt:Date.now()+1}),newTodo('Order disks',b.id,'professional'));commit()})()"); await sync(g); await sync(h); await sync(v)
        T=lambda d:d.evaluate("state.todos.filter(x=>!x.deleted).map(x=>x.text+':'+x.st).sort().join()"); ID=lambda d,n:d.evaluate(f"state.todos.find(x=>!x.deleted&&x.text==='{n}').id")
        ok(await T(h)=='Bus:todo,Order disks:todo,Server move:todo,Tent:todo,Trip:todo' and await T(v)=='Order disks:todo,Server move:todo' and 'Tent' not in json.dumps(box.get('/professional.json')),'tasks reach every device, and only professional ones reach the work computer')
        await g.evaluate(f"setTodo('{await ID(g,'Tent')}','wait')"); await h.evaluate(f"setTodo('{await ID(h,'Bus')}','done')"); await sync(g); await sync(h); await sync(g); ok(await T(g)==await T(h) and 'Tent:wait' in await T(g) and 'Bus:done' in await T(g) and 'Trip:doing' in await T(g),'two subtasks changed on two devices at once: both changes stay')
        await tab(g,'tasks'); await L.side(g,'professional'); await g.click('.tk .main .tx'); await g.check('#dlg [name=space][value=personal]',force=True); await g.click('#dlg .foot .btn.main'); await sync(g); await sync(v); await sync(v); await sync(g); ok(await T(v)=='' and 'Server move' in await T(g) and 'Server move' not in json.dumps(box.get('/professional.json')) and 'Server move' in json.dumps(box.get('/personal.json')),'a task moved to Personal leaves the work computer and the professional file, with its subtasks'); await L.side(g,'personal')
        # recurring: done on one device, hidden on the others, back on all of them on its date
        await g.evaluate("(()=>{state.todos.push(newTodo('Pay rent',null,'personal',{rep:{k:'m',on:[5]},from:'2027-01-05'}),newTodo('Backup',null,'professional',{rep:{k:'w',on:[2]},from:'2027-01-05'}),newTodo('Contract',null,'professional',{due:'2027-01-08',lead:5}));commit()})()"); await sync(g); await sync(h); await sync(v)
        N=lambda d:d.evaluate("['personal','professional'].flatMap(s=>nearTodos(s)).map(i=>i.x.text).sort().join()"); ok(await N(h)=='Backup,Contract,Pay rent' and await N(v)=='Backup,Contract' and 'Pay rent' not in json.dumps(box.get('/professional.json')),'recurring tasks and deadlines reach the other devices')
        await h.evaluate(f"setTodo('{await ID(h,'Pay rent')}','done')"); await v.evaluate(f"setTodo('{await ID(v,'Backup')}','done')"); await sync(h); await sync(v); await sync(g); await sync(h); ok(await N(g)=='Contract' and await N(h)=='Contract' and await canon(g)==await canon(h),'paid on the phone and backed up at work: hidden everywhere')
        ok(await g.evaluate("[whenOf(state.todos.find(x=>x.text==='Pay rent'),'2027-02-05').near,whenOf(state.todos.find(x=>x.text==='Backup'),'2027-01-12').near].join()")=='true,true','and due again on their dates')
        # typing while another device changes something
        await sync(h); await h.click('#tabs [data-val=tasks]'); await h.fill('.tadd input','Half a sent'); await h.evaluate("document.querySelector('.tadd input').setSelectionRange(4,4)"); await g.evaluate("state.todos.push(newTodo('From the other device',null,'personal'));commit()"); await sync(g); await sync(h); ok(await h.evaluate("[document.activeElement.name,document.activeElement.value,document.activeElement.selectionStart].join('|')")=='text|Half a sent|4' and 'From the other device' in await h.inner_text('#main'),'a sync while you type keeps the words, the cursor and the keyboard'); await h.fill('.tadd input','')
        # tokens
        box.ok.clear(); await sync(g); await tab(g,'settings'); ok('Synced just now' in await g.inner_text('#syncst'),'an expired token renews by itself'); box.ok.clear(); box.refresh.discard(await g.evaluate('link.refresh')); await g.evaluate("link.exp=0"); await sync(g); ok('Connect again' in await g.inner_text('#syncst') and 'Read' in await names(g),'a revoked connection asks to connect again and loses nothing')
        await tab(g,'day'); await tab(g,'settings'); old=await g.evaluate('link.refresh'); await g.click('[data-act=link]'); await until(g,f"typeof connected==='function'&&connected()&&link.refresh!=='{old}'&&!syncing&&!syncErr&&link.last>0"); await settle(g); ok(await g.evaluate('link.scope')=='all','connecting again works')
        # files that must not be overwritten
        keep=dict(box.files['/personal.json']); box.files['/personal.json']={'b':b'{"broken','rev':'z1'}; await sync(g); ok("can't be read" in await g.inner_text('#syncst') and box.files['/personal.json']['b']==b'{"broken','an unreadable file is left alone')
        f=json.loads(keep['b']); f['version']=99; box.files['/personal.json']={'b':json.dumps(f).encode(),'rev':'z2'}; await sync(g); ok('newer version' in await g.inner_text('#syncst') and box.files['/personal.json']['rev']=='z2','a file from a newer version is left alone'); box.files['/personal.json']=keep; await sync(g); ok('Synced' in await g.inner_text('#syncst'),'and it recovers')
        box.space=False; await g.evaluate("state.shop.push(stamp({id:uid(),name:'Big',icon:'gift',price:5,deleted:false}));commit()"); await sync(g); ok('Dropbox is full' in await g.inner_text('#syncst'),'a full Dropbox is explained'); box.space=True; box.scope=False; await sync(g); ok('files.content.write' in await g.inner_text('#syncst'),'missing permissions are explained'); box.scope=True; await sync(g)
        def spoil(): box.files['/personal.json']={'b':b'{"broken','rev':'z3'}
        keep=dict(box.files['/personal.json']); await g.evaluate("state.shop.push(stamp({id:uid(),name:'Mid',icon:'gift',price:5,deleted:false}));commit()"); box.hook=spoil; await sync(g); ok(box.files['/personal.json']['rev']=='z3' and "can't be read" in await g.inner_text('#syncst'),'a file that breaks between our read and our write is left alone too'); box.files['/personal.json']=keep; await sync(g); ok('Mid' in json.dumps(box.get('/personal.json')),'and the change goes up once it is readable')
        # a new connection while an old sync is still running
        kd=await device(b,box); await connect(kd); old=await kd.evaluate('link.refresh'); await kd.evaluate("state.shop.push(stamp({id:uid(),name:'Late',icon:'gift',price:5,deleted:false}));ver++;store()")
        url=await kd.evaluate("startLink('all',true)"); q=await kd.context.new_page(); await q.goto(url); code=await q.inner_text('#code'); await q.close(); box.slow='files/download'
        await kd.evaluate("window.first=syncNow();0"); await kd.evaluate(f"finishLink('{code}').then(()=>{{window.fin=1}});0"); await until(kd,'window.fin===1&&!syncing'); box.slow=''; ok(await kd.evaluate('link.refresh')!=old and await kd.evaluate('link.last>0') and 'Late' in json.dumps(box.get('/personal.json')),'reconnecting during a sync still syncs the new connection')
        await kd.evaluate('link.exp=0'); url=await kd.evaluate("startLink('all',true)"); q=await kd.context.new_page(); await q.goto(url); code=await q.inner_text('#code'); await q.close(); box.slow='oauth2/token'; await kd.evaluate("window.fin=0;window.a0=link.refresh;syncNow();0"); await kd.evaluate("link={refresh:'OTHER',access:'OTHER-A',exp:Date.now()+1e7,scope:'all',name:'',last:0};0"); await asyncio.sleep(.9); box.slow=''; ok(await kd.evaluate('link.access')=='OTHER-A','a late token never lands on another connection')
        # demo, import, erase, disconnect
        before={k:v['rev'] for k,v in box.files.items()}; await tab(g,'guide'); await g.click('.guide [data-act=demo]'); await g.click('.slot >> nth=0'); await sync(g); await g.click('[data-act=leave]'); await sync(g); ok(before=={k:v['rev'] for k,v in box.files.items()},'the demo never reaches Dropbox')
        await exp(g,'all',D+'s1.json'); await tab(g,'settings')
        async with g.expect_file_chooser() as fc: await g.click('[data-act=import]')
        await (await fc.value).set_files(D+'s1.json'); ok(await g.locator('[data-act=replace]').count()==0,'no Replace while connected'); await g.click('#dlg .x')
        await g.click('[data-act=erase]'); ok('disconnects from Dropbox first' in await g.inner_text('#dlg'),'erasing says it disconnects first'); await g.click('[data-act=yes]'); await g.wait_for_timeout(100); ok(await names(g)=='' and not await g.evaluate('connected()') and before=={k:v['rev'] for k,v in box.files.items()},'erased here, untouched in Dropbox')
        # connect with a code, denied, and a foreign link
        await tab(g,'settings'); await g.click('[data-act=linkcode]'); url=await g.get_attribute('#dlg a','href'); ok('redirect_uri' not in url,'code flow has no redirect'); q=await g.context.new_page(); await q.goto(url); code=await q.inner_text('#code'); await g.fill('[name=code]','nope'); await g.click('form[data-form=code] .btn.main'); await g.wait_for_timeout(150); ok("didn't accept the code" in await g.inner_text('#dlg .err'),'a wrong code is refused'); await g.fill('[name=code]',code); await g.click('form[data-form=code] .btn.main'); await until(g,"connected()&&!syncing&&link.last>0"); await sync(h); A,B=json.loads(await canon(g)),json.loads(await canon(h))
        for k in A:
            if A[k]!=B[k]: print('DIFF',k,json.dumps(A[k])[:700],'|||',json.dumps(B[k])[:700])
        ok('Guitar' in await names(g) and A==B,'the code brings everything back')
        await g.click('[data-act=unlink]'); await g.click('[data-act=yes]'); await g.wait_for_timeout(100); ok(not await g.evaluate('connected()') and 'Guitar' in await names(g),'disconnecting keeps the data here')
        box.deny=True; await g.click('[data-act=link]'); await g.wait_for_url(BASE); await until(g,"typeof connected==='function'"); await g.wait_for_timeout(200); ok('not connected' in await toast(g) and not await g.evaluate('connected()'),'saying no in Dropbox is fine'); box.deny=False
        await g.goto(BASE+'?code=evil&state=evil'); await g.wait_for_timeout(200); ok('started somewhere else' in await toast(g) and not await g.evaluate('connected()') and g.url==BASE,'a link with a foreign code is refused')
        ok(all(d.errs==[] for d in (g,h,w,v,x,kd)),f'no script errors {[d.errs[:2] for d in (g,h,w,v,x,kd)]}')
        # installable and offline
        o=await device(b,box,sw='allow'); await goal(o,'Offline goal',10); await o.evaluate('navigator.serviceWorker.ready'); await o.wait_for_timeout(500); await o.reload(); await o.wait_for_timeout(300)
        cdp=await o.context.new_cdp_session(o); e=await cdp.send('Page.getInstallabilityErrors'); e=[i['errorId'] for i in e['installabilityErrors'] if i['errorId']!='in-incognito']; ok(e==[],f'Chrome says it can be installed {e}')
        srv.shutdown(); srv.server_close(); await o.context.set_offline(True); await o.reload(); ok('Offline goal' in await names(o) and await o.is_visible('#tabs'),'opens with no connection and no server'); await o.goto(BASE+'?x=1'); ok('Offline goal' in await names(o),'also from another address of the app')
        print(L.n,'passed'); await b.close()
if __name__=="__main__": asyncio.run(main())
