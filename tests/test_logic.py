"""
Recommendation / analysis regression tests for 오운완 (synthetic training logs only).
    python tests/test_logic.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from test_storage import serve, check, fails  # same server and reporting
from playwright.sync_api import sync_playwright

# build a log in the page: split = list of days, each a list of (exercise type, kg); on(i) says which past days trained
GEN = """(cfg)=>{
  const pick = t => allEq().find(x => typeOfEq(x) === t && x.kind !== 'cardio');
  DB.days = {}; let n = 0;
  for (let i = cfg.days; i >= 1; i--) {
    if (!new Function('i', 'return ' + cfg.on)(i)) continue;
    const k = addDays(today(), -i), d = day(k), part = cfg.split[n++ % cfg.split.length];
    for (const [t, kg] of part) { const e = pick(t); if (!e) continue;
      const w = kg + Math.floor((cfg.days - i) / 7) * (cfg.inc || 0);
      for (let j = 0; j < 3; j++) d.sets.push({ id: k + e.id + j, eq: e.id, name: e.name, m: e.m, type: typeOfEq(e), w, kg: w, u: 'kg', r: 10, date: k, t: Date.parse(k) + n * 1e4 + j * 150000 }); }
  }
  DB.settings.tutV = 2; DB.settings.newSeen = '7.9'; save(); bump(); return allSets().length;
}"""
CHEST, BACK, LEGS = [('체스트 프레스', 60)], [('랫 풀다운', 55)], [('레그 프레스', 120)]

def page(ctx, url):
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(url); pg.evaluate("()=>localStorage.clear()"); pg.reload(); pg.wait_for_timeout(500)
    return pg, errs

def main():
    url = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(service_workers='block', timezone_id='Asia/Seoul')

        # 1. a clear chest → back → legs rotation: after a legs day the next pick is chest
        pg, errs = page(ctx, url)
        pg.evaluate(GEN, {'days': 21, 'on': 'i % 7 != 0', 'split': [CHEST, BACK, LEGS]})
        last = pg.evaluate("()=>{ const ks = Object.keys(DB.days).sort(); return dayLabelMs(ks[ks.length-1]).main }")
        nxt = pg.evaluate("()=>{ const o = ownOrder(today()); return o && o.cand[0].sig }")
        expect = {'다리': '가슴', '가슴': '등', '등': '다리'}[last]
        check('ownOrder: follows the rotation', nxt == expect, f'last {last} → {nxt}, expected {expect}')
        check('ownOrder: no script errors', not errs, errs)
        pg.close()

        # 2. a random order has no rotation to follow (no confident pick)
        pg, errs = page(ctx, url)
        pg.evaluate(GEN, {'days': 28, 'on': 'true', 'split': [CHEST, LEGS, CHEST, BACK, BACK, LEGS, LEGS, CHEST, BACK, CHEST, LEGS, BACK]})
        check('ownOrder: random mix gives no rotation', pg.evaluate("()=>ownOrder(today())") is None)
        pg.close()

        # 3. progression: +2.5 kg a week reads as up, the same weight for 8 weeks reads as flat
        pg, errs = page(ctx, url)
        pg.evaluate(GEN, {'days': 56, 'on': 'i % 3 == 0', 'split': [CHEST], 'inc': 2.5})
        st = pg.evaluate("()=>progression().map(r => r.status)")
        check('progression: steady overload is up', st and st[0] == 'up', st)
        pg.evaluate(GEN, {'days': 56, 'on': 'i % 3 == 0', 'split': [CHEST], 'inc': 0})
        st = pg.evaluate("()=>progression().map(r => r.status)")
        check('progression: same weight is flat', st and st[0] == 'flat', st)
        pg.close()

        # 4. back-safe mode never plans a barbell squat/deadlift/row, and a swap doesn't merge targets
        pg, errs = page(ctx, url)
        ids = pg.evaluate("""()=>{ DB.settings.backSafe = true; save(); state.date = today();
          startPlan([['fw-squat','3×8'],['fw-deadlift','3×5'],['fw-bbrow','3×10']], '시험'); return dayRO(today()).plan }""")
        bad = [i for i in ids['eqs'] if i in ('fw-squat', 'fw-deadlift', 'fw-bbrow')]
        check('backSwap: no back-loading barbell lifts planned', not bad, ids['eqs'])
        check('backSwap: no merged targets', all('+' not in str(t) for t in ids['tg'].values()), ids['tg'])
        check('backSwap: no script errors', not errs, errs)
        pg.close()

        # 5. a first-week user gets no "everything once a week" warning
        pg, errs = page(ctx, url)
        pg.evaluate(GEN, {'days': 6, 'on': 'i % 2 == 0', 'split': [CHEST + BACK + LEGS]})
        titles = pg.evaluate("()=>buildReport().recs.map(r => r.t)")
        check('buildReport: no once-a-week note in week one', not any('몰아서' in t for t in titles), titles)
        pg.close()

        # 6. workout length: a 3-hour gap in the log doesn't count as training time
        pg, errs = page(ctx, url)
        m = pg.evaluate("()=>activeSpan([0, 120000, 240000, 240000 + 3*3600000, 240000 + 3*3600000 + 120000])")
        check('activeSpan: long gaps capped', m is not None and m < 20, m)
        pg.close()
        b.close()
    print(f'\n{len(fails)} failed' if fails else '\nall passed')
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
