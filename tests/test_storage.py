"""
Data-safety regression tests for 오운완 (synthetic data only).
Runs the real app in headless Chromium. From the repo root:
    pip install playwright && python -m playwright install chromium
    python tests/test_storage.py            # serves the repo itself on a free port
Each check prints PASS/FAIL; exit code 1 if any fail.
"""
import json, sys, threading, http.server, socketserver, functools, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
fails = []

def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Q, directory=ROOT)
    srv = socketserver.TCPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{srv.server_address[1]}/'

def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if info and not ok else ''))
    if not ok: fails.append(name)

SEED = """(n)=>{
  const e = allEq().find(x => x.kind !== 'cardio');
  for (let i = n; i >= 1; i--) { const k = addDays(today(), -i), d = day(k); d.sets = [];
    for (let j = 0; j < 3; j++) d.sets.push({ id: k + 'x' + j, eq: e.id, name: e.name, m: e.m, type: typeOfEq(e), w: 40 + i, kg: 40 + i, u: 'kg', r: 10, date: k, t: Date.parse(k) + j * 120000 }); }
  DB.settings.tutV = 2; DB.settings.newSeen = '7.9'; save(); bump(); return allSets().length;
}"""

def fresh(ctx, url, store=None, extra=None):
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(url); pg.evaluate("()=>{localStorage.clear(); indexedDB.deleteDatabase('ounwan-eye')}")
    if store is not None: pg.evaluate("s=>localStorage.setItem('ironlog_v2', s)", store)
    for k, v in (extra or {}).items(): pg.evaluate("([k,v])=>localStorage.setItem(k, v)", [k, v])
    pg.reload(); pg.wait_for_timeout(700)
    return pg, errs

