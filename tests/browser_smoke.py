"""Check the built app at its actual Pages subpath using deterministic data."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, re, shutil, tempfile, threading
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
SLUG='rpkiguard'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def main():
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT/'dist',Path(temporary)/SLUG)
        assets=Path(temporary)/'assets';assets.mkdir();(assets/'tool-metrics.js').write_text('')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=temporary))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                import os
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
                page=browser.new_page(viewport={'width':1280,'height':900})
                errors=[];failed=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                page.on('console',lambda message:errors.append(message.text) if message.type=='error' else None)
                page.on('response',lambda response:failed.append(response.url) if response.status>=400 and response.url.startswith('http://127.0.0.1:') else None)
                page.route('https://stat.ripe.net/data/rpki-validation/**',lambda route:route.fulfill(json={'data':{'status':'valid','resource':'AS3333','prefix':'193.0.0.0/21','validating_roas':[]},'time':'2026-01-01T00:00:00Z'}))
                response=page.goto(f'http://127.0.0.1:{server.server_port}/{SLUG}/')
                assert response.ok
                expect(page.locator('h1')).to_be_visible()
                page.route('https://stat.ripe.net/data/network-info/**',lambda route:route.fulfill(json={'data':{'prefix':'193.0.0.0/21','asns':['3333']}}))
                page.locator('[name=ip]').fill('193.0.0.1')
                page.locator('#discovery button').click()
                expect(page.locator('#observation')).to_contain_text('193.0.0.1')
                expect(page.locator('#meaning')).to_contain_text('AS3333')
                page.route('https://stat.ripe.net/data/network-info/**',lambda route:route.fulfill(json={'data':{'prefix':'193.0.0.0/21','asns':['3333','15169']}}))
                page.locator('#discovery button').click()
                expect(page.locator('#origins button')).to_have_count(2)
                expect(page.locator('#result')).to_be_hidden()
                page.locator('#origins button').first.click()
                expect(page.locator('#result')).to_be_visible()
                page.locator('#advanced summary').click()
                page.locator('#validation button').click()
                expect(page.locator('#observation')).to_contain_text('pair you entered')
                expect(page.locator('#verdict')).to_have_text('Valid origin')
                expect(page.locator('#subject')).to_contain_text('3333')
                page.locator('#keep').click()
                expect(page.locator('#prior')).to_contain_text('AS3333')
                page.locator('#to-advanced').click()
                expect(page.locator('input[name=asn]')).to_be_focused()
                page.locator('#validation button').click()
                expect(page.locator('#latest')).to_contain_text('Valid origin')
                page.locator('#compare').click()
                expect(page.locator('#comparison-title')).to_be_focused()
                page.locator('#forget').click()
                expect(page.locator('#saved')).to_be_hidden()
                for width,height in [(1280,900),(390,844),(320,700)]:
                    page.set_viewport_size({'width':width,'height':height})
                    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), f'horizontal overflow at {width}px'
                assert not errors,errors
                assert not failed,failed
                browser.close()
            print(SLUG+': subpath, interaction, JavaScript errors and mobile overflow checks passed')
        finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
