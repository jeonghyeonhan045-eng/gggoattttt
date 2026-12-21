"""
Recommendation / analysis regression tests for 오운완 (synthetic training logs only).
    python tests/test_logic.py
"""
import sys, os, datetime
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
        # 7. next-weight hint is double progression: reps climb to the top of the range, then weight goes up and reps reset
        pg, errs = page(ctx, url)
        seq = pg.evaluate("""()=>{ const e = allEq().find(x => typeOfEq(x) === '체스트 프레스'); let w = 50, r = 10, out = [];
          for (let i = 0; i < 8; i++) { const h = progressionHint(e, { sets: [0,1,2].map(() => ({ eq: e.id, w, kg: w, u: 'kg', r })) }, 'kg'); out.push(h.w + 'x' + h.r); w = h.w; r = h.r; } return out }""")
        reps = [int(x.split('x')[1]) for x in seq]
        check('progressionHint: never drops below the range bottom', min(reps) >= 8, seq)
        check('progressionHint: weight goes up after the top', any(float(x.split('x')[0]) > 50 for x in seq), seq)
        pg.close()

        # 8. a workout that runs past midnight stays on the day it started, with real times and a rest timer
        pg = ctx.new_page(); pg.clock.install(time=datetime.datetime(2026, 12, 10, 23, 50, tzinfo=datetime.timezone(datetime.timedelta(hours=9))))
        pg.goto(url); pg.evaluate("()=>localStorage.clear()"); pg.reload(); pg.wait_for_timeout(400)
        pg.evaluate("()=>{ DB.settings.tutV=2; DB.settings.newSeen='7.9'; DB.settings.autoRest=true; const e=allEq().find(x=>typeOfEq(x)==='체스트 프레스'); state.date=today(); addStrengthSet(e,50,'kg',10,null) }")
        pg.clock.run_for(16 * 60 * 1000)  # 00:06
        r = pg.evaluate("()=>{ const e=allEq().find(x=>typeOfEq(x)==='체스트 프레스'); state.lastSetAt=0; const s=addStrengthSet(e,50,'kg',10,null); return { d: s.date || state.date, live: liveDay(), t: Math.abs(s.t - Date.now()) < 2000, rest: !!DB.timer.endAt } }")
        check('midnight: still the day it started', r['live'] == '2026-12-10' and r['d'] == '2026-12-10', r)
        check('midnight: real time and rest timer', r['t'] and r['rest'], r)
        pg.close()

        # 9. finishing an exercise in the set table opens the plan's next exercise, not the picker
        pg, errs = page(ctx, url)
        nx = pg.evaluate("""async()=>{ DB.settings.tutV=2; const a=allEq().find(x=>typeOfEq(x)==='체스트 프레스'), b=allEq().find(x=>typeOfEq(x)==='랫 풀다운');
          state.date=today(); day(today()).plan={from:today(),eqs:[a.id,b.id],tg:{[a.id]:'1×10',[b.id]:'1×10'},label:'t'}; save();
          openSetSheet(a.id); state.sheet.rows=[{w:50,r:10,touched:true}]; ACT['row-check']({dataset:{i:'0'}}); await new Promise(r=>setTimeout(r,700)); return [state.sheet && state.sheet.kind, state.sheet && state.sheet.eq === b.id] }""")
        check('plan flow: next exercise opens', nx == ['set', True], nx)
        pg.close()
        # 10. warm-ups don't count as hard sets; the first barbell session starts at the empty bar; a harder-variation hint swaps in one tap
        pg, errs = page(ctx, url)
        v = pg.evaluate("()=>{ const e=eqById('fw-bench'), k=today(); return muscleVolume([20,40,60,60,60].map(w=>({eq:e.id,name:e.name,m:e.m,type:typeOfEq(e),w,kg:w,u:'kg',r:10,date:k}))).direct['가슴'] }")
        check('volume: ramp-up sets before the top weight left out', v == 3, v)
        bar = pg.evaluate("()=>{ DB.settings.tutV=2; state.date=today(); day(today()).plan={from:today(),eqs:['fw-bench'],tg:{'fw-bench':'3×8'},label:'t'}; save(); openFocus(); return [state.fx.w, state.fx.r] }")
        check('first barbell set: empty bar, plan reps', bar == [20, 8], bar)
        sw = pg.evaluate("""()=>{ closeSheet(); const e=eqById('fw-pushup'), k=addDays(today(),-2); day(k).sets=[0,1,2].map(j=>({id:'p'+j,eq:e.id,name:e.name,m:e.m,type:typeOfEq(e),w:0,kg:0,u:'kg',r:20,date:k,t:Date.parse(k)+j*1e5}));
          day(today()).plan={from:today(),eqs:[e.id],tg:{},label:'t'}; save(); bump(); openFocus(); const b=document.querySelector('[data-act=fx-next-var]'); if(!b) return null; ACT['fx-next-var'](b); return [fxList()[state.fx.i], state.fx.r] }""")
        check('variation swap: one tap to the harder move', sw is not None and sw[0] == 'bw-declinepush' and sw[1] > 0, sw)
        gp = pg.evaluate("""()=>{ state.date=today(); const e=eqById('fw-bench'), mk=(d,L)=>({date:d,sets:L.map(([w,r])=>({eq:e.id,w,kg:w,u:'kg',r}))});
          const a=progressionHint(e,mk(addDays(today(),-3),[[60,12],[60,12],[60,12]]),'kg'), b=progressionHint(e,mk(addDays(today(),-20),[[60,12],[60,12],[60,12]]),'kg'),
            c=progressionHint(e,mk(addDays(today(),-3),[[100,5],[80,8],[80,8]]),'kg'); return [a&&a.kind, b&&[b.kind,b.w], c&&[c.kind,c.w,c.r]] }""")
        check('progression: back after 2+ weeks holds the weight', gp[0] == 'up' and gp[1] == ['hold', 60], gp)
        check('progression: top set + back-offs still gets a target', gp[2] is not None and gp[2][1] >= 100 and gp[2][2] >= 5, gp)
        check('new checks: no script errors', not errs, errs)
        pg.close()
        b.close()
    print(f'\n{len(fails)} failed' if fails else '\nall passed')
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
