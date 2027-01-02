/* 오운완 — event handlers (ACT / ON). Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   14. actions (event delegation)
   ===================================================================== */
/* equipment object for an id, even if it was removed from the catalogue or deleted (old records still open) */
function eqOrRecord(eqId) {
  return eqById(eqId) || (() => { const s = allSets().find(x => x.eq === eqId); return s ? { id: eqId, name: s.name, brand: s.brand, m: s.m, type: s.type, kind: isCardioSet(s) ? 'cardio' : 'machine', gone: true } : null; })();
}
/* the day a workout belongs to: before 5 am, if yesterday's last set is under 3 hours old, it's still yesterday's session */
function liveDay() {
  const t = today(), h = new Date().getHours(); if (h >= 5) return t;
  const y = addDays(t, -1), last = Math.max(0, ...(dayRO(y).sets || []).map(x => x.t || 0));
  return last && Date.now() - last < 3 * 3600e3 ? y : t;
}
const isLive = k => k === today() || k === liveDay();
function addStrengthSet(e, w, u, r, rir) {
  const wv = w > 0 ? w : 0;
  // a set added to a past day (fixing a log later) is timed right after that day's last set, not today
  const past = !isLive(state.date), lastT = past ? Math.max(0, ...(dayRO(state.date).sets || []).map(x => x.t || 0)) : 0;
  const set = { id: uid(), eq: e.id, name: e.name, brand: e.brand, m: e.m, type: typeOfEq(e), w: wv, u, kg: r1(toKg(wv, u) * 100) / 100, r, t: past ? (lastT ? lastT + 150000 : Date.parse(state.date + 'T12:00:00')) : state.tapTs || Date.now() };
  if (past) set.tEst = 1; // a made-up time: the session length from these is only a guess
  const gp = gripOf(e); if (gp) set.grip = gp;
  if (rir != null) set.rir = rir;
  const before = (() => { let b = null; for (const x of allSets()) if (x.eq === e.id && x.date < state.date && !isCardioSet(x) && better(x, b)) b = x; return b; })();
  const todayBest = (() => { let b = null; for (const x of dayRO(state.date).sets) if (x.eq === e.id && better(x, b)) b = x; return b; })();
  day(state.date).sets.push(set); DB.eqUnit[e.id] = u; save();
  const isPR = before && better(set, before) && better(set, todayBest);
  const n = day(state.date).sets.filter(s => s.eq === e.id).length;
  // sets entered seconds apart = logging after the workout, so no rest timer
  // (workout mode and the watch are always live; supersets and drop sets come seconds apart, so the window is short and a running timer is left alone)
  const batch = !state.liveTap && Date.now() - (state.lastSetAt || 0) < 8000; state.lastSetAt = Date.now();
  const rest = DB.settings.autoRest && isLive(state.date) && !batch && !state.noRest;
  const rs = restFor(e.id), left = state.tapTs ? Math.round(rs - (Date.now() - state.tapTs) / 1000) : rs;
  if (rest && left > 5) timerStart(left);
  toast(isPR ? `새 최고 기록 · ${fmtSetFull(set)}` : `${n}세트 기록${rest ? ` · 휴식 ${fmtSec(rs)}` : DB.settings.autoRest && batch && isLive(state.date) ? ' · 연달아 기록해서 휴식 타이머는 건너뜀' : ''}`);
  // a PR worth a moment: a banner in the set table (doesn't block the next set) and one buzz on the watch
  if (isPR && meaningfulPR(e.id, state.date)) { state.prBanner = { eq: e.id, k: state.date, id: set.id, at: Date.now(), text: `${e.name} ${fmtSetFull(set)}`, was: before ? fmtSetFull(before) : '' }; haptic(260); if (typeof wearPush === 'function') try { wearPush(); } catch (x) {} }
  else if (isPR) haptic(120);
  return set;
}
function findSet(id) { return (dayRO(state.date).sets || []).find(s => s.id === id); }