def main():
    url = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(service_workers='block', timezone_id='Asia/Seoul', viewport={'width': 390, 'height': 800})

        # 1. unreadable store: original kept under its own key, recovery sheet shown, nothing overwrites it
        pg, errs = fresh(ctx, url, store='{"days":{"2026-01-01":{"sets":[{"broken"')
        keys = pg.evaluate("()=>Object.keys(localStorage)")
        bk = [k for k in keys if k.startswith('ironlog_v2_broken_')]
        check('corrupt store: original preserved', len(bk) == 1 and pg.evaluate("k=>localStorage.getItem(k)", bk[0]).startswith('{"days"'))
        check('corrupt store: recovery sheet', pg.evaluate("()=>state.sheet && state.sheet.kind") == 'broken')
        pg.evaluate("()=>{closeSheet(); DB.settings.tutV=2; save()}")
        check('corrupt store: still preserved after a save', pg.evaluate("k=>!!localStorage.getItem(k)", bk[0]))
        check('corrupt store: no script errors', not errs, errs)
        pg.close()

        # 2. save failure (quota): banner stays until a save works again
        pg, errs = fresh(ctx, url); pg.evaluate(SEED, 3)
        pg.evaluate("()=>{window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function(){ throw new DOMException('full','QuotaExceededError') }}")
        ok = pg.evaluate("()=>save()"); pg.evaluate("()=>render()")
        check('save failure: save() returns false', ok is False)
        check('save failure: banner shown', pg.locator('#savefail').count() == 1)
        pg.evaluate("()=>{Storage.prototype.setItem = window.__set}")
        pg.evaluate("()=>{save(); render()}")
        check('save failure: banner gone after a good save', pg.locator('#savefail').count() == 0)
        check('save failure: no script errors', not errs, errs)
        pg.close()

        # 3. legacy InBody photo in localStorage moves to IndexedDB; original removed only after it reads back
        legacy = json.dumps({'ib1': PIX})
        store = json.dumps({'days': {}, 'inbody': [{'id': 'ib1', 'date': '2026-12-01', 'weight': 80, 'muscle': 36, 'fatKg': 15, 'fatPct': 18.8, 'hasPhoto': True}], 'settings': {'tutV': 2, 'newSeen': '7.9'}})
        pg, errs = fresh(ctx, url, store=store, extra={'ironlog_photos_v2': legacy})
        pg.wait_for_timeout(500)
        idb = pg.evaluate("async()=>await eyeTx('readonly', st => st.get('ib:ib1'))")
        check('photo migration: copied to IndexedDB', idb == PIX)
        check('photo migration: localStorage copy removed', pg.evaluate("()=>localStorage.getItem('ironlog_photos_v2')") is None)
        pg.reload(); pg.wait_for_timeout(800)
        check('photo migration: photo loads after restart', pg.evaluate("()=>PHOTOS.ib1") == PIX)
        pg.close()

        # 4. migration that fails midway keeps the original for the next start
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.add_init_script("IDBObjectStore.prototype.put = function(){ throw new DOMException('fail','UnknownError') }")
        pg.goto(url); pg.evaluate("()=>{localStorage.clear(); indexedDB.deleteDatabase('ounwan-eye')}")
        pg.evaluate("([s,l])=>{localStorage.setItem('ironlog_v2', s); localStorage.setItem('ironlog_photos_v2', l)}", [store, legacy])
        pg.reload(); pg.wait_for_timeout(900)
        check('photo migration failure: original kept', pg.evaluate("()=>localStorage.getItem('ironlog_photos_v2')") == legacy)
        check('photo migration failure: photo still shown from memory', pg.evaluate("()=>PHOTOS.ib1") == PIX)
        pg.close()

        # 5. backup round trip: sets, InBody photo and 눈바디 photo all come back
        pg, errs = fresh(ctx, url); n = pg.evaluate(SEED, 5)
        pg.evaluate("async(px)=>{ DB.inbody=[{id:'ibx',date:today(),weight:80,muscle:36,fatKg:15,fatPct:18.8,hasPhoto:true}]; PHOTOS.ibx=px; savePhotos(); await photoSync;"
                    " DB.eye=[{id:'e1',date:today(),pose:'front'}]; await eyePut('e1',px); save(); }", PIX)
        lb0 = pg.evaluate("()=>DB.settings.lastBackup || null")
        pg.evaluate("async()=>{ await exportData() }"); pg.wait_for_timeout(300)
        data = pg.evaluate("()=>state.bkData")
        check('export: last-backup date not set just by opening export', pg.evaluate("()=>DB.settings.lastBackup || null") == lb0)
        pg.evaluate("async()=>{ DB=DEFAULTS(); DB.settings.tutV=2; DB.settings.newSeen='7.9'; PHOTOS={}; save(); savePhotos(); await photoSync; await eyeDel('e1'); closeSheet(); }")
        pg.evaluate("t=>importText(t)", data); pg.wait_for_timeout(200)
        pg.locator('.cfm [data-x=yes]').click(); pg.wait_for_timeout(900)
        check('round trip: sets restored', pg.evaluate("()=>allSets().length") == n, pg.evaluate("()=>allSets().length"))
        check('round trip: InBody photo restored', pg.evaluate("()=>PHOTOS.ibx") == PIX)
        check('round trip: 눈바디 photo restored', pg.evaluate("async()=>await eyeGet('e1')") == PIX)
        check('round trip: pre-import snapshot kept', pg.evaluate("()=>!!localStorage.getItem('ironlog_v2_before_import')"))
        check('round trip: no script errors', not errs, errs)
        pg.close()

        # 6. damaged backup files are refused and nothing changes
        pg, errs = fresh(ctx, url); n = pg.evaluate(SEED, 4)
        for label, txt in [('not json', '{oops'), ('customEq not a list', json.dumps({'db': {'days': {}, 'customEq': {}}})),
                           ('settings not an object', json.dumps({'db': {'days': {}, 'settings': 'x'}})), ('no days', json.dumps({'db': {'foo': 1}}))]:
            pg.evaluate("t=>importText(t)", txt); pg.wait_for_timeout(150)
            check(f'bad import refused ({label})', pg.locator('.cfm [data-x=yes]').count() == 0 and pg.evaluate("()=>allSets().length") == n)
        pg.close()

        # 7. very old (v1) data still converts on first start
        v1 = json.dumps({'2026-11-01': {'workouts': [{'eqId': 'x1', 'name': '레그 프레스', 'm': '하체', 'weight': 100, 'reps': 10, 't': 1}]}})
        pg, errs = fresh(ctx, url, extra={'ironlog_data_v1': v1})
        check('v1 migration: sets converted', pg.evaluate("()=>(DB.days['2026-11-01']||{sets:[]}).sets.length") == 1)
        check('v1 migration: no script errors', not errs, errs)
        pg.close()
        b.close()
    print(f'\n{len(fails)} failed' if fails else '\nall passed')
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
