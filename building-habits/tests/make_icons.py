import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT=str(pathlib.Path(__file__).resolve().parent.parent); SVG=open(ROOT+'/src/icons.js').read()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await b.new_page()
        await g.set_content('<body></body>')
        await g.add_script_tag(content=SVG+';document.body.insertAdjacentHTML("afterbegin",COIN_DEFS)')
        for name,size,pct in (('icon-180',180,.74),('icon-192',192,.76),('icon-512',512,.76),('icon-mask-512',512,.6)):
            await g.set_viewport_size({'width':size,'height':size})
            await g.evaluate(f'''()=>{{document.body.style.cssText='margin:0;background:#43378f;display:grid;place-items:center;height:100vh';document.querySelectorAll('.k').forEach(e=>e.remove());document.body.insertAdjacentHTML('beforeend','<svg class="k" width="{size*pct}" height="{size*pct}" viewBox="0 0 48 48"><use href="#coin-g"/></svg>')}}''')
            await g.screenshot(path=f'{ROOT}/src/web/{name}.png')
        await b.close()
asyncio.run(main())