// typo guard: 1000kg / 2200lb is past any machine stack or world record
const wTooBig = (w, u) => { const big = w > (u === 'lb' ? 2200 : 1000); if (big) toast('무게가 너무 커요 — 다시 확인해 주세요'); return big; };
/* 0 kg is fine for bodyweight moves and for exercises they've logged at 0 before; otherwise it's usually a missed field */
function zeroOk(e, w) {
  if (+w > 0 || e.bw || isTimed(e) || (state.zeroOk || {})[e.id]) return true;
  return allSets().some(x => x.eq === e.id && !(setKg(x) > 0) && +x.r > 0);
}
const ACT = {
  'tab': el => { state.tab = el.dataset.tab; closeSheet(); render(); window.scrollTo(0, 0); },
  'date-prev': () => { state.date = addDays(state.date, -1); state.openEq = null; state.planOpen = false; render(); },
  'date-next': () => { state.date = addDays(state.date, 1); state.openEq = null; state.planOpen = false; render(); },
  'date-today': () => { state.date = today(); state.openEq = null; state.planOpen = false; render(); },
  'settings': el => openSettings(el.dataset.focus),
  'sheet-close': el => { if (el.id === 'scrim' && state.sheet && state.sheet.kind === 'tutorial') return; closeSheet(); },
  'hint-off': () => { lsSet('ironlog_hint_off', '1'); render(); },
  'pwa-install': async () => { if (!deferredInstall) return; deferredInstall.prompt(); try { await deferredInstall.userChoice; } catch (e) {} deferredInstall = null; render(); },

  'timer-start': el => { timerStart(+el.dataset.s); toast(`휴식 ${fmtSec(+el.dataset.s)} 시작`); if (state.sheet && state.sheet.kind === 'set') refreshSetSheet(); else if (state.sheet && state.sheet.kind === 'focus') fxRender(); },
  'rest-default': el => { DB.settings.rest = +el.dataset.s; timerStart(+el.dataset.s); render(); },
  'timer-toggle': () => { if (DB.timer.endAt || DB.timer.paused != null) timerToggle(); else timerStart(DB.timer.dur || DB.settings.rest); },
  'timer-stop': () => { $('#timerbar').classList.remove('done'); timerStop(); },
  'timer-add': el => timerAdd(+el.dataset.d),

  'check': el => { const d = day(state.date); const f = el.dataset.f, v = +el.dataset.v; d.check[f] = d.check[f] === v ? null : v; save(); state.checkOpen = true; render(); },
  'done-toggle': el => {
    const m = el.dataset.m, mus = musclesOfDay(state.date);
    if (mus.auto.has(m)) { toast('세트 기록으로 자동 체크된 부위예요'); return; }
    const d = day(state.date), i = d.done.indexOf(m);
    if (i > -1) d.done.splice(i, 1); else d.done.push(m);
    save(); state.musOpen = true; render();
  },

  'eq-view': el => { state.eqView = el.dataset.v; state.eqQ = ''; if (state.sheet && state.sheet.kind === 'picker') { setSheetBody(pickerHtml()); renderEqList(); } },
  'picker-open': () => openPicker(),
  'eq-m': el => { state.eqM = el.dataset.m; state.pkType = null; $$('#eq-mchips .chip').forEach(c => c.classList.toggle('on', c.dataset.m === state.eqM)); renderEqList(); },
  'fav': (el, ev) => {
    ev.stopPropagation();
    const id = el.dataset.eq, i = DB.fav.indexOf(id);
    if (i > -1) DB.fav.splice(i, 1); else DB.fav.push(id);
    save(); toast(i > -1 ? '즐겨찾기 해제' : '즐겨찾기에 추가');
    if (state.sheet && state.sheet.kind === 'set') refreshSetSheet();
    renderEqList();
  },
  'open-set': el => {
    if (state.sheet && state.sheet.kind === 'focus' && state.fx) state.fxCarry = { eq: el.dataset.eq, w: state.fx.w, r: state.fx.r };
    if (state.swapFrom && state.sheet && state.sheet.kind === 'picker') {
      const from = state.swapFrom, to = el.dataset.eq; state.swapFrom = null; planSwap(state.date, from, to);
      const fe = eqById(from) || {}, te = eqById(to) || eqOrRecord(to) || {};
      if (state.fx) { const i = fxList().indexOf(to); if (i >= 0) state.fx.i = i; }
      closeSheet(); render(); toast(`오늘만 ${fe.name || ''} → ${te.name || ''}`);
      if (state.fx && state.fxBack) { state.fxBack = false; openFocus(); }
      return;
    }
    if (state.gsBase && state.sheet && state.sheet.kind === 'picker') {
      const base = state.gsBase, add = el.dataset.eq, d = day(state.date); state.gsBase = null;
      if (add !== base) { d.gs = d.gs || []; let g = d.gs.find(x => x.includes(base)); if (!g) { g = [base]; d.gs.push(g); } d.gs = d.gs.map(x => x === g ? x : x.filter(y => y !== add)).filter(x => x.length >= (x === g ? 1 : 2)); if (!g.includes(add)) g.push(add); save(); }
      openSetSheet(base); const g2 = gsOf(state.date, base) || [];
      toast(`${g2.map(x => (eqById(x) || eqOrRecord(x) || {}).name || '').join(' → ')} 번갈아 하기`); render(); return;
    }
    openSetSheet(el.dataset.eq);
  },
  'gs-add': () => { const S = state.sheet; if (!S || !S.eq) return; markSeen('h_gs'); state.gsBase = S.eq; openPicker(); $('#sheet-title').textContent = '같이 할 운동 고르기'; $('#sheet-k').textContent = `${(S.e || {}).name || ''}와 번갈아`; },
  'gs-go': el => openSetSheet(el.dataset.eq),
  'gs-off': () => { const S = state.sheet, d = day(state.date); if (!S || !d.gs) return; d.gs = d.gs.filter(g => !g.includes(S.eq)); if (!d.gs.length) delete d.gs; save(); refreshSetSheet(); render(); toast('따로 하기로 바꿨어요'); },
  'eq-more': el => { const k = el.dataset.k; state.eqOpen[k] = /^g/.test(k) ? !state.eqOpen[k] : true; renderEqList(); }, // a movement family opens and closes; the others only open
  'pk-type': el => { state.pkType = el.dataset.t || null; renderEqList(); const b = $('#sheet-body'); if (b) b.scrollTop = 0; },
  'set-unit': el => {
    const S = state.sheet, nu = el.dataset.u; if (S.u === nu) return;
    for (const r of S.rows) { const w = parseFloat(r.w); if (w > 0) { const conv = fromKg(toKg(w, S.u), nu); r.w = nu === 'lb' ? Math.round(conv / 5) * 5 || r1(conv) : Math.round(conv * 2) / 2; } }
    S.u = nu; DB.eqUnit[S.eq] = nu; save(); refreshSetSheet();
  },
  'apply-sugg': el => { for (const r of state.sheet.rows) { r.w = el.dataset.w === '' ? '' : +el.dataset.w; r.r = +el.dataset.r; } refreshSetSheet(); toast('추천 무게·횟수를 표에 넣었어요'); },
  'set-count': el => {
    const S = state.sheet, done = dayRO(state.date).sets.filter(x => x.eq === S.eq).length, want = Math.max(0, +el.dataset.n - done);
    state.gsN = Object.assign({}, state.gsN, { [S.eq]: +el.dataset.n });
    while (S.rows.length > want) S.rows.pop();
    while (S.rows.length < want) S.rows.push(Object.assign({}, S.rows[S.rows.length - 1] || rowFrom(lastSetOfEq(S.eq), S.u)));
    refreshSetSheet();
  },
  'row-add': () => { const S = state.sheet; S.rows.push(Object.assign({}, S.rows[S.rows.length - 1] || rowFrom(lastSetOfEq(S.eq), S.u))); refreshSetSheet(); },
  // warm-ups: kept apart from the working sets (day.wu), so they never count as sets, volume, records or progress
  'wu-add': () => { const S = state.sheet; if (!S) return; const e = S.e || eqOrRecord(S.eq), first = S.rows[0] || {}, fw = parseFloat(first.w);
    const step = eqStepOf(e, S.u) || (S.u === 'lb' ? 5 : 2.5), n = (S.wrows || []).length + (dayRO(state.date).wu || []).filter(x => x.eq === S.eq).length;
    const w = fw > 0 ? Math.max(0, Math.round(fw * (n ? 0.75 : 0.5) / step) * step) : '';
    S.wrows = (S.wrows || []).concat([{ w, r: n ? 6 : 10 }]); refreshSetSheet(); },
  'wu-check': el => { const S = state.sheet, i = +el.dataset.i, r0 = (S.wrows || [])[i]; if (!r0) return;
    const e = S.e || eqOrRecord(S.eq), w = parseFloat(r0.w), r = parseInt(r0.r, 10);
    if (!(r > 0)) { toast('횟수를 넣어주세요'); return; } if (wTooBig(w, S.u)) return;
    const wv = w > 0 ? w : 0, d = day(state.date); d.wu = d.wu || [];
    d.wu.push({ id: uid(), eq: e.id, name: e.name, w: wv, u: S.u, kg: r1(toKg(wv, S.u) * 100) / 100, r, t: Date.now() });
    S.wrows.splice(i, 1); save(); refreshSetSheet(); render(); toast(`웜업 ${trimNum(wv)}${S.u} × ${r} · 세트 수엔 안 들어가요`); },
  'wu-undo': el => { const d = day(state.date); d.wu = (d.wu || []).filter(x => x.id !== el.dataset.id); if (!d.wu.length) delete d.wu; save(); refreshSetSheet(); render(); },
  'row-del': () => { state.sheet.rows.pop(); refreshSetSheet(); },
  'row-check': el => {
    const S = state.sheet, i = +el.dataset.i, row = S.rows[i], e = S.e || eqOrRecord(S.eq);
    if (state.date > today() && !el.dataset.fut) { askConfirm(`${dateLabel(state.date)}는 아직 안 온 날이에요 — 오늘로 기록할까요?`, '오늘로 기록', () => { state.date = today(); render(); ACT['row-check']({ dataset: { i: String(i), fut: '1', zok: el.dataset.zok || '' } }); }); return; }
    const w = parseFloat(row.w), rl = parseInt(row.r, 10), rr = sideOn(e.id) ? (parseInt(row.r2, 10) || rl) : null, r = rr != null ? Math.min(rl, rr) : rl; // two sides: the weaker one counts for targets
    if (wTooBig(w, S.u)) return;
    if (r > 300) { toast('횟수가 너무 커요 — 다시 확인해 주세요'); return; }
    if (!(r > 0)) { toast('횟수를 넣어주세요'); const inp = $(`#sheet-body input[data-on="row-r"][data-i="${i}"]`); if (inp) inp.focus(); return; }
    if (!(el.dataset.zok) && !zeroOk(e, w)) { askConfirm('무게를 안 넣었어요 — 맨몸(0kg)으로 기록할까요?', '맨몸으로 기록', () => { state.zeroOk[e.id] = 1; ACT['row-check']({ dataset: { i: String(i), zok: '1' } }); }); return; }
    S.rows.splice(i, 1);
    // a weight you changed carries to the next rows you haven't touched
    for (const nx of S.rows) { if (row.touched && !nx.touched) nx.w = w > 0 ? w : 0; if (!nx.rTouched && !(parseInt(nx.r, 10) > 0)) { nx.r = rl; if (rr != null) nx.r2 = rr; } }
    // done together with others: next one in the round with sets left, no rest until the round wraps around
    const g = gsOf(state.date, e.id); let gsNext = null, gsWrap = false;
    if (g) { const i = g.indexOf(e.id), left = id => gsLeft(state.date, id) - (id === e.id ? 1 : 0);
      for (let j = 1; j <= g.length; j++) { const id = g[(i + j) % g.length]; if (left(id) > 0) { gsNext = id; gsWrap = (i + j) >= g.length; break; } } }
    if (gsNext && !gsWrap) state.noRest = true;
    const nset = addStrengthSet(e, w, S.u, r, null); if (rr != null && nset) { nset.rL = rl; nset.rR = rr; save(); } state.openEq = e.id; state.noRest = false;
    if (gsNext) { refreshSetSheet(); render(); const nn = (eqById(gsNext) || eqOrRecord(gsNext) || {}).name || '';
      setTimeout(() => { if (state.sheet && state.sheet.kind === 'set' && state.sheet.eq === e.id) { openSetSheet(gsNext); toast(gsWrap ? `한 바퀴 끝 · 쉬고 다시 ${nn}` : `쉬지 말고 바로 ${nn}`); } }, 400);
      return; }
    if (!S.rows.length) {
      const n = dayRO(state.date).sets.filter(x => x.eq === e.id).length;
      render();
      // with a plan, the next unfinished exercise opens; the full picker only without one
      const pl = dayRO(state.date).plan, nx = pl && pl.eqs.find(x => x !== e.id && dayRO(state.date).sets.filter(s => s.eq === x).length < fxTarget(x).n);
      setTimeout(() => { if (state.sheet && state.sheet.kind === 'set' && state.sheet.eq === e.id && !state.sheet.rows.length) {
        if (nx) { openSetSheet(nx); toast(`✓ ${e.name} ${n}세트 · 다음: ${(eqById(nx) || eqOrRecord(nx) || {}).name || ''}`); } else { openPicker(); toast(`✓ ${e.name} ${n}세트 완료 · 다음 운동을 골라요`); } } }, 450);
      refreshSetSheet(); return;
    }
    refreshSetSheet(); render();
  },
  'row-undo': el => {
    const S = state.sheet, d = day(state.date), k = d.sets.findIndex(x => x.id === el.dataset.id); if (k < 0) return;
    const x = d.sets.splice(k, 1)[0]; save();
    S.rows.unshift({ w: +x.w, r: +x.r, touched: true });
    toast('완료 취소'); refreshSetSheet(); render();
  },
  // "세트 끝": same weight & reps as the last set; reps get confirmed with one tap during the rest
  'set-grip': el => { const S = state.sheet; if (!S || !S.e) return; DB.gripPref = Object.assign({}, DB.gripPref, { [gripKey(S.e)]: el.dataset.g }); save(); refreshSetSheet(); },
  'set-quick': el => {
    const e = eqOrRecord(el.dataset.eq); if (!e) return;
    const last = (dayRO(state.date).sets || []).filter(s => s.eq === e.id).pop() || lastSetOfEq(e.id); if (!last) { openSetSheet(e.id); return; } // the day's own last set — what the button shows
    const u = unitFor(e.id), w = last.u === u ? +last.w : r1(fromKg(setKg(last), u));
    const set = addStrengthSet(e, w, u, +last.r, null);
    state.fix = { id: set.id, at: Date.now() }; state.openEq = e.id; render();
  },
  'fix-r': el => { const x = findSet(el.dataset.id); if (!x) return; x.r = +el.dataset.r; save(); render(); },
  'fix-w': el => { const x = findSet(el.dataset.id); if (!x) return; const step = eqStepOf(eqOrRecord(x.eq) || x, x.u || 'kg'); x.w = Math.max(0, r1(+x.w + +el.dataset.d * step)); x.kg = r1(toKg(x.w, x.u) * 100) / 100; save(); render(); },
  'fix-ok': () => { state.fix = null; render(); },
  'eq-expand': el => { state.openEq = el.classList.contains('compact') ? el.dataset.eq : '-'; render(); },
  'plan-open': () => { state.planOpen = true; render(); },
  'invite': el => { const t = INVITE[el.dataset.k]; if (t) shareText(t, '오운완'); },
  'own-plan': el => {
    const T = el.dataset.t, src = pastSessions(addDays(T, 1), 60).find(x => x.k === el.dataset.k) || (() => { const ss = (dayRO(el.dataset.k).sets || []).filter(s => !isCardioSet(s)); const eqs = []; for (const s of ss) if (!eqs.includes(s.eq)) eqs.push(s.eq); return { k: el.dataset.k, eqs }; })();
    if (!src || !src.eqs.length) return;
    if (deloadOn(T)) { deloadPlan(T, src.k, 'light'); toast('디로딩 주간이라 가볍게 넣었어요'); return; }
    const add = (el.dataset.add || '').split(',').filter(id => id && !src.eqs.includes(id)), tg = {}; for (const id of add) tg[id] = '3×12–15';
    // parts trained in the last two days come out of the copied day (its main part stays)
    const yParts = new Set([addDays(T, -1), addDays(T, -2)].flatMap(k => (dayRO(k).sets || []).filter(s => !isCardioSet(s)).map(s => (eqOrRecord(s.eq) || s).m)));
    const mOf = id => (eqById(id) || eqOrRecord(id) || {}).m, main = (dayLabelMs(src.k) || {}).main;
    const drop = src.eqs.filter(id => yParts.has(mOf(id)) && mOf(id) !== main), keep = src.eqs.filter(id => !drop.includes(id));
    day(T).plan = { from: src.k, eqs: [...keep, ...add], tg, label: `${shortDate(src.k)} 운동${add.length ? ` + ${add.length}종목` : drop.length ? '' : ' 그대로'}` }; save(); render();
    const dn = drop.length ? ` · ${[...new Set(drop.map(mOf))].join('·')}는 어제 해서 뺐어요` : '';
    if (T === state.date) toast(`${dateLabel(src.k)} 운동 ${keep.length}종목을 불러왔어요${dn}`); else { openGoalSheet(T); if (dn) toast(dn.slice(3)); }
  },
  'fx-next-var': el => {
    const k = state.date, from = el.dataset.from, to = el.dataset.to, p = day(k).plan;
    if (p && p.eqs.includes(from)) planSwap(k, from, to); else { day(k).plan = { from: k, eqs: fxList().map(x => x === from ? to : x), tg: {}, label: '오늘 계획' }; save(); }
    const L = fxList(), i = L.indexOf(to); if (i >= 0) state.fx.i = i; fxPrefill(); state.fx.w = 0; state.fx.r = +el.dataset.r || 5; fxRender(); render();
    toast(`${(eqById(to) || {}).name || ''}로 바꿨어요 · 오늘만`);
  },
  'fx-swap': el => { state.fxBack = true; ACT['plan-swap'](el); },
  'plan-ex': el => { const e = eqById(el.dataset.eq) || eqOrRecord(el.dataset.eq) || {}; openSheet('오늘 계획', e.name || '', planExHtml(state.date, el.dataset.eq), { kind: 'planex' }); },
  'plan-swap': el => { state.swapFrom = el.dataset.eq; openPicker(); $('#sheet-title').textContent = '바꿀 운동 고르기'; $('#sheet-k').textContent = `${(eqById(el.dataset.eq) || {}).name || ''} 대신 · 오늘만`; },
  'plan-rm': el => { const p = day(state.date).plan; if (!p) return; const id = el.dataset.eq; p.eqs = p.eqs.filter(x => x !== id); if (p.ss) p.ss = p.ss.filter(g => !g.includes(id)); save(); closeSheet(); render(); fxRender(); toast('오늘 계획에서 뺐어요'); },
  'ss-on': el => { const p = day(state.date).plan, id = el.dataset.eq, nx = p.eqs[p.eqs.indexOf(id) + 1]; if (!nx) return; p.ss = (p.ss || []).concat([[id, nx]]); save(); closeSheet(); render(); toast('슈퍼세트로 묶었어요 · 운동 모드에서 번갈아 나와요'); },
  'ss-off': el => { const p = day(state.date).plan; p.ss = (p.ss || []).filter(g => !g.includes(el.dataset.eq)); if (!p.ss.length) delete p.ss; save(); closeSheet(); render(); toast('슈퍼세트를 풀었어요'); },
  'eq-hist': el => openEqHist(el.dataset.eq),
  'hc-connect': async () => { await hcConnect(); if (state.sheet && state.sheet.kind === 'settings') openSettings(); },
  'hc-settings': async () => { try { await P.Health.openHealthConnectSettings(); } catch (e) { toast('설정을 열 수 없어요'); } },
  'hc-off': () => { DB.settings.hc = { on: false, ok: [], seen: (DB.settings.hc || {}).seen || [] }; /* imported ids stay: reconnecting won't bring back deleted records */ save(); HC.cache = {}; HC.recent = {}; if (state.sheet && state.sheet.kind === 'settings') openSettings(); render(); toast('연결을 끊었어요. 권한은 Health Connect 설정에서 지울 수 있어요'); },
  'new-ok': () => closeSheet(),
  'new-tour': () => { closeSheet(); setTimeout(() => openTutorial(0), 250); },
  'bk-csv': () => { toast(saveBlob(setsCsv(), 'text/csv;charset=utf-8', `오운완-세트-${today()}.csv`) ? '엑셀 파일을 저장했어요' : '저장하지 못했어요'); },
  'plan-ics': el => { const t = planIcs(el.dataset.t); if (!t) return; toast(saveBlob(t, 'text/calendar;charset=utf-8', `운동-${el.dataset.t}.ics`) ? '파일을 열면 캘린더에 들어가요' : '저장하지 못했어요'); },
  'timer-presets': () => { state.timerPresets = !state.timerPresets; render(); },
  'hc-export': () => hcExport(),
  'hc-runs': () => hcSyncRuns(true),
  'hc-diag': () => hcDiag(),
  'app-update': async () => {
    if (!state.upd || state.updBusy) return;
    if (P.WearBridge.selfUpdate == null) return;
    state.updBusy = '받는 중…'; render();
    try { await checkUpdate(false); } catch (e) {} // a newer build may have come out since the banner appeared: always take the newest
    if (!state.upd) { state.updBusy = null; render(); return; }
    try {
      const r = await P.WearBridge.selfUpdate({ url: state.upd.url });
      if (r && r.state === 'needPermission') toast('"이 출처 허용"을 켜고 돌아와서 업데이트를 다시 눌러 주세요');
      else toast('설치 화면에서 업데이트를 누르세요. 기록은 그대로예요');
    } catch (e) { toast('받지 못했어요 — 잠시 후 다시 눌러 주세요'); }
    state.updBusy = null; render();
  },
  'upd-check': () => checkUpdate(true),
  'wear-test': async () => {
    if (!P.WearBridge || !P.WearBridge.workoutNotif) { toast('이 버전에선 안 돼요 — 새 APK를 받아 주세요'); return; }
    let g = { granted: true }; try { g = await P.WearBridge.notifPermission(); } catch (e) {}
    if (g && g.granted === false) { toast('알림 허용 창에서 허용을 누른 뒤 다시 눌러 주세요'); return; }
    // the watch only gets notifications while the phone screen is off: give 6 s to lock it
    toast('6초 뒤에 보내요 — 지금 폰 화면을 끄고 워치를 보세요');
    await new Promise(r => setTimeout(r, 6000));
    await P.WearBridge.workoutNotif({ json: '{"active":false}' }).catch(() => {});
    let res = {}; try { res = await P.WearBridge.workoutNotif({ json: JSON.stringify({ active: true, id: 'test', name: '알림 시험', set: 0, target: 3, w: 60, r: 10, u: 'kg', step: 2.5 }) }) || {}; } catch (e) { res = { status: 'err: ' + (e && e.message) }; }
    const st = res.status || '';
    if (st === 'ok') toast('보냈어요 — 폰 알림창에 "알림 시험"이 있는지 보세요. 화면을 끄면 워치에도 떠요');
    else if (st === 'noperm' || st === 'disabled' || res.enabled === false) { toast('오운완 알림이 꺼져 있어요 — 알림 설정을 열어요'); P.WearBridge.openNotifSettings && P.WearBridge.openNotifSettings().catch(() => {}); }
    else askConfirm(`알림을 보내지 못했어요. 이 문구를 캡처해서 보내 주세요:\n${st || '응답 없음'}`, '확인', () => {});
    setTimeout(() => { wearLast = ''; wearPush(); }, 20000); // put the real state back (or clear it) after 20 s
  },
  'wear-notif': el => { DB.settings.wearNotif = DB.settings.wearNotif === false; save(); wearLast = ''; if (DB.settings.wearNotif) { DB.settings.notifAsked = 1; P.WearBridge && P.WearBridge.notifPermission && P.WearBridge.notifPermission().catch(() => {}); } else P.WearBridge && P.WearBridge.workoutNotif && P.WearBridge.workoutNotif({ json: '{"active":false}' }).catch(() => {}); wearPush(); const on = DB.settings.wearNotif !== false; el.classList.toggle('primary', on); el.textContent = on ? '켜짐' : '꺼짐'; toast(on ? '운동 모드에서 워치 알림을 띄워요' : '워치 알림을 껐어요'); },
  'eye-add': el => openEyeAdd(el.dataset.pose),
  'eye-pose': el => { state.eyePose = el.dataset.v; const d = ($('#eye-date') || {}).value || today(); setSheetBody(eyeAddHtml(state.eyePose, d), true); },
  'eye-cam': () => openEyeCam(),
  'eye-cpose': el => { state.eyePose = el.dataset.v; setSheetBody(eyeCamHtml(), true); const v = $('#eye-video'); if (v && state.eyeStream) { v.srcObject = state.eyeStream; v.classList.toggle('mirror', (state.eyeFace || 'user') === 'user'); } eyeHydrate(); },
  'eye-flip': () => { state.eyeFace = (state.eyeFace || 'user') === 'user' ? 'environment' : 'user'; eyeCamStart(); },
  'eye-timer': el => { state.eyeTimer = { 0: 5, 5: 10, 10: 0 }[state.eyeTimer || 0]; el.textContent = `타이머 ${state.eyeTimer}초`; },
  'eye-shoot': () => eyeShoot(),
  'eye-cmp': () => { openSheet('눈바디', '지난번과 비교', eyeCmpHtml(), { kind: 'eyecmp' }); eyeHydrate(); },
  'eye-cmpose': el => { state.eyePose = el.dataset.v; state.eyeA = state.eyeB = null; setSheetBody(eyeCmpHtml(), true); eyeHydrate(); },
  'eye-view': el => { const x = (DB.eye || []).find(y => y.id === el.dataset.id); if (!x) return; openSheet(`${dateLabel(x.date)}`, poseName(x.pose), `<img class="bigphoto" data-eye="${x.id}" src="#" alt=""><button class="btn danger block" style="margin-top:10px" data-act="eye-del" data-id="${x.id}">이 사진 삭제</button>`, { kind: 'eyeview' }); eyeHydrate(); },
  'eye-del': el => { DB.eye = (DB.eye || []).filter(x => x.id !== el.dataset.id); eyeDel(el.dataset.id).catch(() => {}); save(); closeSheet(); render(); toast('삭제했어요'); },
  'eye-ask': () => { openSheet('눈바디', 'Claude에게 평가받기', eyeAskHtml(), { kind: 'eyeask' }); eyeDlHydrate(); },
  'eye-send': async () => { const r = await eyeSend(); if (r === 'nosupport') toast('이 브라우저는 사진 공유가 안 돼요. 아래 "직접 하기"로 해주세요'); else if (r === 'shared') toast('받은 평가는 아래에 붙여넣어 저장하세요'); },
  'wk-ask': async () => { const t = weeklyPrompt(); try { await navigator.clipboard.writeText(t); toast('주간 기록을 복사했어요 · Claude에 붙여넣으세요'); } catch (e) { shareText(t, '오운완 주간 기록'); } },
  'eye-copy': async () => { const t = eyePrompt(); try { await navigator.clipboard.writeText(t); toast('질문을 복사했어요 · Claude에 붙여넣으세요'); } catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('질문을 복사했어요'); } catch (e2) { toast('복사가 안 돼요'); } ta.remove(); } },
  'eye-ev-save': el => { const t = ($('#eye-ev') || {}).value || ''; if (t.trim().length < 20) { toast('받은 평가를 붙여넣어 주세요'); return; } DB.eyeEval = (DB.eyeEval || []).filter(x => x.date !== el.dataset.d); DB.eyeEval.push({ id: uid(), date: el.dataset.d, text: t.trim().slice(0, 8000) }); save(); closeSheet(); render(); toast('평가를 저장했어요 · 다음 평가 때 이어서 봐요'); },
  'eye-evs': () => { const ev = (DB.eyeEval || []).slice().sort((a, b) => a.date < b.date ? 1 : -1); openSheet('눈바디', '평가 기록', ev.map(x => `<details class="fold" ${x === ev[0] ? 'open' : ''}><summary><b>${esc(dateLabel(x.date))}</b></summary><div class="eye-evt full">${esc(x.text)}</div><button class="linkbtn small danger" data-act="eye-ev-del" data-id="${x.id}">이 평가 삭제</button></details>`).join(''), { kind: 'eyeevs' }); },
  'eye-ev-del': el => { DB.eyeEval = (DB.eyeEval || []).filter(x => x.id !== el.dataset.id); save(); closeSheet(); render(); toast('삭제했어요'); },
  'goal-open': el => openGoalSheet(el.dataset.t),
  'goal-pick': el => {
    const D = state.goalDraft || (state.goalDraft = {}), id = el.dataset.eq;
    if (el.dataset.r === '') delete D[id]; else D[id] = Object.assign({ w: +el.dataset.w || 0, r: +el.dataset.r, u: el.dataset.u }, el.dataset.all ? { all: true } : {});
    setSheetBody(goalSheetHtml(state.sheet.t), true);
  },
  'goal-save': el => {
    const T = el.dataset.t, p = day(T).plan; if (!p) return;
    const D = state.goalDraft || {}; if (Object.keys(D).length) p.goal = D; else delete p.goal;
    state.goalDraft = null; save(); closeSheet(); render(); toast(p.goal ? `목표 ${Object.keys(p.goal).length}개 — 운동할 때 먼저 보여요` : '목표 없이 저장했어요');
  },
  'rec-plan': el => {
    const [kk, plus] = el.dataset.k.split('+'), T = el.dataset.t;
    const base = kk === 'full' ? { k: 'full', l: '전신' } : SPLITS.find(x => x.k === kk);
    const sp = plus === 'sh' ? Object.assign({}, base, { addSh: true, l: `${base.l} + 옆·뒤 어깨` }) : base;
    const list = sp.k === 'full' ? PROGRAMS.find(p => p.id === 'fb3').days[0].ex : recExercises(sp);
    if (T === state.date) { startPlan(list, `추천 · ${sp.l}`, null); return; }
    const eqs = [], tg = {}; for (const [id, t] of list) if (!eqs.includes(id)) { eqs.push(id); tg[id] = t; }
    day(T).plan = { from: T, eqs, tg, label: `추천 · ${sp.l}` }; save(); render(); openGoalSheet(T);
  },
  'set-edit': el => openSetSheet(el.dataset.eq),
  'cardio-add': () => {
    const e = state.sheet.e || eqOrRecord(state.sheet.eq);
    const mins = parseFloat($('#cd-min').value), km = parseFloat($('#cd-km').value), kcal = parseFloat($('#cd-kcal').value);
    if (!(mins > 0)) { $('#cd-min').focus(); toast('시간을 입력하세요'); return; }
    const s = { id: uid(), eq: e.id, name: e.name, brand: e.brand, m: '유산소', type: typeOfEq(e), mins, t: Date.now() };
    if (km > 0) s.km = km; if (kcal > 0) s.kcal = kcal;
    day(state.date).sets.push(s); save(); toast('유산소 기록 완료'); refreshSetSheet(); render();
  },
  'undo-del': () => {
    const u = state.undoDel; if (!u) return;
    const d = day(u.k); d.sets.splice(Math.min(u.i, d.sets.length), 0, u.set); state.undoDel = null; save();
    $('#toast').classList.remove('on');
    if (state.sheet && (state.sheet.kind === 'set' || state.sheet.kind === 'cardio')) refreshSetSheet();
    render(); toast('되돌렸어요');
  },
  'set-del': el => {
    const d = day(state.date), i = d.sets.findIndex(s => s.id === el.dataset.id);
    if (i < 0) return;
    const removed = d.sets.splice(i, 1)[0]; save();
    state.undoDel = { k: state.date, i, set: removed };
    toast(`삭제했어요 · ${removed.name}`, 'undo-del');
    if (state.sheet && (state.sheet.kind === 'set' || state.sheet.kind === 'cardio')) refreshSetSheet();
    render();
  },
  'custom-eq': el => openCustomEq(el.dataset.id),
  'ce-photo': () => { const f = $('#ce-file'); if (f) f.click(); },
  'ce-save': () => {
    const S = state.sheet;
    const name = $('#ce-name').value.trim(); if (!name) { $('#ce-name').focus(); toast('이름을 입력하세요'); return; }
    const brand = $('#ce-brand').value.trim() || '내 기구', m0 = $('#ce-m').value, tsel = $('#ce-type').value;
    const type = tsel === '__self' ? name : tsel;
    const m = ['바이셉 컬', '트라이셉 익스텐션', '트라이셉 딥'].includes(type) ? '팔' : m0; // arm moves always count as 팔
    if (S.id) {
      const ex = DB.customEq.find(e => e.id === S.id);
      Object.assign(ex, { name, brand, m, type }); if (S.reg) ex.reg = S.reg;
      for (const k of Object.keys(DB.days)) for (const s of DB.days[k].sets || []) if (s.eq === S.id) Object.assign(s, { name, brand, m, type });
      DB.eqUnit[S.id] = $('#ce-u').value; save(); toast('수정했어요'); closeSheet(); render();
    } else {
      const id = 'c-' + uid();
      DB.customEq.push(Object.assign({ id, name, brand, m, type, custom: true }, S.reg ? { reg: S.reg } : {}));
      DB.eqUnit[id] = $('#ce-u').value; save(); render(); toast(`추가했어요 · 패턴 "${type}"`);
      openSetSheet(id);
    }
  },
  'ce-del': el => askConfirm('이 기구를 목록에서 삭제할까요? 지난 기록은 그대로 남아요.', '삭제', () => {
    DB.customEq = DB.customEq.filter(e => e.id !== el.dataset.id);
    DB.fav = DB.fav.filter(x => x !== el.dataset.id); save(); closeSheet(); render(); toast('삭제했어요');
  }),

  'food-open': el => openFoodPicker(el.dataset.slot),
  'food-slot': el => { state.sheet.slot = el.dataset.v; $('#sheet-title').textContent = el.dataset.v; $$('#sheet-body .seg button').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); },
  'food-cat': el => { state.sheet.cat = el.dataset.v; state.sheet.q = ''; const i = $('#fq'); if (i) i.value = ''; $$('#sheet-body .chips .chip').forEach(c => c.classList.toggle('on', c.dataset.v === el.dataset.v)); renderFoodList(); },
  'food-pick': el => openFoodAmount(el.dataset.id),
  'food-back': () => { const slot = state.sheet.slot; openFoodPicker(slot); },
  'food-custom': () => openCustomFood(),
  'amt-mode': el => { const S = state.sheet; if (S.mode === el.dataset.v) return; S.qty = el.dataset.v === 'g' ? r1(amountFactor() * S.base.g) : r1(amountFactor()); S.mode = el.dataset.v; setSheetBody(amountHtml(), true); },
  'amt-step': el => { const S = state.sheet, i = $('#amt-q'); S.qty = Math.max(0, r1((parseFloat(i.value) || 0) + +el.dataset.d)); i.value = trimNum(S.qty); $('#amt-prev').innerHTML = amountPreview(); },
  'amt-slot': el => { state.sheet.slot = el.dataset.v; $$('#sheet-body .seg button[data-act="amt-slot"]').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); },
  'amt-save': () => {
    const S = state.sheet, b = S.base, x = amountFactor();
    if (!(x > 0)) { toast('양을 입력하세요'); return; }
    const rec = { name: b.n, fid: S.fid, slot: S.slot, qty: +S.qty, mode: S.mode, k: r1(b.k * x), p: r1(b.p * x), c: r1(b.c * x), f: r1(b.f * x) };
    const d = day(state.date);
    if (S.editId) { Object.assign(d.meals.find(m => m.id === S.editId), rec); save(); closeSheet(); render(); toast('수정했어요'); return; }
    d.meals.push(Object.assign({ id: uid(), t: Date.now() }, rec));
    if (S.fid) { DB.recentFoods = [S.fid].concat(DB.recentFoods.filter(x => x !== S.fid)).slice(0, 20); }
    save(); render(); toast(`${S.slot}: ${b.n} ${fmtInt(rec.k)}kcal`);
    openFoodPicker(S.slot);
  },
  'cf-add': () => {
    const n = $('#cf-n').value.trim(); if (!n) { $('#cf-n').focus(); toast('이름을 입력하세요'); return; }
    const p = +$('#cf-p').value || 0, c = +$('#cf-c').value || 0, f = +$('#cf-f').value || 0;
    let k = +$('#cf-k').value; if (!(k > 0)) k = Math.round(p * 4 + c * 4 + f * 9);
    const g = +$('#cf-g').value || null, s = $('#cf-s').value.trim() || '1인분';
    let fid = null;
    if ($('#cf-save').checked) { fid = 'c' + uid(); DB.customFoods.unshift({ id: fid, n, s, g, k, p, c, f, cat: '내 음식' }); DB.recentFoods = [fid].concat(DB.recentFoods).slice(0, 20); }
    day(state.date).meals.push({ id: uid(), name: n, fid, slot: state.sheet.slot, qty: 1, mode: 'srv', k, p, c, f, t: Date.now() });
    save(); closeSheet(); render(); toast(`${n} 추가`);
  },
  'routine-load': () => openRoutineSheet(),
  'routines-open': () => openRoutines(),
  'tut-go': el => tutShow(+el.dataset.i),
  'day-finish': () => { const k = state.date; day(k).fin = Date.now(); state.openEq = '-'; if (isLive(k) && timerRemain() != null) timerStop(); /* no "next set!" alert after finishing */ save(); render(); openFinCheck(k); },
  'fc-set': el => { const k = state.sheet.k, d = day(k), f = el.dataset.f, v = +el.dataset.v; d.check = Object.assign({}, d.check, { [f]: f === 'joint' ? v : (d.check || {})[f] === v && f !== 'cond' ? null : v }); save(); setSheetBody(finCheckHtml(k), true); },
  'fc-eff': el => { const k = state.sheet.k, d = day(k), eq = el.dataset.eq; d.effort = Object.assign({}, d.effort); d.effort[eq] = d.effort[eq] === el.dataset.v ? undefined : el.dataset.v; if (!d.effort[eq]) delete d.effort[eq]; save(); setSheetBody(finCheckHtml(k), true); },
  'fc-done': () => { const k = state.sheet.k; render(); openFinish(k); },
  'fin-open': () => openFinish(state.date),
  'meal-n': el => { DB.settings.mealN = +el.dataset.v; save(); render(); },
  'fin-open-k': el => openFinish(el.dataset.k),
  'gym-open': () => openGym(),
  'gym-only': () => { state.gymOnly = state.gymOnly === false; setSheetBody(pickerHtml(), true); renderEqList(); },
  'gym-toggle': el => { const G = DB.settings.gym = DB.settings.gym || [], id = el.dataset.eq, i = G.indexOf(id); if (i >= 0) G.splice(i, 1); else G.push(id); save(); const b = $('#gym-list'); if (b) b.innerHTML = gymListHtml(); },
  'focus-open': () => openFocus(),
  'fx-w': el => { state.fx.w = Math.max(0, r1(state.fx.w + +el.dataset.d)); fxRender(); },
  'share-img': el => { shareImage(el.dataset.k, !!el.dataset.story); },
  'fx-rs': el => { const id = fxList()[state.fx.i]; if (!id) return; DB.eqRest = DB.eqRest || {}; DB.eqRest[id] = +el.dataset.v; save(); fxRender(); },
  'dl-open': () => openDeloadRoutine(),
  'dl-plan': el => { deloadPlan(el.dataset.t, el.dataset.k, (deloadAnalysis().mode) || 'light'); closeSheet(); toast(`${el.dataset.t === today() ? '오늘' : '내일'} 계획: 디로딩 루틴`); },
  'dl-start': el => { const P0 = DB.settings.deload; if (P0 && P0.from < today() && P0.to >= P0.from) { const L = DB.settings.deloads = (DB.settings.deloads || []).filter(x => x.from !== P0.from); L.push({ from: P0.from, to: P0.to < today() ? P0.to : addDays(today(), -1) }); DB.settings.deloads = L.slice(-12); } /* the earlier deload stays known to the analysis */ DB.settings.deload = { from: today(), to: addDays(today(), 6), at: Date.now() }; save(); bump(); render(); if (!(el && el.dataset.q)) openDeloadRoutine(); toast(`디로딩 주간 시작 · ${shortDate(addDays(today(), 6))}까지`); },
  'dl-stop': el => { if (DB.settings.deload) DB.settings.deload.to = addDays(today(), -1); save(); bump(); render(); if (!(el && el.dataset.q)) openDeloadRoutine(); else toast('디로딩 주간을 끝냈어요'); },
  'pre-wk': el => { DB.settings.preWeeks = +el.dataset.v; save(); bump(); render(); },
  'fx-unit': el => {
    const F = state.fx, id = fxList()[F.i], u = unitFor(id), nu = el.dataset.u; if (!id || u === nu) return;
    const conv = fromKg(toKg(F.w, u), nu); F.w = F.w > 0 ? (nu === 'lb' ? Math.round(conv / 2.5) * 2.5 : Math.round(conv * 2) / 2) : 0;
    DB.eqUnit[id] = nu; save(); fxRender();
  },
  'fx-inc': el => { const id = fxList()[state.fx.i]; if (!id) return; DB.eqStep = DB.eqStep || {}; DB.eqStep[id + unitFor(id)] = +el.dataset.v; save(); fxRender(); },
  'fx-r': el => { state.fx.r = Math.max(1, state.fx.r + +el.dataset.d); fxRender(); },
  'fx-move': el => { const L = fxList(); state.fx.i = Math.min(L.length - 1, Math.max(0, state.fx.i + +el.dataset.d)); fxPrefill(); fxRender(); },
  'fx-add15': () => { timerAdd(15); fxRender(); },
  'fx-skip': () => { timerStop(); fxRender(); },
  'fx-rir': el => {
    const F = state.fx, q = F && F.rirAsk; if (!q) return;
    if (el.dataset.v !== '') { const st = (day(state.date).sets || []).find(x => x.id === q.sid); if (st) { st.rir = +el.dataset.v; save(); } toast(el.dataset.v === '3' ? '여유가 많았네요 · 다음엔 한 단계 올려볼게요' : '기록했어요'); }
    F.rirAsk = null; fxRender();
  },
  'fx-done': (el, opts) => {
    const F = state.fx, L = fxList(), id = L[F.i], e = eqById(id) || eqOrRecord(id);
    if (!e) { toast('이 날짜엔 운동 목록이 없어요 — 오늘 화면에서 다시 열어 주세요'); closeSheet(); render(); return; }
    if (!isLive(state.date) && state.date < today()) { closeSheet(); state.date = today(); render(); toast('어제 운동은 끝난 걸로 했어요 — 오늘 기록으로 시작해요'); return; } // workout mode left open overnight
    if (!(opts && opts.zeroOk) && !zeroOk(e, F.w)) { askConfirm('무게를 안 넣었어요 — 맨몸(0kg)으로 기록할까요?', '맨몸으로 기록', () => { state.zeroOk[id] = 1; ACT['fx-done'](el, { zeroOk: 1 }); }); return; }
    // a double tap on the same spot would log the set twice: the same weight × reps again within 1.5 s is the same set
    const prevT = (dayRO(state.date).sets || []).filter(s => s.eq === id).pop();
    if (prevT && Date.now() - (prevT.t || 0) < 1500 && +prevT.w === +F.w && +prevT.r === +F.r) return;
    const metBefore = goalMet(state.date, id);
    state.liveTap = true; try { addStrengthSet(e, F.w, unitFor(id), F.r); } finally { state.liveTap = false; } bump(); render();
    if (!metBefore && goalMet(state.date, id)) setTimeout(() => toast(`목표 달성 · ${goalTxt(goalOf(state.date, id))} ✓`), 300);
    const did = (dayRO(state.date).sets || []).filter(s => s.eq === id).length;
    // the last set of an exercise: ask once how many reps were left (makes the next goal and the effort read exact)
    if (did >= fxTarget(id).n) { const ls = (dayRO(state.date).sets || []).filter(s => s.eq === id).pop(); if (ls && ls.rir == null) F.rirAsk = { sid: ls.id, name: e.name }; }
    const g = ssPair(state.date, id), cnt = x => (dayRO(state.date).sets || []).filter(s => s.eq === x).length, left = x => cnt(x) < fxTarget(x).n;
    if (g && L.includes(g[0]) && L.includes(g[1])) {
      // superset: A → B with no rest, rest after B, back to A; when both are done go past the pair
      const [a, b2] = g, other = id === a ? b2 : a;
      if (id === a && left(b2)) { timerStop(); F.i = L.indexOf(b2); fxPrefill(); toast(`쉬지 말고 바로 ${(eqById(b2) || eqOrRecord(b2) || {}).name || ''}`); }
      else if (id === b2 && left(a)) { F.i = L.indexOf(a); fxPrefill(); }
      else if (!left(a) && !left(b2)) { const nx = Math.max(L.indexOf(a), L.indexOf(b2)) + 1; if (nx < L.length) { F.i = nx; fxPrefill(); setTimeout(() => toast(`슈퍼세트 끝 · 다음: ${(eqById(L[nx]) || {}).name || ''}`), 1200); } }
      else if (!left(id) && left(other)) { F.i = L.indexOf(other); fxPrefill(); }
    } else if (did >= fxTarget(id).n && F.i < L.length - 1) { F.i++; fxPrefill(); setTimeout(() => toast(`다음: ${(eqById(L[F.i]) || {}).name || ''}`), 1200); }
    fxRender();
  },
  'report-open': el => openReport(el.dataset.a, el.dataset.b, el.dataset.t),
  'day-resume': () => { const k = state.date; delete day(k).fin; save(); if (state.sheet && state.sheet.kind === 'finish') closeSheet(); render(); toast('이어서 기록해요'); },
  'fin-cond': el => { const d = day(state.sheet.k); d.check = Object.assign({}, d.check, { cond: +el.dataset.v }); save(); setSheetBody(finishHtml(state.sheet.k), true); render(); },
  'tut-tap': () => {
    const st = tutSteps()[state.tutI]; if (!st || !st.tap || state.tutBusy) return;
    state.tutBusy = true; setTimeout(() => { state.tutBusy = false; }, 400); // a double tap must not skip the next step
    if (typeof st.tap === 'string') { state.tab = st.tap; render(); window.scrollTo(0, 0); }
    else { const el = document.querySelector(st.at); if (el) { el.classList.add('tut-pressed'); setTimeout(() => el.classList.remove('tut-pressed'), 300); } }
    setTimeout(() => tutShow(state.tutI + 1), typeof st.tap === 'string' ? 60 : 250);
  },
  'tut-ck': () => { state.tutCk = (state.tutCk || 0) + 1; setSheetBody(tutorialHtml(state.tutI), true); },
  'tut-sex': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { sex: el.dataset.v }); save(); setSheetBody(tutorialHtml(state.tutI), true); },
  'tut-goal': el => { DB.settings.mode = el.dataset.v; save(); setSheetBody(tutorialHtml(state.tutI), true); },
  'tut-end': el => { DB.settings.tutV = 2; DB.settings.seenInit = 1; save(); closeSheet(); state.tab = 'workout'; render(); if (el.dataset.then === 'routines') setTimeout(openRoutines, 50); },
  'tut-open': () => { closeSheet(); setTimeout(() => openTutorial(0), 30); },
  'rt-place': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { place: el.dataset.v }); save(); setSheetBody(routinesHtml(), true); },
  'tut-place': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { place: el.dataset.v }); save(); setSheetBody(tutorialHtml(state.tutI), true); },
  'rt-exp': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { exp: +el.dataset.v }); save(); setSheetBody(routinesHtml(), true); },
  'rt-freq': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { freq: +el.dataset.v }); save(); setSheetBody(routinesHtml(), true); },
  'tut-exp': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { exp: +el.dataset.v }); save(); setSheetBody(tutorialHtml(state.tutI), true); },
  'tut-freq': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { freq: +el.dataset.v }); save(); setSheetBody(tutorialHtml(state.tutI), true); },
  'rt-sex': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { sex: el.dataset.v }); save(); setSheetBody(routinesHtml(), true); },
  'rt-sx': el => { state.rtSx = el.dataset.v; setSheetBody(routinesHtml(), true); },
  'rt-tab': el => { state.rtTab = el.dataset.v; setSheetBody(routinesHtml()); },
  'rt-lv': el => { state.rtLv = +el.dataset.v; setSheetBody(routinesHtml(), true); },
  'rt-m': el => { state.rtM = el.dataset.m; setSheetBody(routinesHtml(), true); },
  // one day from a program, without signing up for the whole program
  'day-start': el => { const p = PROGRAMS.find(x => x.id === el.dataset.p), d = p.days[+el.dataset.d]; startPlan(d.ex, `${p.name} · ${d.t}`, null); day(state.date).plan.prog = p.id; save(); render(); },
  'prog-open': el => openProgram(el.dataset.p),
  'back-safe': el => { DB.settings.backSafe = el.dataset.v === '1'; save(); bump(); render(); toast(DB.settings.backSafe ? '허리 부담 운동은 빼고 추천할게요' : '스쿼트·데드·바벨 로우도 다시 포함해요'); },
  'prog-start': el => {
    const p = PROGRAMS.find(x => x.id === el.dataset.p), i = +el.dataset.d, d = p.days[i];
    // position in the full sequence (programs with `rep` repeat each block of days for several weeks)
    let n = DB.prog && DB.prog.id === p.id && progDay(p, DB.prog.next) === i ? DB.prog.next : 0;
    if (progDay(p, n) !== i) for (let k = 0; k < progLen(p); k++) if (progDay(p, k) === i) { n = k; break; }
    DB.prog = { id: p.id, next: (n + 1) % progLen(p), at: state.date }; // at: workouts after this day count as not following it
    if (p.rep && DB.prog.next === 0) setTimeout(() => toast(`${p.name} 마지막 날이에요! 끝나면 다시 처음부터 하거나 다른 루틴을 골라보세요`), 400);
    startPlan(d.ex, `${p.name} · ${d.t}`, null);
    day(state.date).plan.prog = p.id; save(); render();
  },
  'prog-stop': () => askConfirm('진행 중인 프로그램을 그만할까요? 지난 기록은 그대로 남아요.', '그만하기', () => { DB.prog = null; save(); setSheetBody(routinesHtml(), true); render(); }),
  'my-start': el => { const r = DB.routines.find(x => x.id === el.dataset.id); if (r) startPlan(r.list, r.name, null); },
  'my-del': el => askConfirm('이 루틴을 삭제할까요?', '삭제', () => { DB.routines = DB.routines.filter(x => x.id !== el.dataset.id); save(); setSheetBody(routinesHtml(), true); }),
  'my-save': () => {
    const name = ($('#rt-name').value || '').trim(); if (!name) { $('#rt-name').focus(); toast('루틴 이름을 적어주세요'); return; }
    const d = dayRO(state.date), list = [], seen = {};
    for (const s of d.sets || []) { if (!seen[s.eq]) { seen[s.eq] = []; list.push([s.eq]); } seen[s.eq].push(s); }
    for (const it of list) { const g = seen[it[0]]; it.push(isCardioSet(g[0]) ? `${trimNum(g.reduce((a, s) => a + (+s.mins || 0), 0))}분` : `${g.length}×${Math.round(g.reduce((a, s) => a + (+s.r || 0), 0) / g.length)}`); }
    // a loaded plan keeps its order and targets; exercises done outside the plan are added after it
    if (d.plan && d.plan.eqs) { const extra = list.filter(([id]) => !d.plan.eqs.includes(id)); list.length = 0; for (const id of d.plan.eqs) list.push([id, (d.plan.tg || {})[id] || (seen[id] ? `${seen[id].length}×${Math.round(seen[id].reduce((a, s) => a + (+s.r || 0), 0) / seen[id].length)}` : '3×10')]); list.push(...extra); }
    DB.routines.unshift({ id: 'r' + uid(), name, list }); save(); setSheetBody(routinesHtml(), true); toast(`"${name}" 저장했어요`);
  },
  'routine-pick': el => {
    const src = pastSessions(state.date, 50).find(x => x.k === el.dataset.k);
    if (!src) return;
    day(state.date).plan = { from: src.k, eqs: src.eqs.slice(), label: `${shortDate(src.k)} 운동 그대로` }; save(); closeSheet(); render();
    toast(`${dateLabel(src.k)} 운동 ${src.eqs.length}종목을 불러왔어요 · 눌러서 기록`);
  },
  'plan-clear': () => { const d = day(state.date); delete d.plan; save(); render(); },
  'meal-copy-yday': () => {
    const ym = dayRO(addDays(state.date, -1)).meals || [];
    const d = day(state.date);
    d.meals = d.meals.concat(ym.map(m => Object.assign({}, m, { id: uid(), t: Date.now() })));
    save(); render(); toast(`어제 식단 ${ym.length}개를 넣었어요 · 다른 건 눌러서 고치세요`);
  },
  'meal-copy-slot': el => {
    const slot = el.dataset.slot, ym = (dayRO(addDays(state.date, -1)).meals || []).filter(m => (m.slot || '간식') === slot);
    const d = day(state.date);
    d.meals = d.meals.concat(ym.map(m => Object.assign({}, m, { id: uid(), t: Date.now() })));
    save(); render(); toast(`어제 ${slot} ${ym.length}개를 넣었어요`);
  },
  'meal-del': el => { const d = day(state.date); d.meals = d.meals.filter(m => m.id !== el.dataset.id); save(); render(); },
  'meal-edit': el => { const m = dayRO(state.date).meals.find(x => x.id === el.dataset.id); if (m) openFoodAmount(m.fid, m.id); },

  'an-view': el => { state.anView = el.dataset.v; render(); window.scrollTo(0, 0); },
  'body-view': el => { state.bodyView = el.dataset.v; render(); window.scrollTo(0, 0); },
  'rec-view': el => { state.recView = el.dataset.v; render(); window.scrollTo(0, 0); },
  'my-part': el => { state.myM = el.dataset.m; if (state.tab !== 'records') { state.tab = 'records'; state.recView = 'lifts'; window.scrollTo(0, 0); } render(); },
  'cal-move': el => { const [y, m] = state.calM.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.d, 1); state.calM = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; render(); },
  'day-open': el => openDaySheet(el.dataset.k),
  'goto-day': el => { state.date = el.dataset.k; state.tab = el.dataset.tab; closeSheet(); render(); window.scrollTo(0, 0); },
  'map-p': el => { state.mapP = el.dataset.v; const y = window.scrollY; render(); window.scrollTo(0, y); },
  'stat-p': el => { state.statP = el.dataset.v; const y = window.scrollY; render(); window.scrollTo(0, y); },

  'ib-save': () => {
    const busyOk = state.ibBusyOk; state.ibBusyOk = false; // a separate flag: it must not also skip the number check below
    if ((state.ibOcr || {}).cls === 'busy' && !busyOk) { askConfirm('사진에서 숫자를 아직 읽는 중이에요. 지금 저장하면 읽은 숫자는 들어가지 않아요.', '지금 저장', () => { state.ibBusyOk = true; ACT['ib-save'](); }); return; }
    const num = id => { const v = parseFloat($(id).value); return isNaN(v) ? null : v; };
    const w = num('#ib-w'), m = num('#ib-m'); let fk = num('#ib-fk'), fp = num('#ib-fp');
    if (fp == null && fk != null && w) fp = r1(fk / w * 100);
    if (fk == null && fp != null && w) fk = r1(w * fp / 100); // only % typed: the analyses all need the kg
    if (w == null && m == null && fk == null && fp == null && !state.ibPhoto) { toast('숫자나 사진 중 하나는 넣어주세요'); return; }
    const out = [[w, 25, 300, '체중'], [m, 5, 120, '골격근량'], [fk, 0.5, 200, '체지방량'], [fp, 1, 75, '체지방률']].find(([v, lo, hi]) => v != null && (v < lo || v > hi));
    if (out) { toast(`${out[3]} ${out[0]}은(는) 사람 수치로 보기 어려워요 — 다시 확인해 주세요`); return; }
    // last check before saving (typed or read from a photo): the sheet's numbers must add up
    const bad = [], wa = num('#ib-x-water'), pr = num('#ib-x-protein'), mi = num('#ib-x-mineral');
    if (w && fk != null && num('#ib-fp') != null && Math.abs(num('#ib-fp') - fk / w * 100) > 1) bad.push(`체지방률 ${num('#ib-fp')}%가 체지방량÷체중(${r1(fk / w * 100)}%)과 달라요`);
    if (w && fk != null && wa != null && pr != null && mi != null && Math.abs(w - (wa + pr + mi + fk)) > 1.5) bad.push(`체중 ${w}kg이 체수분+단백질+무기질+체지방 합(${r1(wa + pr + mi + fk)}kg)과 달라요`);
    if (w && fk != null && fk >= w * 0.7) bad.push(`체지방량 ${fk}kg이 체중에 비해 너무 커요`);
    if (w && fk != null && m != null && (m < (w - fk) * 0.45 || m > (w - fk) * 0.66)) bad.push(`골격근량 ${m}kg이 제지방량(${r1(w - fk)}kg)의 보통 범위(45–66%)를 벗어나요`);
    const still = $$('#ib-w.ocrunsure, #ib-m.ocrunsure, #ib-fk.ocrunsure, #ib-fp.ocrunsure').map(el => ({ 'ib-w': '체중', 'ib-m': '골격근량', 'ib-fk': '체지방량', 'ib-fp': '체지방률' })[el.id]);
    if (still.length) bad.push(`${still.join(', ')}은(는) 사진에서 검증하지 못한 값이에요`);
    if (bad.length && !state.ibForce) { askConfirm(`숫자를 한 번 더 확인해 주세요:\n• ${bad.join('\n• ')}\n\n결과지와 같다면 그대로 저장하세요.`, '그대로 저장', () => { state.ibForce = true; state.ibBusyOk = busyOk; ACT['ib-save'](); }); return; }
    state.ibForce = false;
    state.ibRun = (state.ibRun || 0) + 1; // a reading still running must not fill the emptied form after saving
    const id = 'ib' + uid();
    const e = { id, date: $('#ib-date').value || today(), weight: w, muscle: m, fatKg: fk, fatPct: fp, hasPhoto: !!state.ibPhoto };
    for (const [k] of IB_EXTRA.concat(IB_SEG)) { const v = num('#ib-x-' + k); if (v != null) e[k] = v; }
    let msg = '저장했어요';
    if (state.ibPhoto) { PHOTOS[id] = state.ibPhoto; savePhotos(); }
    DB.inbody.push(e); state.ibPhoto = null; state.ibForm = {}; state.ibUnsure = {}; state.ibOcr = null; save(); render(); toast(msg);
  },
  'ib-del': el => askConfirm('이 측정 기록을 삭제할까요?', '삭제', () => {
    DB.inbody = DB.inbody.filter(e => e.id !== el.dataset.id); delete PHOTOS[el.dataset.id]; savePhotos(); save(); render(); toast('삭제했어요');
  }),
  'ib-photo': el => { const src = PHOTOS[el.dataset.id]; if (src) openSheet('인바디 결과지', (DB.inbody.find(e => e.id === el.dataset.id) || {}).date || '', `<img class="bigphoto" src="${src}" alt="인바디 결과지">`, { kind: 'photo' }); },

  'st-unit': el => { DB.settings.unit = el.dataset.u; save(); $$('#sheet-body .unitseg button[data-act="st-unit"]').forEach(b => b.classList.toggle('on', b.dataset.u === el.dataset.u)); },
  'st-theme': el => { DB.settings.theme = el.dataset.v; save(); applyTheme(); $$('#sheet-body button[data-act="st-theme"]').forEach(b => b.classList.toggle('on', b.dataset.v === el.dataset.v)); },
  'pf-sex': el => { DB.settings.profile = Object.assign({}, DB.settings.profile, { sex: el.dataset.v }); save(); render(); },
  'goal-set': el => { DB.settings.mode = el.dataset.v; save(); render(); toast(`목표: ${GOALS[el.dataset.v].l}`); },
  'goal-macros': () => {
    const bw = latestBodyweight(); if (!bw) return;
    const m = goalMacros(goalKey(), bw); DB.settings.goals = m; save(); render();
    toast(`식단 목표 ${fmtInt(m.kcal)}kcal · 단백질 ${m.p}g · 탄수 ${m.c}g · 지방 ${m.f}g`);
  },
  'st-auto': el => {
    const bw = parseFloat($('#st-bw').value) || latestBodyweight();
    if (!bw) { toast('먼저 체중을 입력하세요'); $('#st-bw').focus(); return; }
    DB.settings.mode = el.dataset.v; save();
    $$('#sheet-body button[data-act="st-auto"]').forEach(b => b.classList.toggle('on', b === el));
    const { kcal, p, c, f } = goalMacros(el.dataset.v, bw);
    $('#st-k').value = kcal; $('#st-p').value = p; $('#st-c').value = c; $('#st-f').value = f;
    toast('계산했어요 — 확인 후 저장을 누르세요');
  },
  'st-save-goals': () => {
    const v = id => Math.min(20000, Math.max(0, parseFloat($(id).value) || 0));
    DB.settings.goals = { kcal: v('#st-k') || 2200, p: v('#st-p'), c: v('#st-c'), f: v('#st-f') };
    const bw = parseFloat($('#st-bw').value); DB.settings.bw = bw >= 25 && bw <= 300 ? bw : null;
    save(); closeSheet(); render(); toast('목표를 저장했어요');
  },
  'export': () => exportData(),
  'pr-share': () => { const b = state.prBanner; if (b) shareCanvas(prCardCanvas(b), `오운완_PR_${b.k}.png`, true); },
  'pr-x': () => { state.prBanner = null; refreshSetSheet(); },
  'recap-open': el => openRecap(el.dataset.ym),
  'recap-share': el => { const R = monthRecap(el.dataset.ym), i = +el.dataset.i; shareCanvas(recapCanvas(R, i), `오운완_${R.ym}_${i + 1}.png`, true); },
  'rt-send': el => { const r = el.dataset.id === 'today' ? null : DB.routines.find(x => x.id === el.dataset.id);
    let list = r && r.list; if (!r) { const d = dayRO(state.date), seen = {}; list = []; for (const s of d.sets || []) { if (isCardioSet(s)) continue; if (!seen[s.eq]) { seen[s.eq] = []; list.push([s.eq]); } seen[s.eq].push(s); } for (const it of list) { const g = seen[it[0]]; it.push(`${g.length}×${Math.round(g.reduce((a, s) => a + (+s.r || 0), 0) / g.length)}`); } }
    if (!list || !list.length) { toast('보낼 운동이 없어요'); return; }
    shareText(routineCode(r ? r.name : `${shortDate(state.date)} 운동`, list), '오운완 루틴'); },
  'gym-send': () => shareText(gymCode(), '오운완 헬스장 기구'),
  'code-open': el => openCodeSheet(el.dataset.k),
  'code-read': () => { const R = readCode(($('#code-in') || {}).value); const out = $('#code-out'); if (!R) { out.innerHTML = '<div class="small" style="color:var(--bad)">코드를 못 읽었어요 — OUNWAN-으로 시작하는 줄까지 통째로 붙여넣어 주세요</div>'; return; }
    state.codeIn = R; out.innerHTML = codePreviewHtml(R); },
  'code-apply': el => { const R = state.codeIn; if (!R) return; const { map, added } = mergeEq(R.data.eq);
    if (R.kind === 'G') { if (Array.isArray(R.data.gym) && el.dataset.gym) DB.settings.gym = [...new Set((DB.settings.gym || []).concat(R.data.gym))]; save(); bump(); closeSheet(); render(); toast(`기구 ${added}개 추가 · 이미 있던 ${(R.data.eq || []).length - added}개는 그대로`); return; }
    const list = (R.data.l || []).map(([id, tg]) => [map[id] || id, tg]).filter(([id]) => eqById(id) || eqOrRecord(id));
    if (!list.length) { toast('이 앱에 없는 기구라서 못 불러왔어요'); return; }
    if (el.dataset.save) { DB.routines.unshift({ id: uid(), name: String(R.data.n || '받은 루틴').slice(0, 20), list }); save(); toast('내 루틴에 저장했어요'); }
    save(); bump(); closeSheet(); if (el.dataset.start) startPlan(list, String(R.data.n || '받은 루틴').slice(0, 20), null); render(); },
  'tc-start': () => { if (state.tcTry) { clearTimeout(state.tcTry); state.tcTry = null; } tcStart(0); },
  'tc-preview': () => tcPreview(),
  'tc-voice-go': () => { if (state.tcTry) { clearTimeout(state.tcTry); state.tcTry = null; } closeSheet(); state.tab = 'workout'; state.voicePresets = true; render(); setTimeout(() => { const c = $('#voice-card'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); },
  'side-tog': () => { const S = state.sheet; if (!S) return; DB.eqSide = DB.eqSide || {}; if (DB.eqSide[S.eq]) delete DB.eqSide[S.eq]; else DB.eqSide[S.eq] = true; save(); refreshSetSheet(); toast(sideOn(S.eq) ? '왼쪽·오른쪽 횟수를 따로 적어요 — 목표는 약한 쪽 기준' : '좌우 따로 끔'); },
  'voice-presets': () => { state.voicePresets = !state.voicePresets; render(); },
  'voice-try': () => { const v = tcVoice(); try { tcAudio = tcAudio || new (window.AudioContext || window.webkitAudioContext)(); if (tcAudio.state === 'suspended') tcAudio.resume(); } catch (e) {} if (v.beep) tcBeep(880, 140, 0.25); else tcPackLoad(v).then(() => tcSaySeq([v.n(1), v.n(2), v.n(3), v.goal])); },
  'tc-pause': () => { const X = state.tc; if (!X) return; X.paused = !X.paused; clearTimeout(X.h); if (!X.paused) tcTick(); else { tcRender(); const n = !state.tcEar && $('#tc-num'); if (n) { n.focus(); n.select(); } } },
  'tc-rest-add': () => { timerAdd(15); restRender(); },
  'tc-rest-skip': () => { timerStop(); restRender(); },
  'hint-x': el => { markSeen(el.dataset.k); const h = el.closest('.hint1'); if (h) h.remove(); },
  'tc-open': () => { const S = state.sheet; if (!S) return; S.tcOpen = true; DB.settings.tcFold = 0; save(); markSeen('h_tc'); refreshSetSheet(); },
  'tc-fold': () => { const S = state.sheet; DB.settings.tcFold = 1; save(); if (S) { S.tcOpen = false; refreshSetSheet(); } toast('페이스메이커를 접었어요 — 표 아래 "도구"에서 다시 열 수 있어요'); },
  'wrow-del': el => { const S = state.sheet; if (!S || !S.wrows) return; S.wrows.splice(+el.dataset.i, 1); refreshSetSheet(); },
  'note-open': () => { const S = state.sheet; if (!S) return; S.noteOpen = true; refreshSetSheet(); setTimeout(() => { const n = document.querySelector('#sheet-body .fx-note'); if (n) n.focus(); }, 30); },
  'tc-adj': el => { const X = state.tc; if (!X) return; X.count = Math.max(0, X.count + +el.dataset.d); tcRender(); },
  'tc-end': () => tcStop(true),
  'tc-cancel': () => tcStop(false),
  'tc-edit': () => { state.tcEdit = !state.tcEdit; tcRender(); },
  'tc-tempo': el => { DB.eqTempo = DB.eqTempo || {}; DB.eqTempo[state.sheet.eq] = el.dataset.t.split(',').map(Number); save(); tcRender(); },
  'tc-step': el => { DB.eqTempo = DB.eqTempo || {}; const t = tcTempo(state.sheet.eq).slice(), j = +el.dataset.j; t[j] = Math.max(j === 1 ? 0 : 0.5, Math.min(8, t[j] + el.dataset.d * 0.5)); DB.eqTempo[state.sheet.eq] = t; save(); tcRender(); },
  'tc-voice': el => { DB.settings.tcVoice = el.dataset.v; save(); tcRender(); if (!state.sheet) render(); const v = tcVoice(); if (v.beep) tcBeep(880, 140, 0.25); else { try { tcAudio = tcAudio || new (window.AudioContext || window.webkitAudioContext)(); if (tcAudio.state === 'suspended') tcAudio.resume(); } catch (e) {} tcPackLoad(v).then(() => tcSaySeq([v.n(1), v.n(2), v.n(3)])); } },
  'auto-bk': () => autoBackup(true).then(() => { if (state.sheet && state.sheet.kind === 'settings') openSettings(); }),
  'bk-file': el => { markBackup(); try { const lite = el && el.dataset.lite, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([(lite ? state.bkLite : state.bkData) || ''], { type: 'application/json' })); a.download = (state.bkName || 'ounwan-backup.json').replace('.json', lite ? '-기록만.json' : '.json'); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('다운로드 폴더에 저장했어요'); } catch (e) { toast('저장하지 못했어요. 전체 복사를 써주세요'); } },
  'import': () => openSheet('백업 가져오기', '복원', `<button class="btn block" data-act="import-file">백업 파일 선택</button>
    <div class="small muted" style="margin:12px 0 6px">또는 복사해 둔 백업 코드를 붙여넣기</div>
    <textarea id="bk-in" rows="6" style="font-family:var(--mono);font-size: 12px" placeholder='{"app":"ironlog", ...}'></textarea>
    <button class="btn primary block" style="margin-top:10px" data-act="import-text">붙여넣은 코드로 복원</button>`, { kind: 'import' }),
  'import-file': () => $('#import-file').click(),
  'import-text': () => importText($('#bk-in').value.trim()),
  'bk-copy': () => {
    const fallback = () => toast('복사가 안 돼요 — 파일로 저장을 써주세요');
    try { navigator.clipboard.writeText(state.bkLite || '').then(() => { markBackup(); toast('복사했어요 — 카톡 나에게 보내기에 붙여넣으세요'); }, fallback); } catch (e) { fallback(); }
  },
  'import-undo': () => askConfirm('가져오기 전 기록으로 되돌릴까요? 가져온 뒤에 쌓은 기록은 사라져요.', '되돌리기', () => {
    try { const d = JSON.parse(lsGet('ironlog_v2_before_import')); if (!d || !d.days) throw 0; lsSet(KEY, JSON.stringify(d)); localStorage.removeItem('ironlog_v2_before_import'); localStorage.removeItem('ironlog_v2_before_import_at'); load(); photosReady = photosBoot(); /* load() empties PHOTOS: read them back from IndexedDB before any save can sync the empty set */ bump(); closeSheet(); render(); toast('가져오기 전으로 되돌렸어요'); } catch (e) { toast('되돌릴 기록을 읽지 못했어요'); }
  }),
  'broken-save': () => { const raw = lsGet(LOAD_BROKEN || '') || ''; if (P.Filesystem && P.Share) P.Filesystem.writeFile({ path: 'ounwan-broken.json', data: raw, directory: 'CACHE', encoding: 'utf8' }).then(r => P.Share.share({ url: r.uri, title: '오운완 손상된 기록' })).catch(() => {}); else saveBlob(raw, 'application/json', 'ounwan-broken.json'); },
  'reset': () => askConfirm('모든 운동·식단·인바디 기록을 지울까요? 되돌릴 수 없어요. 먼저 백업을 권해요.', '전부 초기화', () => {
    DB = DEFAULTS(); PHOTOS = {}; save(); savePhotos(); closeSheet(); render(); toast('초기화했어요');
  }),
};

const ON = {
  'eye-file': async (el, ev) => { if (ev && ev.type !== 'change') return; const f = el.files && el.files[0]; if (!f) return; const d = ($('#eye-date') || {}).value || today(); const r = new FileReader(); r.onload = async () => { try { await eyeAdd(r.result, state.eyePose || 'front', d); closeSheet(); render(); toast(`${poseName(state.eyePose || 'front')} 사진을 저장했어요`); } catch (e) { toast('사진을 저장하지 못했어요'); } }; r.readAsDataURL(f); },
  'eye-op': el => { state.eyeOp = +el.value; const t = document.querySelector('.eye-cmp img.top'); if (t) t.style.opacity = el.value; },
  'eye-a': (el, ev) => { if (ev && ev.type !== 'change') return; state.eyeA = el.value; setSheetBody(eyeCmpHtml(), true); eyeHydrate(); },
  'eye-b': (el, ev) => { if (ev && ev.type !== 'change') return; state.eyeB = el.value; state.eyeA = null; setSheetBody(eyeCmpHtml(), true); eyeHydrate(); },
  'mt-on': el => { const d = day(el.dataset.k); if (el.checked) d.logOnly = true; else { delete d.logOnly; delete d.mins; } save(); bump(); render(); openDaySheet(el.dataset.k, true); },
  'mt-min': (el, ev) => { if (ev.type !== 'change') return; const d = day(el.dataset.k), v = Math.round(+el.value); if (v > 0) d.mins = Math.min(300, v); else delete d.mins; save(); bump(); render(); openDaySheet(el.dataset.k, true); },
  'eq-note': el => { DB.eqNote = DB.eqNote || {}; const v = el.value.trim(); if (v) DB.eqNote[el.dataset.eq] = v; else delete DB.eqNote[el.dataset.eq]; save(); }, // no re-render: typing
  'fx-wi': (el, ev) => { if (!state.fx) return; const v = parseFloat(el.value); if (v >= 0 && !wTooBig(v, unitFor(fxList()[state.fx.i]))) state.fx.w = r1(v); }, // no re-render here: it fires on blur, mid-tap on another button
  'gym-q': (el, ev) => { if (ev.type !== 'input') return; state.gymQ = el.value; const b = $('#gym-list'); if (b) b.innerHTML = gymListHtml(); },
  'eq-q': (el, ev) => { if (ev.type !== 'input') return; state.eqQ = el.value; renderEqList(); },
  'row-w': el => { const S = state.sheet; if (!S || !S.rows) return; const r = S.rows[+el.dataset.i]; if (!r) return; r.w = el.value; r.touched = true; if (+el.dataset.i === 0) { const p = $('#ss-prev'); if (p) p.innerHTML = nextPreview(); } },
  'wrow-w': el => { const S = state.sheet, r = S && S.wrows && S.wrows[+el.dataset.i]; if (r) r.w = el.value; },
  'wrow-r': el => { const S = state.sheet, r = S && S.wrows && S.wrows[+el.dataset.i]; if (r) r.r = el.value; },
  'tc-num': el => { const X = state.tc; if (!X) return; X.count = Math.max(0, Math.min(999, parseInt(el.value, 10) || 0)); const b = $('#tc-card .tc-ctl .end'); if (b) b.textContent = X.side === 'L' ? `왼쪽 끝 · 오른쪽으로 (${X.count}회)` : `종료 · ${X.side === 'R' ? `왼${X.cL}/오${X.count}` : `${X.count}회`} 기록`; },
  'row-r2': el => { const S = state.sheet, r = S && S.rows && S.rows[+el.dataset.i]; if (r) { r.r2 = el.value; r.rTouched = true; } },
  'row-r': el => { const S = state.sheet; if (!S || !S.rows) return; const r = S.rows[+el.dataset.i]; if (!r) return; r.r = el.value; r.rTouched = true; if (+el.dataset.i === 0) { const p = $('#ss-prev'); if (p) p.innerHTML = nextPreview(); } },
  'done-w': (el, ev) => { if (ev.type !== 'change') return; const x = findSet(el.dataset.id); if (!x) return; const w = Math.max(0, parseFloat(el.value) || 0); if (wTooBig(w, x.u)) { el.value = trimNum(x.w); return; } x.w = w; x.kg = r1(toKg(w, x.u) * 100) / 100; save(); render(); },
  'done-r': (el, ev) => { if (ev.type !== 'change') return; const x = findSet(el.dataset.id); if (!x) return; const r = parseInt(el.value, 10); if (r > 0 && r <= 300) { x.r = r; save(); render(); } },
  'check-bw': (el, ev) => { if (ev.type !== 'change') return; const d = day(state.date); const v = parseFloat(el.value); if (v > 0 && (v < 25 || v > 300)) { toast('체중을 다시 확인해 주세요 (kg)'); el.value = d.check.bw || ''; return; } d.check.bw = v > 0 ? v : null; save(); state.checkOpen = true; render(); },
  'check-sleep': (el, ev) => { if (ev.type !== 'change') return; const d = day(state.date); const v = parseFloat(el.value); d.check.sleep = v > 0 && v <= 24 ? v : null; save(); state.checkOpen = true; render(); },
  'fq': (el, ev) => { if (ev.type !== 'input') return; state.sheet.q = el.value; renderFoodList(); },
  'amt-q': el => { state.sheet.qty = parseFloat(el.value) || 0; $('#amt-prev').innerHTML = amountPreview(); },
  'tut-pf': el => {
    const k = el.dataset.k, v = parseFloat(el.value), ok = k === 'birth' ? v >= 1930 && v <= 2015 : v >= 120 && v <= 230;
    DB.settings.profile = Object.assign({}, DB.settings.profile, { [k]: ok ? v : null }); save();
  },
  'ce-infer': (el, ev) => {
    if (ev.type === 'change' && el.tagName === 'INPUT') return;
    const S = state.sheet; if (!S || S.kind !== 'ceq') return;
    if (el.id === 'ce-m') S.mTouched = true;
    const nm = `${$('#ce-brand').value} ${$('#ce-name').value}`;
    let t = inferType(nm, $('#ce-m').value);
    // the name decides the body part too ("바이킹 프레스" → 어깨), unless the user picked one
    if (t && !S.mTouched && TYPE_INFO[t] && TYPE_INFO[t].m && $('#ce-m').value !== TYPE_INFO[t].m) { $('#ce-m').value = TYPE_INFO[t].m; t = inferType(nm, TYPE_INFO[t].m); }
    if (!S.typeTouched && t) $('#ce-type').value = t;
    const ct = $('#ce-type').value, mp = musclePeekHtml(`${$('#ce-brand').value} ${$('#ce-name').value}`, ct === '__self' ? t : ct, $('#ce-m').value, false, null, S.reg);
    $('#ce-musc').innerHTML = mp || '<div class="small muted">이름을 넣으면 어느 부위를 쓰는지 그림으로 보여드려요.</div>';
    $('#ce-hint').innerHTML = (t ? `이름으로 <b>${esc(mName(TYPE_INFO[t] && TYPE_INFO[t].m || $('#ce-m').value))} · ${esc(t)}</b>(으)로 자동 분류했어요. ` : '자동 분류가 안 되면 직접 골라주세요. ') + '같은 패턴의 기구끼리 PR·진행 상황을 함께 비교해요.';
  },
  'ce-file': async el => {
    const f = el.files && el.files[0]; el.value = ''; if (!f) return;
    const S = state.sheet, msg = (t, busy) => { const o = $('#ce-ocr'); if (o) o.innerHTML = t; };
    msg('스티커 글자를 읽는 중… <span class="muted">처음엔 10–20초</span>');
    try {
      await loadTess();
      const url = URL.createObjectURL(f), img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; }); URL.revokeObjectURL(url);
      const worker = await Tesseract.createWorker(['kor', 'eng'], 1, { workerPath: 'tess/worker.min.js', corePath: 'tess/', langPath: 'tess', gzip: !isNative }); // the Android build stores the language files unpacked
      const { data } = await worker.recognize(ocrCanvas(img, 1800)); await worker.terminate();
      const reg = regionsFromSticker(data.text), keys = Object.keys(reg);
      if (!S || S.kind !== 'ceq') return;
      if (!keys.length) { msg('근육 이름을 못 찾았어요. 글자가 크게 나오게 다시 찍거나, 그림만 있는 스티커면 이름·부위를 직접 골라주세요.'); return; }
      S.reg = reg;
      // the body part with the most main muscles becomes the machine's 주 부위
      const score = {}; for (const [g, ks] of Object.entries(REG_GROUP)) score[g] = ks.reduce((a, k) => a + (reg[k] || 0), 0);
      const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] > 0 && MUSCLES.includes(top[0])) { $('#ce-m').value = top[0]; S.mTouched = true; }
      ON['ce-infer']($('#ce-name'), { type: 'input' });
      msg(`스티커에서 읽었어요: <b>${keys.filter(k => reg[k] >= 0.75).map(k => REGIONS[k]).join(' · ') || '–'}</b>${keys.some(k => reg[k] < 0.75) ? ` · 보조 ${keys.filter(k => reg[k] < 0.75).map(k => REGIONS[k]).join(' · ')}` : ''}. 틀리면 다시 찍거나 이름으로 고르세요.`);
    } catch (e) { msg('사진을 읽지 못했어요. 다시 시도해 주세요.'); }
  },
  'ce-type': (el, ev) => { if (state.sheet) state.sheet.typeTouched = true; ON['ce-infer']($('#ce-name'), { type: 'input' }); },
  'pf-birth': (el, ev) => { if (ev.type !== 'change') return; const v = parseInt(el.value, 10); DB.settings.profile = Object.assign({}, DB.settings.profile, { birth: v >= 1930 && v <= 2015 ? v : null }); save(); render(); },
  'pf-height': (el, ev) => { if (ev.type !== 'change') return; const v = parseFloat(el.value); DB.settings.profile = Object.assign({}, DB.settings.profile, { height: v >= 120 && v <= 230 ? v : null }); save(); render(); },
  'st-autorest': el => { DB.settings.autoRest = el.checked; save(); },
  'st-notify': el => { DB.settings.notify = el.checked; save(); if (!el.checked) cancelRestNotif(); },
  'ib-file': async (el, ev) => {
    if (ev && ev.type === 'input') return; // a file pick fires input and change: read the photo once, not twice
    const f = el.files && el.files[0]; if (!f) return;
    const data = await compressImage(f, 900, .72);
    if (!data) { toast(/heic|heif/i.test(f.type || f.name || '') ? 'HEIC 사진은 못 읽어요 — 결과지를 캡처해서 올리거나 카메라를 JPEG로 바꿔 주세요' : '사진을 읽지 못했어요'); return; }
    state.ibPhoto = data; const pv = $('#ib-pv'); if (pv) pv.innerHTML = `<img src="${data}" alt="">`;
    ocrInbody(f); el.value = ''; // the same photo can be picked again
  },
};

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) { ACT[el.dataset.act](el, ev); return; }
  const tip = ev.target.closest('[data-tip]');
  if (tip) showTip(tip); else hideTip();
});
document.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') { const t = ev.target.closest('[data-tip]'); if (t) showTip(t); } });
document.addEventListener('pointerout', ev => { if (ev.pointerType === 'mouse' && ev.target.closest('[data-tip]')) hideTip(); });
for (const type of ['input', 'change']) {
  document.addEventListener(type, ev => {
    // a value you typed over yourself no longer counts as an unverified photo reading
    if (type === 'input' && ev.target.classList && ev.target.classList.contains('ocrunsure')) { ev.target.classList.remove('ocrunsure'); if (state.ibUnsure) delete state.ibUnsure[ev.target.id]; }
    // inbody form: keep what's typed, so a redraw (a sync on returning to the app) doesn't wipe it
    if (ev.target.id && /^ib-(w|m|fk|fp|date|x-)/.test(ev.target.id)) (state.ibForm = state.ibForm || {})[ev.target.id] = ev.target.value;
    const el = ev.target.closest('[data-on]');
    if (el && ON[el.dataset.on]) ON[el.dataset.on](el, ev);
  });
}
document.addEventListener('toggle', ev => {
  const t = ev.target; if (!t.matches) return;
  if (t.matches('details.check')) { if (t.dataset.k === 'mus') state.musOpen = t.open; else state.checkOpen = t.open; }
  if (t.matches('details.more') && state.sheet) state.sheet.moreOpen = t.open;
  if (t.matches('details.mealplan')) state.mealOpen = t.open;
  if (t.matches('details.fold')) { state.fold = state.fold || {}; state.fold[t.dataset.fold] = t.open; }
}, true);
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') closeSheet();
  // Enter on a row's reps = tick that row
  if (ev.key === 'Enter' && state.sheet && state.sheet.kind === 'set' && ev.target.dataset && ev.target.dataset.on === 'row-r') { ev.preventDefault(); const b = $(`#sheet-body button[data-act="row-check"][data-i="${ev.target.dataset.i}"]`); if (b) b.click(); }
});
$('#import-file').addEventListener('change', ev => { const f = ev.target.files[0]; if (f) importData(f); ev.target.value = ''; });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (DB.timer.endAt && Date.now() >= DB.timer.endAt) { const late = Date.now() - DB.timer.endAt; DB.timer.endAt = null; save(); if (late < 60 * 1000) timerDone(); else if (late < 10 * 60 * 1000) toast(`휴식이 ${Math.round(late / 60000) || 1}분 전에 끝났어요`); } timerLoop(); if (state.date !== today() && state._lastToday && state._lastToday !== today() && state.date !== liveDay()) { if (state.sheet && state.sheet.kind === 'focus') { closeSheet(); toast('어제 운동은 끝난 걸로 했어요 — 오늘 기록으로 시작해요'); } state.date = today(); render(); } state._lastToday = today(); } });

/* sheet: swipe down on the grab bar/header to close */
(function swipeToClose() {
  const sh = $('#sheet'); let y0 = null;
  sh.addEventListener('touchstart', e => { if (e.target.closest('.sb')) { y0 = null; return; } y0 = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
  sh.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; sh.style.transform = ''; y0 = null; if (dy > 90) closeSheet(); });
})();
