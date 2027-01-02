/* 오운완 — 오늘 탭: plan, set table, workout mode, recommendation card, finish screen. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   7. VIEW — 운동
   ===================================================================== */
/* ---------- routines: reuse a past session as today's checklist ---------- */
function pastSessions(beforeKey, limit) {
  const byDate = {};
  for (const s of allSets()) { if (s.date >= beforeKey || isCardioSet(s)) continue; (byDate[s.date] = byDate[s.date] || []).push(s); }
  const out = [], seen = new Set();
  for (const k of Object.keys(byDate).sort().reverse()) {
    const eqs = []; for (const s of byDate[k]) if (!eqs.includes(s.eq)) eqs.push(s.eq);
    const sig = eqs.slice().sort().join('|');
    if (seen.has(sig)) continue; seen.add(sig);
    const mus = []; for (const s of byDate[k]) if (s.m && !mus.includes(s.m)) mus.push(s.m);
    out.push({ k, eqs, mus, n: byDate[k].length });
    if (out.length >= (limit || 8)) break;
  }
  return out;
}
function planHtml(k) {
  const d = dayRO(k), plan = d.plan;
  if (!plan || !plan.eqs || !plan.eqs.length) {
    return '';
  }
  const todays = d.sets || [];
  let doneN = 0;
  const rows = plan.eqs.map(id => {
    const e = eqById(id); if (!e) return '';
    const prev = prevSessionOfEq(id, k);
    const tg = plan.tg && plan.tg[id];
    const target = tg ? tgSets(tg) : prev ? prev.sets.length : 3;
    const did = todays.filter(s => s.eq === id).length;
    const done = did >= target; if (done) doneN++;
    const lastTxt = prev ? (isCardioSet(prev.sets[0]) ? fmtSetFull(prev.sets[0]) : setsTxt(prev.sets)) : '첫 기록';
    const sg = ssPair(k, id), ssCls = sg ? (sg[0] === id ? 'ss ss-a' : 'ss ss-b') : '';
    return `${sg && sg[0] === id ? '<div class="ss-lbl">슈퍼세트 · 번갈아 하기</div>' : ''}<div class="plan-row ${done ? 'done' : ''} ${ssCls}" data-act="open-set" data-eq="${esc(id)}">
      <span class="ck">${done ? '✓' : did ? did : ''}</span>
      <div class="main"><div class="nm">${esc(e.name)}</div><div class="meta">${(g => g ? `<b class="tgt">내 목표 ${esc(goalTxt(g))}${goalMet(k, id) ? ' ✓' : ''}</b> · ` : tg ? `<b class="tgt">목표 ${esc(tg)}</b> · ` : '')(goalOf(k, id))}지난번 ${esc(lastTxt)}</div></div>
      <span class="cnt num">${did}/${target}</span><button class="pr-more" data-act="plan-ex" data-eq="${esc(id)}" aria-label="바꾸기·슈퍼세트">⋯</button></div>`;
  }).join('');
  const src = plan.label ? esc(plan.label) : `${shortDate(plan.from)} 운동 기준`;
  if (doneN === plan.eqs.length && !state.planOpen) return `<button class="plandone" data-act="plan-open"><span class="ck">✓</span><span><b>계획 완료 ${doneN}/${plan.eqs.length}</b><span class="small muted" style="display:block">${src}</span></span><span class="small muted" style="margin-left:auto">펼치기 ▾</span></button>`;
  const gt = goalCountTxt(k);
  return `<div class="sec-h"><h2>${k === today() ? '오늘' : esc(dateLabel(k))} 계획</h2><span class="aside">${doneN}/${plan.eqs.length} 완료${gt ? ` · ${gt}` : ''} · ${src}</span></div>
    <section class="card plan">${rows}${!gt && !todays.length ? `<button class="linkbtn small" style="margin:6px 0 2px" data-act="goal-open" data-t="${k}">지난번 보고 목표 잡기 ›</button>` : ''}
      <div class="row" style="margin-top:8px">${plan.prog ? (() => { const P = PROGRAMS.find(x => x.id === plan.prog), dd = P && P.days.find(x => plan.label && plan.label.endsWith(x.t)); return `<button class="btn sm ghost" data-act="prog-open" data-p="${esc(plan.prog)}">ⓘ 포인트</button>${dd ? `<a class="btn sm ghost" href="${ytLink(dayQuery(P, dd))}" target="_blank" rel="noopener">▶ 영상</a>` : ''}`; })() : ''}<button class="btn sm ghost" data-act="routines-open">다른 루틴</button><button class="btn sm ghost" style="margin-left:auto" data-act="plan-clear">계획 지우기</button></div></section>`;
}
function openRoutineSheet() {
  const list = pastSessions(state.date, 8);
  openSheet('지난 운동 불러오기', '어떤 운동을 할까요?', list.length ? list.map(x => {
    const names = x.eqs.map(id => (eqById(id) || {}).name).filter(Boolean);
    return `<button class="routine-opt" data-act="routine-pick" data-k="${x.k}" data-first="${esc(x.eqs[0])}">
      <div class="row between"><b>${esc(dateLabel(x.k))}</b><span class="small muted">${x.eqs.length}종목 · ${x.n}세트</span></div>
      <div class="row" style="gap:4px;flex-wrap:wrap;margin:4px 0">${x.mus.map(mtag).join('')}</div>
      <div class="small muted">${esc(names.join(' · '))}</div></button>`;
  }).join('') : '<div class="empty">아직 기록된 운동이 없어요.</div>', { kind: 'routine' });
}

/* Korean particle by final consonant: jo('벤치프레스','이','가') → '벤치프레스가' (English/digits: treated by sound-less rule → second form) */
function jo(w, a, b) { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b); }
/* ---------- finishing a workout: summary, body map, feedback ---------- */
/* minutes actually spent: gaps between set timestamps, but a gap over 20 min (sets added hours or days later,
   or a long break) counts as one ~2.5-min set instead of the whole gap */
function activeSpan(ts) {
  if (ts.length < 2) return null;
  let m = 0; for (let i = 1; i < ts.length; i++) { const g = (ts[i] - ts[i - 1]) / 60000; m += g > 20 ? 2.5 : g; }
  return Math.round(m) + 2;
}
/* a run, ride or walk as four big numbers: time, distance, pace, heart rate (the kind of read-out a running app shows) */
/* several walks (or runs) on one day as one: total time and distance, overall pace, time-weighted heart rate */
function cardioMerge(L) {
  if (L.length === 1) return L[0];
  const mins = L.reduce((a, x) => a + (+x.mins || 0), 0), km = Math.round(L.reduce((a, x) => a + (+x.km || 0), 0) * 100) / 100;
  const hrL = L.filter(x => x.hr && x.mins), hm = hrL.reduce((a, x) => a + +x.mins, 0);
  const o = { sport: L[0].sport, type: L[0].type, mins, km: km || undefined, kcal: L.reduce((a, x) => a + (+x.kcal || 0), 0) || undefined, src: L.some(x => x.src === 'watch') ? 'watch' : L[0].src, n: L.length };
  if (hm) o.hr = [Math.round(hrL.reduce((a, x) => a + x.hr[0] * x.mins, 0) / hm), Math.max(...hrL.map(x => x.hr[1]))];
  return o;
}
const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const cardioLine = x => `${x.t ? hhmm(x.t) + ' ' : ''}${trimNum(x.mins)}분${x.km ? ` · ${trimNum(x.km)}km` : ''}${x.hr ? ` · ${x.hr[0]}bpm` : ''}`;
function cardioTilesHtml(s) {
  const m = +s.mins || 0, hh = Math.floor(m / 60), time = hh ? `${hh}:${String(Math.round(m % 60)).padStart(2, '0')}` : `${trimNum(m)}`, run = /러닝|걷기|등산/.test(s.sport || s.type || '');
  const t = [['시간', time, hh ? '' : '분'], ['거리', s.km ? trimNum(s.km) : '–', s.km ? 'km' : ''], run ? ['페이스', s.km >= 0.3 && m ? paceOf(s) : '–', s.km >= 0.3 ? '/km' : ''] : ['속도', s.km && m ? trimNum(r1(s.km / (m / 60))) : '–', s.km ? 'km/h' : ''], ['심박수', s.hr ? s.hr[0] : '–', s.hr ? 'bpm' : '']];
  return `<div class="ctiles">${t.map(([l, v, u]) => `<div><span>${l === '심박수' && s.hr ? '<i class="hrdot"></i>' : ''}${l}</span><b class="num">${v}<small>${u}</small></b></div>`).join('')}</div>${s.src ? `<div class="csrc">${s.n ? `${s.n}번 합계 · ` : ''}${s.src === 'watch' ? '갤럭시 워치' : '폰'} · 삼성 헬스에서 가져옴${s.kcal ? ` · ${fmtInt(s.kcal)}kcal` : ''}${s.hr ? ` · 최고 심박 ${s.hr[1]}` : ''}</div>` : ''}`;
}
function sessionReport(k) {
  const d = dayRO(k), sets = d.sets || [], str = sets.filter(s => !isCardioSet(s));
  const E = bodyEnergy(), ex = dayExercise(k, E.bw);
  const ts = str.map(s => s.t).filter(Boolean).sort((a, b) => a - b); // a run before lifting isn't lifting time
  const span = activeSpan(ts);
  // typed in → that; sets entered all at once (minutes apart they can't be) → ~2.5 min a set, marked as a guess
  const minsEst = !(d.mins > 0) && str.length >= 3 && (span == null || span < str.length * 1.2 || str.filter(s => s.tEst).length * 2 > str.length); // mostly added later: those carry made-up times
  const HSm = hrStats(k), mins0 = d.mins > 0 ? +d.mins : minsEst ? Math.round(str.length * 2.5) : span;
  const mins = !(d.mins > 0) && HSm && HSm.mins > (mins0 || 0) ? HSm.mins : mins0; // the watch saw the whole session
  const vol = str.reduce((a, s) => a + setKg(s) * (+s.r || 0), 0);
  const reg = {};
  for (const s of str) { const e = eqById(s.eq) || s; for (const [r, v] of Object.entries(regionsOf(e.name || s.name, s.type || e.type, s.m || e.m, s.grip))) reg[r] = (reg[r] || 0) + v; }
  const flags = prFlags(), prs = str.filter(s => flags.has(s.id));
  // each exercise vs. its previous session (best estimated 1RM)
  const byEq = {}; for (const s of str) (byEq[s.eq] = byEq[s.eq] || []).push(s);
  const cmp = Object.entries(byEq).map(([eq, list]) => {
    const prev = prevSessionOfEq(eq, k), best = Math.max(...list.map(setE1));
    const pb = prev ? Math.max(...prev.sets.map(setE1)) : null;
    const e = eqById(eq) || list[0], name = e.name, u = list[list.length - 1].u || 'kg';
    // in a deload week the light sets aren't a base to build on: aim from the last session before the deload ("복귀 후 목표")
    const DL = deloadWins().find(D => k >= D.from && k <= D.to), pre = DL ? prevSessionOfEq(eq, DL.from) : null; // the deload this day belongs to, past ones too
    hintRef = k; let next; try { next = DL ? (pre ? progressionHint(e, pre, u) : null) : progressionHint(e, { date: k, sets: list }, u); } finally { hintRef = null; } // a past day's report: measured from that day, not today
    const row = { eq, name, list, prev, next, u, pre };
    if (!pb || !best) return { ...row, st: 'new' };
    const pct = (best - pb) / pb;
    let st = pct >= 0.01 ? 'up' : pct <= -0.03 ? 'down' : 'same';
    // "lower" only when the same weight went for fewer reps (first set at it, 2+ fewer). A lighter weight chosen on
    // purpose — a deload week, a day marked 가볍게, or simply less on the bar — is 'light', not a fall.
    if (st === 'down') {
      const first = l => { const o = {}; for (const x of l.slice().sort((a, b) => (a.t || 0) - (b.t || 0))) { const kk = `${x.w}${x.u || 'kg'}`; if (o[kk] == null) o[kk] = +x.r || 0; } return o; };
      const a = first(list), b = first(prev.sets), common = Object.keys(a).filter(w => b[w] != null && parseFloat(w) > 0);
      const fell = common.some(w => a[w] <= b[w] - 2), lighter = Math.max(...list.map(setKg)) < Math.max(...prev.sets.map(setKg)) - 0.01;
      if (!fell) st = deloadOn(k) || ((dayRO(k).effort || {})[eq] === 'light') || lighter ? 'light' : 'same';
    }
    const order = st === 'down' ? orderShift(eq, k, prev.date) : null;
    return { ...row, st: order ? 'order' : st, pct, order };
  });
  // rest between sets of the same exercise, from the log times (only when logged live)
  const gaps = [];
  for (const list of Object.values(byEq)) { const t = list.map(s => s.t).filter(Boolean).sort((a, b) => a - b); for (let i = 1; i < t.length; i++) { const g = (t[i] - t[i - 1]) / 1000; if (g >= 20 && g <= 900) gaps.push(g); } }
  gaps.sort((a, b) => a - b);
  const rest = gaps.length >= 3 ? gaps[Math.floor(gaps.length / 2)] : null;
  const groups = STRENGTH_MUSCLES.filter(m => str.some(s => s.m === m));
  const [wa, wb] = weekRange(0, k), wk = muscleVolume(setsBetween(wa, wb));
  const wkCar = setsBetween(wa, wb).filter(isCardioSet).reduce((a, s) => a + (+s.mins || 0), 0);
  return { sets, str, mins, minsEst, vol, ex, reg, prs, cmp, groups, wk, wkCar, rest, car: sets.filter(isCardioSet) };
}
function finishHtml(k) {
  const R = sessionReport(k), d = dayRO(k), c = d.check || {};
  const max = Math.max(0, ...Object.values(R.reg));
  const ranked = Object.entries(R.reg).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]);
  const fb = [];
  if (R.str.length) {
    const wsR = workSets(R.str), dirG = R.groups.map(m => `${mName(m)} ${wsR.filter(s => s.m === m).length}`).join(' · '); // ramp-up sets out, like the weekly counts next to it
    const main = ranked.filter(([r, v]) => !ASSIST_REG.has(r) && v >= Math.max(1.5, ranked[0][1] * 0.5)).slice(0, 4).map(([r]) => REGIONS[r]);
    const also = ranked.filter(([r]) => !ASSIST_REG.has(r) && !main.includes(REGIONS[r])).slice(0, 4).map(([r]) => REGIONS[r]);
    const kind = (() => { const has = m => R.groups.includes(m); const up = ['가슴', '어깨', '팔', '등'].filter(has).length;
      if (has('다리') && up >= 2) return '전신'; if (has('다리')) return '하체'; if (has('가슴') && !has('등')) return '밀기(가슴·어깨·삼두)'; if (has('등') && !has('가슴')) return '당기기(등·이두)'; return '상체'; })();
    const assist = ranked.filter(([r]) => ASSIST_REG.has(r)).map(([r]) => REGIONS[r]);
    fb.push(['good', `오늘은 ${kind} 운동 · ${dirG}세트`, `가장 많이 쓴 곳은 ${jo(`${main.join(', ') || REGIONS[ranked[0][0]]}${also.length ? `, 같이 쓴 곳은 ${also.join(', ')}` : ''}`, '이에요', '예요')}.${assist.length ? ` ${assist.join('·')}도 협응근으로 같이 쓰였어요.` : ''}`]);
  }
  if (R.prs.length) fb.push(['good', `PR ${R.prs.length}개`, `${[...new Set(R.prs.map(s => (eqById(s.eq) || s).name))].slice(0, 3).join(', ')}에서 최고 기록을 넘었어요.`]);
  const up = R.cmp.filter(x => x.st === 'up'), dn = R.cmp.filter(x => x.st === 'down'), same = R.cmp.filter(x => x.st === 'same'), nw = R.cmp.filter(x => x.st === 'new');
  if (up.length + dn.length + same.length) {
    const lv = dn.length > up.length ? 'warn' : up.length ? 'good' : 'info';
    fb.push([lv, `지난번보다 ↑${up.length} · =${same.length} · ↓${dn.length}`, dn.length > up.length
      ? `${jo(dn.slice(0, 2).map(x => x.name).join(', '), '이', '가')} 지난번보다 낮았어요(추정 최대 기준). 하루 이틀은 흔한 일이에요. 2주 넘게 이어지면 잠·식사·볼륨을 점검하세요. 종목별 숫자는 아래에 있어요.`
      : up.length ? `${jo(up.slice(0, 2).map(x => x.name).join(', '), '이', '가')} 지난번보다 올랐어요(추정 최대 기준).`
      : '지난번과 비슷하게 했어요. 아래 종목별 "다음번"대로 한 칸씩 올려보세요.']);
  }
  if (nw.length) fb.push(['info', `처음 한 종목 ${nw.length}개`, `${nw.slice(0, 3).map(x => x.name).join(', ')} — 오늘 기록이 다음번 비교 기준이 돼요.`]);
  if (R.groups.length) {
    // this week so far (last 7 days) for the groups trained today
    const W = R.groups.map(m => { const v = R.wk.vol[m], [lo, hi] = volRange(m); return { m, v, lo, hi, st: v < lo ? 'low' : v > hi ? 'high' : 'ok' }; });
    const low = W.filter(x => x.st === 'low'), high = W.filter(x => x.st === 'high');
    fb.push([low.length ? 'info' : 'good', `최근 7일 누적 · ${W.map(x => `${mName(x.m)} ${r1(x.v)}`).join(' · ')}세트`,
      low.length ? `${low.map(x => `${jo(mName(x.m), '은', '는')} ${r1(x.lo - x.v)}세트`).join(', ')} 더 하면 효과적인 범위(근육당 주 ${low[0].lo}세트 이상)에 들어가요. 이번 주 남은 운동에서 나눠 채우면 돼요.`
        : high.length ? `${high.map(x => mName(x.m)).join(', ')} 볼륨이 높은 편이에요. 효과는 더 있지만 회복이 따라오는지 보세요.` : '오늘 한 부위들은 이번 주 효과적인 범위 안이에요.', 'Schoenfeld 2017 · Pelland 2024']);
  }
  if (R.rest != null && R.str.length >= 6) {
    const rr = Math.round(R.rest / 5) * 5, rs = rr >= 60 ? `${Math.floor(rr / 60)}분${rr % 60 ? ` ${rr % 60}초` : ''}` : `${rr}초`, big = R.str.some(s => ['스쿼트', '데드리프트', '벤치프레스', '레그 프레스', '로우', '숄더 프레스'].includes(s.type));
    if (R.rest < 75 && big && goalKey() !== 'health') fb.push(['info', `세트 사이 휴식 평균 ${rs}`, '휴식 길이 자체가 근육 성장에 주는 차이는 크지 않아요. 다만 스쿼트·벤치·로우처럼 무거운 종목은 짧게 쉬면 다음 세트 횟수가 떨어지니, 횟수가 많이 줄면 2분 정도 쉬어보세요.', 'ACSM 2026 · Singer 2024']);
    else if (R.rest > 240) fb.push(['info', `세트 사이 휴식 평균 ${rs}`, '충분히 쉬었어요. 시간이 부족한 날엔 보조 종목만 1–2분으로 줄여도 효과 차이는 작아요.', 'Singer 2024']);
  }
  if (R.mins && R.mins > 100 && R.str.length) fb.push(['info', `운동 시간 ${R.mins}분`, '세트 사이 휴식이 길었거나 종목이 많았어요. 시간이 부족하면 보조 종목을 줄이고 메인 종목에 집중하세요.']);
  const gk = goalKey();
  if (goalBase(gk) === 'cut' && R.str.length) fb.push(['info', `목표: ${GOALS[gk].l}`, '감량 중엔 무게를 지키는 게 근육 유지의 핵심이에요. 오늘 무게가 지난번만큼 나왔다면 잘 하고 있는 거예요.']);
  if ((gk === 'health' || goalBase(gk) === 'cut') && !R.car.length) fb.push(['info', '유산소 없음', '목표에 맞게 걷기·사이클을 20–30분 더하면 주 150분 권장량을 채우기 쉬워요.']);
  const carMin = R.car.reduce((a, s) => a + (+s.mins || 0), 0);
  if (carMin) { const wkCar = R.wkCar; fb.push([wkCar >= 150 ? 'good' : 'info', `유산소 ${trimNum(carMin)}분 · 최근 7일 ${trimNum(wkCar)}분`, wkCar >= 150 ? '건강 권장량(주 150–300분)을 채웠어요.' : `건강 권장량은 주 150–300분이에요. ${trimNum(150 - wkCar)}분 남았어요.`, 'WHO 2020']); }
  // the top of the sheet answers three things only, and only when there's something to say:
  // what stood out today, what to do next time, and one honest calorie number. The rest sits under 상세 분석.
  const lab = dayLabelMs(k), kindT = R.str.length ? `${lab && lab.length ? lab.map(mName).join('·') : (fb[0] ? fb[0][1].replace(/^오늘은 /, '').split(' · ')[0].replace(/ 운동$/, '') : '')} 운동` : '유산소';
  const head = R.str.length ? `${R.str.length}세트${R.mins ? ` · ${R.minsEst ? '약 ' : ''}${R.mins}분` : ''}${R.prs.length ? ` · PR ${R.prs.length}개` : ''}` : `${trimNum(carMin)}분`;
  const topOf = l => Math.max(...l.map(setKg));
  // each point: a short title that says what happened, and one line that says what it means
  const key = [];
  for (const nm of [...new Set(R.prs.map(s => (eqById(s.eq) || s).name))].slice(0, 2)) { const ps = R.prs.filter(s => (eqById(s.eq) || s).name === nm), best = ps.reduce((x, y) => setE1(y) > setE1(x) ? y : x, ps[0]);
    key.push(['pr', `${nm} 최고 기록`, `${fmtSetFull(best)} · 지금까지 최고 (추정 최대 기준)`]); }
  const bySets = R.cmp.slice().sort((a, b) => b.list.length - a.list.length), mainEx = new Set(bySets.slice(0, 3).map(x => x.eq));
  for (const x of bySets) { if (key.length >= 3) break; if (!x.prev || R.prs.some(s => s.eq === x.eq)) continue;
    const a = topOf(x.prev.sets), b = topOf(x.list), u = x.u;
    if (b > a + 0.01) key.push(['good', `${x.name} 무게 올림`, `${trimNum(r1(fromKg(a, u)))} → ${trimNum(r1(fromKg(b, u)))}${u} · 지난번 ${shortDate(x.prev.date)}보다 무거웠어요`]);
    else if (x.st === 'down' && mainEx.has(x.eq) && x.list.length >= 3) key.push(['warn', `${x.name} 지난번보다 낮음`, `추정 최대 ${Math.abs(Math.round(x.pct * 100))}% ↓ · 하루 이틀은 흔해요. 2주 넘게 이어지면 잠·식사를 점검하세요`]); }
  const firsts = R.cmp.filter(x => x.st === 'new');
  if (key.length < 3 && firsts.length && firsts.length === R.cmp.length) key.push(['info', `처음 한 종목 ${firsts.length}개`, '오늘 기록이 다음번 비교 기준이 돼요']);
  const lowV = R.groups.map(m => { const v = R.wk.vol[m], [lo] = volRange(m); return { m, v, lo }; }).filter(x => x.v < x.lo - 2);
  if (key.length < 3 && lowV.length) key.push(['info', `이번 주 ${lowV.map(x => mName(x.m)).join('·')} ${r1(lowV[0].lo - lowV[0].v)}세트 부족`, `근육당 주 ${lowV[0].lo}세트 이상이 효과적인 범위예요. 남은 운동에서 나눠 채우면 돼요`]);
  if (key.length < 3 && R.rest != null && R.str.length >= 6 && (R.rest > 240 || R.rest < 60)) key.push(['info', `세트 사이 평균 ${Math.round(R.rest / 60 * 10) / 10}분`, R.rest > 240 ? '평소보다 길게 쉬었어요. 시간이 부족하면 보조 종목만 줄이세요' : '평소보다 짧게 쉬었어요. 무거운 종목은 횟수가 줄면 2분쯤 쉬어보세요']);
  if (!key.length && R.str.length) key.push(['info', '지난번과 비슷하게 마무리', '아래 목표대로 한 칸씩 올려보세요']);
  // next time: only exercises whose numbers change (up, or reps to aim for), weight first
  const pri = x => x.next.kind === 'up' || x.next.next ? 0 : x.next.kind === 'hold' ? 1 : 2;
  const sameAsToday = x => { const top = x.list.reduce((a, s) => setKg(s) > setKg(a) ? s : a, x.list[0]); return !x.next.next && Math.abs((+x.next.w || 0) - (+top.w || 0)) < 0.01 && +x.next.r === +top.r; };
  const nexts = R.cmp.filter(x => x.next && x.next.kind !== 'goal' && (x.pre || !sameAsToday(x))).sort((a, b) => pri(a) - pri(b)).slice(0, 4);
  // one line under each target: today's reps and what moves the weight (the bold number already says what to do)
  const workOf = x => { const t = topOf(x.list); return x.list.filter(s => Math.abs(setKg(s) - t) < 0.01); };
  const perSet = x => (x.next.kind === 'reps' || x.next.kind === 'hold') && !x.next.next && +x.next.r <= Math.max(...workOf(x).map(s => +s.r));
  const nextTxt = x => `${sgTxt(x.next, x.u, eqById(x.eq) || x.list[0])}${perSet(x) ? '씩' : ''}`;
  const nextWhy = x => x.pre ? `디로딩 전 ${shortDate(x.pre.date)} ${x.pre.sets.map(s => fmtSetFull(s)).slice(0, 3).join(', ')} 기준 — 복귀하면 여기서 다시` : nextWhy0(x);
  const nextWhy0 = x => { const e = eqById(x.eq) || x.list[0], wk = workOf(x), reps = (wk.length >= 2 ? wk : x.list).map(s => +s.r), rr = reps.join('·'), [, hi] = repRange(e, reps.filter(Boolean));
    if (perSet(x)) return `오늘 ${trimNum(r1(fromKg(topOf(x.list), x.u)))}${x.u} ${rr}회 · 모든 세트 ${x.next.r}회부터 맞추기, ${hi}회가 되면 무게 올림`;
    return x.next.next ? `오늘 ${rr}회 · 더 어려운 동작으로` : x.next.kind === 'up' ? `오늘 ${rr}회 · 범위 끝이라 무게를 올려요` : x.next.kind === 'hold' ? `오늘 ${rr}회 · 세트끼리 횟수를 고르게` : `오늘 ${rr}회 · 모든 세트 ${x.next.r > hi ? hi + 2 : hi}회면 ${+x.next.w > 0 ? (isAssist(e) ? '보조를 줄여요' : '무게 올림') : '더 어렵게'}`; };
  const FK_ICON = { pr: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/>', good: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>', warn: '<path d="M3 7l6 6 4-4 8 8M15 17h6v-6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>' };
  const fkIcon = lv => `<svg class="fki ${lv}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${FK_ICON[lv] || FK_ICON.info}</svg>`;
  const exN = new Set(R.str.map(s => s.eq)).size;
  const stats = R.str.length ? [[`${R.str.length}`, '세트'], [R.mins ? `${R.minsEst ? '<small>약</small>' : ''}${R.mins}<small>분</small>` : '–', '운동 시간'], R.prs.length ? [`${R.prs.length}`, '개인 기록'] : null, [`${exN}`, '종목']].filter(Boolean) : [[`${trimNum(carMin)}<small>분</small>`, '유산소']];
  const [n0, ...nRest] = nexts, e0 = n0 && (eqById(n0.eq) || n0.list[0]);
  const hsTop = hrStats(k);
  const peek = [ranked.length ? '부위별 자극' : '', R.cmp.length ? '종목별 기록 비교' : '', fb.length ? `분석 ${fb.length}가지` : '', hsTop ? '심박' : ''].filter(Boolean).join(' · ');
  const topHtml = `<div class="fin-head"><div class="fin-kind">${esc(kindT)}</div><div class="fin-stats">${stats.map(([v, l]) => `<div><b class="num">${v}</b><span>${l}</span></div>`).join('')}</div></div>
    ${ranked.length ? `<div class="bodymaps fin-maps fin-maps-top">${bodySvg('front', R.reg, max, '앞')}${bodySvg('back', R.reg, max, '뒤')}</div>
      <div class="fin-rank">${ranked.slice(0, 5).map(([r, v], i) => `<span><b>${i + 1}</b> ${REGIONS[r]}</span>`).join('')}</div>` : ''}
    ${(V => V ? `<div class="fin-verdict ${V.lv}"><div class="fv-k">오늘 평가</div><div class="fv-h">${esc(V.head)}</div>${V.lines.map(([t, a, b]) => `<div class="fv-l ${t}"><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</div>`).join('')}${V.next ? `<div class="fv-n">다음 → ${esc(V.next)}</div>` : ''}</div>` : '')(sessionVerdict(k))}
    ${(() => { const mp = R.prs.filter(x => meaningfulPR(x.eq, k)); if (!mp.length) return '';
      const top = mp.map(x => { let old = null; for (const y of allSets()) if (y.eq === x.eq && y.date < k && !isCardioSet(y) && better(y, old)) old = y; return { x, old, pct: old ? setE1(x) / Math.max(1, setE1(old)) - 1 : 0 }; }).sort((p, q) => q.pct - p.pct)[0];
      state.prBanner = state.prBanner && state.prBanner.k === k ? state.prBanner : { eq: top.x.eq, k, id: top.x.id, at: 0, text: `${(eqById(top.x.eq) || top.x).name} ${fmtSetFull(top.x)}`, was: top.old ? fmtSetFull(top.old) : '' };
      return `<div class="fin-pr"><div><span>오늘의 PR${mp.length > 1 ? ` · 외 ${mp.length - 1}개` : ''}</span><b>${esc((eqById(top.x.eq) || top.x).name)} ${esc(fmtSetFull(top.x))}</b>${top.old ? `<i>전 최고 ${esc(fmtSetFull(top.old))}${top.pct > 0 ? ` · +${Math.round(top.pct * 100)}%` : ''}</i>` : ''}</div><button class="btn sm" data-act="pr-share">PR 카드</button></div>`; })()}
    ${key.length ? `<div class="fin-sec">오늘의 핵심</div><div class="fin-key">${key.map(([lv, t, sub]) => `<div class="fk ${lv}">${fkIcon(lv)}<div><b>${esc(t)}</b><span>${esc(sub)}</span></div></div>`).join('')}</div>` : ''}
    ${n0 ? `<div class="fin-sec">${n0.pre ? '복귀 후 목표 · 이번 주는 가볍게' : '다음 운동 목표'}</div>
      <div class="fin-goal"><div class="fg-nm">${esc(n0.name)}</div><div class="fg-v num">${esc(nextTxt(n0))}</div><div class="fg-why">${esc(nextWhy(n0))}</div></div>
      ${nRest.length ? `<div class="fin-next">${nRest.map(x => `<div class="fn"><span>${esc(x.name)}</span><b class="num">${esc(nextTxt(x))}</b></div>`).join('')}</div>` : ''}` : ''}
    ${R.str.length || carMin ? kcalLineHtml(k) : ''}
    ${R.str.length && hcOn() && !hsTop ? `<div id="watch-session" data-k="${k}" style="margin-top:6px"><div class="small muted">워치 심박 불러오는 중…</div></div>` : ''}`;
  const detail = `${(hs => hs ? `<div class="watchcard" style="margin-top:10px"><div><span>평균 심박</span><b>${hs.avgHr}</b></div><div><span>최고 심박</span><b>${hs.maxHr}</b></div><div><span>측정</span><b>${hs.mins}분</b></div></div>` : '')(hrStats(k))}
    ${ranked.length ? `<div class="sec-h" style="margin-top:12px"><h2 style="font-size: 15px">부위별 자극 (세트 환산)</h2><span class="aside">주로 1 · 같이 0.25–0.5</span></div>
      <div class="fin-rank">${ranked.slice(0, 8).map(([r, v], i) => `<span><b>${i + 1}</b> ${REGIONS[r]} <i>${r1(v)}</i></span>`).join('')}</div>` : ''}
    ${R.cmp.length ? `<div class="sec-h" style="margin-top:12px"><h2 style="font-size: 15px">종목별</h2><span class="aside">오늘 · 지난번 · 다음번</span></div>
      ${R.cmp.map(x => { const txt = l => { const w = l.map(s => fmtSetW(s)), same = w.every(v => v === w[0]); return same ? `${w[0]} × ${l.map(s => s.r).join('·')}` : l.map(s => fmtSetFull(s)).join(' / '); };
        const tag = x.st === 'light' ? `<span class="status info">가볍게 · 무게 낮춤</span>` : x.st === 'up' ? `<span class="status good">↑ 추정 최대 +${Math.round(x.pct * 100) || 1}%</span>` : x.st === 'order' ? `<span class="status info">↓ ${Math.round(x.pct * 100)}% · 순서 ${x.order.from}→${x.order.to}번째</span>` : x.st === 'down' ? `<span class="status warn">↓ 추정 최대 ${Math.round(x.pct * 100)}%</span>` : x.st === 'same' ? '<span class="status info">= 비슷</span>' : '<span class="status info">첫 기록</span>';
        return `<div class="fin-ex"><div class="nm">${esc(x.name)} ${tag}</div>
          <div class="d">오늘 ${esc(txt(x.list))}${x.prev ? `<br><span class="muted">지난번 ${esc(txt(x.prev.sets))} · ${esc(shortDate(x.prev.date))}</span>` : ''}</div>
          ${x.next ? `<div class="nx">${x.pre ? '복귀 후' : '다음번'} <b class="num">${esc(sgTxt(x.next, x.u, eqById(x.eq) || x.list[0]))}</b> — ${esc(x.next.why.replace(/^지난번/, '오늘').replace('(지난번 ', '(오늘 '))}</div>` : ''}</div>`; }).join('')}` : ''}
    ${fb.length ? `<div class="sec-h" style="margin-top:12px"><h2 style="font-size: 15px">분석</h2></div>
      ${fb.map(([lv, t, dd, src]) => `<div class="mixtip"><b><span class="status ${lv}">${ICON[lv]}</span> ${esc(t)}</b><div class="d">${esc(dd)}</div>${src ? `<div class="src">근거: ${esc(src)}</div>` : ''}</div>`).join('')}` : ''}`;
  return `${topHtml}
    <details class="fold fin-more"${state.finOpen ? ' open' : ''}><summary><span class="fm-t">상세 운동 분석<i>${esc(peek)}</i></span><span class="fm-c"></span></summary>${detail}</details>
    ${R.str.length ? `<div class="grid2" style="margin-top:10px"><button class="btn primary" data-act="share-img" data-k="${k}" data-story="1">인스타 스토리로</button><button class="btn" data-act="share-img" data-k="${k}">${isNative ? '이미지 저장' : '이미지로 공유'}</button></div>` : ''}
    <div class="sec-h" style="margin-top:12px"><h2 style="font-size: 15px">오늘 컨디션</h2><span class="aside">디로딩 판단에 쓰여요${c.joint ? ' · 관절 불편 있음' : ''}</span></div>
    <div class="scale">${[1, 2, 3, 4, 5].map(n => `<button class="${c.cond === n ? 'on' : ''}" data-act="fin-cond" data-v="${n}">${n}</button>`).join('')}</div>
    <div class="note" style="margin-top:4px">1 = 매우 힘듦 · 5 = 아주 좋음</div>
    ${k === today() ? `<div class="sec-h" style="margin-top:12px"><h2 style="font-size: 15px">다음 운동</h2></div>${recCardHtml(k)}` : ''}
    ${(() => { const days = Object.keys(DB.days).filter(trainedDay).length, lb = DB.settings.lastBackup, since = lb ? daysBetween(lb, today()) : null;
      const ios = iosBrowser(), due = ios ? days >= 3 && (since == null || since >= 7) : days >= 12 && (since == null || since >= 30);
      return due ? `<div class="infobox" style="margin-top:12px"><div class="k">백업</div>기록이 ${days}일치 쌓였어요${lb ? ` (마지막 백업 ${since}일 전)` : ''}. ${ios ? 'Safari에서 쓰고 있어서 7일 동안 안 열면 기록이 지워질 수 있어요. 홈 화면에 추가해서 쓰고, 백업 코드도 저장해 두세요.' : '기록은 이 브라우저에만 있어서 폰을 바꾸거나 인터넷 기록을 지우면 사라질 수 있어요.'}<button class="btn sm block" style="margin-top:8px" data-act="export">백업 코드 저장하기</button></div>` : ''; })()}
    ${k === state.date && d.fin ? `<div class="grid2" style="margin-top:14px"><button class="btn" data-act="day-resume">이어서 하기</button><button class="btn primary" data-act="sheet-close">완료</button></div>` : `<button class="btn primary block" style="margin-top:14px" data-act="sheet-close">닫기</button>`}`;
}
/* the body heat map drawn straight onto a canvas (same shapes as the on-screen map) */
function drawBody(g, view, vals, max, x, y, sc, col) {
  g.save(); g.translate(x, y); g.scale(sc, sc); g.translate(-30, 0);
  g.lineJoin = 'round';
  const sil = new Path2D(SIL); g.fillStyle = col('--bg2'); g.strokeStyle = col('--line2'); g.lineWidth = 1; g.fill(sil); g.stroke(sil);
  const poly = (pts, key) => { const v = vals[key] || 0, f = heatColor(max ? v / max : 0); g.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = f || col('--card2'); g.fill(); g.lineWidth = 0.8; g.strokeStyle = f ? 'rgba(80,10,10,.35)' : col('--line2'); g.stroke(); };
  const parts = view === 'front' ? BODY_FRONT : BODY_BACK;
  for (const [k, list] of Object.entries(parts)) for (const pts of list) poly(pts, k);
  g.save(); g.translate(200, 0); g.scale(-1, 1); for (const [k, list] of Object.entries(parts)) for (const pts of list) poly(pts, k); g.restore();
  if (view === 'front') for (const [k, list] of Object.entries(BODY_FRONT_CENTER)) for (const pts of list) poly(pts, k);
  g.beginPath(); g.ellipse(100, 29, 14, 18, 0, 0, Math.PI * 2); g.fillStyle = col('--card2'); g.fill(); g.strokeStyle = col('--line2'); g.lineWidth = 1; g.stroke();
  g.restore();
}
/* a picture of the day's workout to send to friends (Hevy/Strong-style share card) */
function shareImage(k, story) {
  // story = 1080×1920 (Instagram story size): the share sheet's Instagram → 스토리 takes it full-screen
  const R = sessionReport(k), W = 1080, pad = story ? 96 : 72, mapH = Object.keys(R.reg).length ? 560 : 0, rows = R.cmp.slice(0, story ? (mapH ? 6 : 8) : 9), body = 520 + mapH + rows.length * 96 + 40, H = story ? 1920 : body + 80;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue(n).trim() || '#111';
  const bg = col('--bg'), ink = col('--ink'), ink3 = col('--ink3'), hi = col('--hi'), mark = col('--mark'), line = col('--line');
  const F = (w, sz) => `${w} ${sz}px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  if (story) { g.translate(0, Math.max(160, (H - body) / 2 - 60)); }
  g.fillStyle = ink; g.font = F(800, 56); g.fillText('오운', pad, 120); const ow = g.measureText('오운').width; g.fillStyle = mark; g.fillText('완', pad + ow, 120);
  g.fillStyle = ink3; g.font = F(600, 34); g.textAlign = 'right'; g.fillText(`${+k.slice(5, 7)}월 ${+k.slice(8, 10)}일 (${'일월화수목금토'[new Date(k + 'T00:00').getDay()]})`, W - pad, 116); g.textAlign = 'left';
  const kind = R.groups.map(mName).join(' · ');
  g.fillStyle = hi; g.font = F(800, 64); g.fillText(kind || '오늘의 운동', pad, 230);
  const tiles = [[R.mins ? `${R.minsEst ? '약 ' : ''}${R.mins}분` : '–', '운동 시간'], [`${R.str.length}`, '세트'], [R.vol ? fmtInt(R.vol) : '–', '볼륨 kg'], [`${R.prs.length}`, '최고 기록']];
  const tw = (W - pad * 2) / 4;
  tiles.forEach(([v, l], i) => { const x = pad + tw * i; g.fillStyle = ink3; g.font = F(600, 28); g.fillText(l, x, 310); g.fillStyle = ink; g.font = F(800, 56); g.fillText(v, x, 380); });
  g.strokeStyle = line; g.lineWidth = 3; g.beginPath(); g.moveTo(pad, 430); g.lineTo(W - pad, 430); g.stroke();
  if (mapH) { const mx = Math.max(0, ...Object.values(R.reg)), sc = 1.45, bw = 140 * sc, gap = 70, x0 = (W - bw * 2 - gap) / 2; drawBody(g, 'front', R.reg, mx, x0, 470, sc, col); drawBody(g, 'back', R.reg, mx, x0 + bw + gap, 470, sc, col); }
  let y = 500 + mapH;
  for (const x of rows) {
    const w = x.list.map(s => fmtSetW(s)), same = w.every(v => v === w[0]);
    const txt = same ? `${w[0]} × ${x.list.map(s => s.r).join('·')}` : x.list.map(s => fmtSetFull(s)).join(' / ');
    g.fillStyle = ink; g.font = F(700, 38); let nm = x.name; while (g.measureText(nm).width > W - pad * 2 - 140 && nm.length > 4) nm = nm.slice(0, -2) + '…'; g.fillText(nm, pad, y);
    if (x.st === 'up') { g.fillStyle = hi; g.font = F(800, 32); g.textAlign = 'right'; g.fillText(`↑ ${Math.round(x.pct * 100) || 1}%`, W - pad, y); g.textAlign = 'left'; }
    g.fillStyle = ink3; g.font = F(500, 32); let t = txt; while (g.measureText(t).width > W - pad * 2 && t.length > 6) t = t.slice(0, -2) + '…'; g.fillText(t, pad, y + 44);
    y += 96;
  }
  if (R.cmp.length > rows.length) { g.fillStyle = ink3; g.font = F(500, 30); g.fillText(`외 ${R.cmp.length - rows.length}종목`, pad, y); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = ink3; g.font = F(500, story ? 30 : 26); g.textAlign = story ? 'center' : 'right'; g.fillText('ounwan-log.vercel.app', story ? W / 2 : W - pad, H - (story ? 140 : 48)); g.textAlign = 'left';
  const name0 = `오운완_${k}${story ? '_story' : ''}.png`;
  if (isNative) { if (story) shareCanvas(c, name0, true); else saveCanvas(c, name0); return; } // the app's web view has no web share / downloads
  // made synchronously (toDataURL, not toBlob) so the share still counts as part of the tap — iPhone Safari refuses it otherwise
  const bin = atob(c.toDataURL('image/png').split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const blob = new Blob([u8], { type: 'image/png' }), name = `오운완_${k}${story ? '_story' : ''}.png`;
  try {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); if (story) toast('공유 창에서 Instagram → 스토리를 고르세요'); return; }
  } catch (e) {}
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('이미지를 저장했어요');
}
/* end of a workout: one required tap (condition), two optional ones (soreness, joints) and how hard each exercise felt.
   These are what tell a planned light day from a bad one, and fatigue from fine — the deload call leans on them. */
/* the session judged against the lifter's own history, the way a coach would: how much vs. a usual day for the same
   muscles, whether the last sets went to (near) failure, and the same weight compared with last time — not generic tips */
function sessionVerdict(k) {
  const d = dayRO(k), str = workSets((d.sets || []).filter(s => !isCardioSet(s)));
  if (str.length < 3) return null;
  const ef = d.effort || {}, deload = deloadOn(k), lines = [];
  // 1) volume vs. a usual day for each main group (direct sets, past 8 weeks, days with 3+ sets for it)
  const cnt = {}; for (const s of str) cnt[s.m] = (cnt[s.m] || 0) + 1;
  const groups = Object.entries(cnt).filter(([m, c]) => c >= 3 && m !== '코어').map(([m]) => m);
  const vs = groups.map(m => {
    const past = []; for (let i = 1; i <= 56; i++) { const k2 = addDays(k, -i), n = workSets((dayRO(k2).sets || []).filter(x => x.m === m && !isCardioSet(x))).length; if (n >= 3) past.push(n); }
    if (past.length < 2) return null; past.sort((a, b) => a - b);
    return { m, n: cnt[m], usual: past[Math.floor(past.length / 2)] };
  }).filter(Boolean);
  const ratio = vs.length ? vs.reduce((a, x) => a + x.n, 0) / vs.reduce((a, x) => a + x.usual, 0) : null;
  const light = deload || (ratio != null && ratio <= 0.65);
  // 2) sets that went near failure: at one weight, reps fell 3+ below that weight's first set (or to ≤5 from 8+)
  const byEq = {}; for (const s of str) (byEq[s.eq] = byEq[s.eq] || []).push(s);
  const grind = [], same = [];
  for (const [eq, list] of Object.entries(byEq)) {
    const ord = list.slice().sort((a, b) => (a.t || 0) - (b.t || 0)), nm = (eqById(eq) || list[0]).name, byW = {};
    for (const s of ord) (byW[`${s.w}${s.u || 'kg'}`] = byW[`${s.w}${s.u || 'kg'}`] || []).push(s);
    for (const [w, ws] of Object.entries(byW)) { const f = +ws[0].r || 0, lo = Math.min(...ws.map(x => +x.r || 0)); if (ws.length >= 2 && f >= 6 && (f - lo >= 3 || (f >= 8 && lo <= 5))) grind.push({ nm, w, f, lo }); }
    // 3) same weight as last time: first set at the heaviest weight both sessions used
    const prev = prevSessionOfEq(eq, k); if (!prev || ef[eq] === 'light') continue;
    const pw = {}; for (const x of prev.sets.slice().sort((a, b) => (a.t || 0) - (b.t || 0))) { const key = `${x.w}${x.u || 'kg'}`; if (pw[key] == null) pw[key] = +x.r || 0; }
    const common = Object.keys(byW).filter(w => pw[w] != null && parseFloat(w) > 0).sort((a, b) => parseFloat(b) - parseFloat(a))[0];
    if (common) { const now = +byW[common][0].r || 0, was = pw[common]; same.push({ nm, w: common, now, was, d: now - was, prev: prev.date }); }
  }
  // headline
  const fl = prFlags(), prE = [...new Set(str.filter(x => fl.has(x.id) && meaningfulPR(x.eq, k)).map(x => (eqById(x.eq) || x).name))], prN = prE.slice(0, 2).join(', ');
  const up = same.filter(x => x.d >= 1), dn = same.filter(x => x.d <= -2);
  let lv, head;
  const heavyDeload = deload && ratio != null && ratio > 0.65;
  if (heavyDeload) { lv = 'warn'; head = grind.length ? '디로딩 주간인데 평소처럼, 한계까지 했어요' : '디로딩 주간인데 평소만큼 했어요'; }
  else if (light) {
    lv = grind.length ? 'warn' : 'good';
    head = grind.length ? '볼륨은 줄였는데, 강도는 평소대로였어요' : deload ? '디로딩답게 잘 했어요' : '가볍게 잘 마쳤어요';
  } else if (dn.length >= 2) { lv = 'warn'; head = '같은 무게에서 횟수가 줄었어요'; }
  else if (ratio != null && ratio >= 1.3) { lv = 'info'; head = '평소보다 훨씬 많이 했어요'; }
  else if (prN) { lv = 'good'; head = `최고 기록이 나온 날이에요 — ${prN}`; }
  else if (up.length && !dn.length) { lv = 'good'; head = '지난번보다 강해졌어요'; }
  else { lv = 'good'; head = '평소 수준으로 잘 했어요'; }
  if (vs.length) lines.push(['vol', vs.map(x => `${mName(x.m)} ${x.n}세트 · 평소 ${x.usual}세트`).join(' / ') + (ratio != null ? ` — 평소의 ${Math.round(ratio * 100)}%` : ''), deload ? (ratio != null && ratio <= 0.65 ? '세트는 디로딩 기준(평소의 절반 안팎)에 맞아요.' : '디로딩 주간인데 세트가 평소의 2/3를 넘어요. 다음엔 절반 정도로.') : light ? '평소보다 적게 한 날이에요.' : ratio >= 1.3 ? '한 부위를 평소보다 많이 했어요. 이런 날이 몰리면 피로가 쌓여요.' : '']);
  if (grind.length) lines.push(['grind', `한계 근처까지 간 세트: ${grind.slice(0, 2).map(g => `${g.nm} ${trimNum(parseFloat(g.w))}${g.w.replace(/[\d.]/g, '')} ${g.f}→${g.lo}회`).join(', ')}`, deload ? '디로딩 땐 세트마다 2–3회 남기고 끝내야 피로가 풀려요. 횟수가 크게 빠지기 전에 멈추세요.' : '마지막 세트에서 횟수가 크게 빠졌어요. 자극은 충분했고, 매 세트를 이렇게 하면 회복이 늦어져요.']);
  if (same.length) lines.push(['same', '같은 무게, 지난번과 비교', same.slice(0, 4).map(x => `${x.nm} ${trimNum(parseFloat(x.w))}${x.w.replace(/[\d.]/g, '')} 첫 세트 ${x.was}→${x.now}회${x.d >= 1 ? ' ↑' : x.d <= -2 ? ' ↓' : ''}`).join(' · ')]);
  const markedLightButGrind = grind.filter(g => Object.entries(byEq).some(([eq, l]) => ef[eq] === 'light' && (eqById(eq) || l[0]).name === g.nm));
  if (markedLightButGrind.length) lines.push(['note', '"가볍게"로 고른 운동인데 한계까지 갔어요', '다음엔 "보통"이나 "한계까지"로 골라주세요. 그래야 무게 하락 판정이 정확해요.']);
  const next = heavyDeload ? `남은 디로딩 날엔 세트를 평소의 절반으로${grind.length ? ', 2–3회 남기고 끝내기' : ''}` : deload ? (grind.length ? '남은 디로딩 날엔 같은 무게로 2–3회 남기고 끝내기' : '이대로 이번 주 마무리') : light && !grind.length ? '' : dn.length >= 2 ? '잠·컨디션 체크하고, 다음에도 줄면 그 부위 세트를 줄이기' : up.length ? `${up[0].nm} 다음엔 같은 무게로 한 개 더, 또는 무게 올리기` : '';
  return { lv, head, lines, next };
}
function finCheckHtml(k) {
  const d = dayRO(k), c = d.check || {}, ef = d.effort || {};
  const eqs = []; for (const s of (d.sets || [])) if (!isCardioSet(s) && !eqs.some(x => x.eq === s.eq)) eqs.push({ eq: s.eq, name: s.name });
  const pick = (act, opts, cur, extra = '') => `<div class="fc-opts">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}"${extra}>${l}</button>`).join('')}</div>`;
  return `<div class="fc-q"><div class="fc-h">오늘 컨디션</div>
      <div class="scale fc-scale">${[1, 2, 3, 4, 5].map(n => `<button class="${c.cond === n ? 'on' : ''}" data-act="fc-set" data-f="cond" data-v="${n}">${n}</button>`).join('')}</div>
      <div class="note">1 = 매우 힘듦 · 3 = 보통 · 5 = 아주 좋음</div></div>
    <div class="fc-q"><div class="fc-h">근육통</div>${pick('fc-set" data-f="sore', [[1, '없음'], [3, '조금'], [5, '심함']], c.sore)}</div>
    <div class="fc-q"><div class="fc-h">관절 불편 (어깨·팔꿈치·무릎·허리)</div>${pick('fc-set" data-f="joint', [[0, '없음'], [1, '있었음']], c.joint ? 1 : c.joint === 0 ? 0 : null)}</div>
    ${eqs.length ? `<div class="fc-q"><div class="fc-h">운동별로 어땠나요? <span class="small muted">선택 · 무게 하락 판정이 정확해져요</span></div>
      ${eqs.map(x => `<div class="fc-ex"><span>${esc(x.name)}</span>${pick('fc-eff', [['light', '가볍게'], ['normal', '보통'], ['max', '한계까지']], ef[x.eq], ` data-eq="${esc(x.eq)}"`)}</div>`).join('')}</div>` : ''}
    <div class="note" style="margin-top:10px">고르면 앱이 가볍게 한 날과 힘이 빠진 날을 구분해요. 안 골라도 돼요.</div>
    <div class="grid2" style="margin-top:10px"><button class="btn" data-act="fc-done">건너뛰기</button><button class="btn primary" data-act="fc-done">${c.cond ? '저장하고 결과 보기' : '결과 보기'}</button></div>`;
}
function openFinCheck(k) { openSheet('운동 끝', '오늘 어땠나요?', finCheckHtml(k), { kind: 'fincheck', k }); }
function openFinish(k) { state.sheet = { kind: 'finish', k }; openSheet(k === today() ? '오늘 운동 마무리' : dateLabel(k), '수고했어요', finishHtml(k), state.sheet); fillWatch(); }
function viewWorkout() {
  { const ae = dlAutoEnd(); if (ae) setTimeout(() => toast(`${shortDate(ae)} 운동이 평소 양으로 돌아와서 디로딩을 끝낸 걸로 봤어요`), 300); }
  const k = state.date, d = dayRO(k), S = DB.settings;
  const c = d.check || {};
  const checkVal = (c.cond || c.sleep || c.sore || c.bw) ? [c.cond ? `컨디션 ${c.cond}` : '', c.sleep ? `수면 ${trimNum(c.sleep)}h` : '', c.sore ? `근육통 ${c.sore}` : '', c.bw ? `${trimNum(c.bw)}kg` : ''].filter(Boolean).join(' · ') : '기록 안 함';
  const mus = musclesOfDay(k);
  const scale = (field, val) => `<div class="scale">${[1, 2, 3, 4, 5].map(n => `<button class="${val === n ? 'on' : ''}" data-act="check" data-f="${field}" data-v="${n}">${n}</button>`).join('')}</div>`;
  const sets = d.sets || [];
  const hasPlan = !!(d.plan && d.plan.eqs && d.plan.eqs.length);
  const firstTime = !allSets().length && !hasPlan;
  const PN = progNow(k), P0 = PN && !PN.stale ? PN.P0 : null; // a routine that isn't being followed steps back (see progNow)
  const nextDay = P0 && P0.days[progDay(P0, PN.next)];

  let h = installHint();
  if (k === today() && hcOn()) h += '<div id="watch-morning"></div>';

  if (state.upd && k === today()) h += `<section class="card updcard"><div class="row between" style="gap:10px"><div><b>새 버전 ${esc(state.upd.name)}</b><div class="small muted">앱 안에서 바로 받아 설치해요</div></div><button class="btn sm primary" style="flex:0 0 auto" data-act="app-update">${state.updBusy ? esc(state.updBusy) : '업데이트'}</button></div></section>`;
  // deload switch, right where the workout is: on → what it means; suggested → highlighted; otherwise a quiet chip
  if (k === today() && allSets().length) {
    const D = DB.settings.deload;
    if (deloadOn(k)) h += `<section class="card dlbar on"><div><b>디로딩 주간 · ${shortDate(D.to)}까지</b><div class="small">세트는 평소 절반, 세트마다 2–3회 남기기</div></div><button class="btn sm" data-act="dl-stop" data-q="1">끝내기</button></section>`;
    // the big button only for a real call (deload, or one part to cut back) — not for a "지켜보는 중" note, and never in the two weeks after a deload
    else { const dl = deloadAnalysis(), afterDl = deloadWins().some(D => D.to < k && daysBetween(D.to, k) <= 14), sug = !afterDl && (dl.level === 'bad' || (dl.surge && dl.surge.length && /만 줄이기$/.test(dl.title)));
      h += sug ? `<section class="card dlbar sug"><div><b>${esc(dl.title)}</b><div class="small">피곤하면 이번 주를 디로딩 주간으로 해보세요</div></div><button class="btn sm primary" data-act="dl-start" data-q="1">디로딩 시작</button></section>`
        : `<div class="dlchip"><button class="linkbtn" data-act="dl-start" data-q="1">디로딩 주간 시작</button></div>`; }
  }
  // 1) today's workout + the main action
  if (isLive(k) && !d.fin && fxList().length) h += /* a session past midnight is still today's */ `<button class="btn primary block fxbtn" data-act="focus-open">▶ 운동 모드 — 한 종목씩 크게</button>`;
  h += `<div class="sec-h" style="${installHint() ? '' : 'margin-top:6px'}"><h2>${k === today() ? '오늘의 운동' : esc(dateLabel(k)) + ' 운동'}</h2><span class="aside">${sets.length ? (sets.some(s => !isCardioSet(s)) ? `${sets.filter(s => !isCardioSet(s)).length}세트` : `유산소 ${trimNum(sets.reduce((a, s) => a + (+s.mins || 0), 0))}분`) : ''}<span id="wk-elapsed">${elapsedTxt(k)}</span></span></div>
  ${sets.length && d.fin ? `<section class="card fincard"><div class="row between" style="gap:10px"><div><b>✓ ${k === today() ? '오늘' : ''} 운동 완료</b><div class="small muted">${(() => { const R = sessionReport(k); return [R.mins ? `${R.minsEst ? '약 ' : ''}${R.mins}분` : '', `${R.str.length}세트`, R.car.length ? `유산소 ${trimNum(R.car.reduce((a, s) => a + (+s.mins || 0), 0))}분` : ''].filter(Boolean).join(' · '); })()}</div></div>
      <button class="btn sm primary" data-act="fin-open">요약·피드백</button></div>
      <button class="linkbtn" style="margin-top:6px" data-act="day-resume">↺ 이어서 하기 (마무리 취소)</button></section>`
    : ''}
  ${P0 && !hasPlan && !sets.length ? `<section class="card nextcard"><div class="row between" style="gap:10px">
      <div style="min-width:0"><div class="small muted">진행 중 · ${esc(P0.name)}</div><div style="font-weight:800;font-size: 16px">오늘은 ${esc(nextDay.t)}</div>
      <div class="small muted" style="margin-top:2px">${new Set(nextDay.ex.map(x => x[0])).size}종목 · ${esc([...new Set(nextDay.ex.map(([id]) => (eqById(id) || {}).name).filter(Boolean))].slice(0, 3).join(', '))}…</div></div>
      <button class="btn primary" data-act="prog-start" data-p="${P0.id}" data-d="${progDay(P0, PN.next)}">시작</button></div>${levelHtml(P0)}</section>` : ''}
  ${!liftedDay(k) && !hasPlan && k === today() ? recCardHtml(k) : ''}
  ${PN && PN.stale && !hasPlan && !sets.length && k === today() ? `<div class="small muted" style="margin:6px 2px 0">최근 운동이 ${esc(PN.P0.name)} 루틴 순서와 달라서 내 순서대로 추천했어요. <button class="linkbtn" data-act="prog-start" data-p="${PN.P0.id}" data-d="${progDay(PN.P0, PN.next)}">루틴 이어하기 · ${esc(PN.P0.days[progDay(PN.P0, PN.next)].t)}</button></div>` : ''}
  <div class="cta-row two ${sets.length && d.fin ? 'hidden' : ''}">
    <button class="btn ${!sets.length && !hasPlan && k === today() ? '' : 'primary'} big" data-act="picker-open"><span style="font-size: 20px;line-height:1">+</span> ${!sets.length && !hasPlan && k === today() ? '직접 고르기' : '운동 추가'}</button>
    <button class="btn big" data-act="routines-open"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg> 루틴</button>
  </div>`;
  h += planHtml(k);
  if (sets.length) {
    const order = [], groups = {};
    for (const s of sets) { if (!groups[s.eq]) { groups[s.eq] = []; order.push(s.eq); } groups[s.eq].push(s); }
    const flags = prFlags();
    const fix = state.fix && Date.now() - state.fix.at < 5 * 60 * 1000 ? state.fix : null;
    // the exercise in progress = the one you opened, else the one you logged last
    const lastSet = sets.reduce((a, x) => (!a || (x.t || 0) >= (a.t || 0) ? x : a), null);
    const activeEq = state.openEq === '-' ? null : state.openEq && groupsHas(sets, state.openEq) ? state.openEq : lastSet && lastSet.eq;
    h += '<div class="eqsheet">';
    for (const id of order) {
      const g = groups[id], f = g[0], e = eqById(id) || { name: f.name, brand: f.brand, m: f.m };
      const cardio = isCardioSet(f);
      const vol = g.reduce((a, s) => a + setKg(s) * (+s.r || 0), 0);
      if (id !== activeEq) {
        h += `<div class="card group compact" data-act="eq-expand" data-eq="${esc(id)}">
          <div class="gh">${exIcon(e)}<div style="flex:1;min-width:0"><div class="t">${esc(e.name)}${g.some(s => flags.has(s.id)) ? ' <b class="prb">PR</b>' : ''}</div>
            <div class="sl">${cardio ? esc(g.map(fmtSetFull).join(', ')) : esc(setsLine(g))}</div></div>
            <div class="r">${cardio ? `${trimNum(g.reduce((a, s) => a + (+s.mins || 0), 0))}분` : `${g.length}세트`}</div></div></div>`;
        continue;
      }
      h += `<div class="card group">
        <div class="gh" data-act="eq-expand" data-eq="${esc(id)}">
          ${exIcon(e)}<div style="flex:1;min-width:0"><div class="t">${esc(e.name)}</div><div class="sl">${esc(/^(프리웨이트|내 기구|맨몸|케이블|모름)$/.test(e.brand || '') ? mName(f.m) : `${e.brand || ''} · ${mName(f.m)}`)}</div></div>
          <div class="r">${cardio ? `${trimNum(g.reduce((a, s) => a + (+s.mins || 0), 0))}분` : `${g.length}세트${vol ? `<br>${fmtInt(vol)}kg` : ''}`}</div>
        </div>
        ${cardio && g.length > 1 ? Object.values(g.reduce((o, x) => ((o[x.sport || ''] = o[x.sport || ''] || []).push(x), o), {})).map(L => `<div class="csum"><b>${esc(L[0].sport || e.name)} 합계${L.length > 1 ? ` · ${L.length}번` : ''}</b>${cardioTilesHtml(cardioMerge(L))}</div>`).join('') : ''}
        ${g.map((s, i) => `<div class="setrow" ${cardio ? '' : `data-act="set-edit" data-eq="${esc(id)}" data-id="${esc(s.id)}"`}>
            <span class="n">${i + 1}</span>
            <span class="w">${esc(cardio && s.src ? `${s.sport || e.name} ${cardioLine(s)}` : fmtSetFull(s))}${flags.has(s.id) ? '<span class="prb">PR</span>' : ''}${s.rir != null ? ` <span class="small muted">RIR ${s.rir === 4 ? '4+' : s.rir}</span>` : ''}</span>
            <span class="e"></span>
            <button class="x" data-act="set-del" data-id="${esc(s.id)}" aria-label="세트 삭제">×</button>
          </div>${cardio && g.length === 1 ? cardioTilesHtml(s) : ''}${fix && fix.id === s.id ? fixStrip(s) : ''}`).join('')}
        ${cardio ? `<button class="btn sm block addmore" data-act="open-set" data-eq="${esc(id)}">+ 기록 추가</button>`
          : `<div class="quickrow"><button class="btn primary" data-act="set-quick" data-eq="${esc(id)}">✓ 세트 끝 <span class="qs">${esc(fmtSetFull(g[g.length - 1]))}</span></button><button class="btn" data-act="open-set" data-eq="${esc(id)}">다르게</button></div>`}
      </div>`;
    }
    h += '</div>';
    if (!d.fin && sets.some(s => !isCardioSet(s))) h += `<button class="btn block finbtn" data-act="day-finish">✓ ${isLive(k) ? '오늘' : '이날'} 운동 마무리하기</button>`;
  }

  if (liftedDay(k) && k === today()) h += `<div class="sec-h"><h2>다음 운동</h2></div>` + recCardHtml(k);

  // 2) rest timer
  // rest timer: one quiet row, presets open on tap (it runs by itself after each set anyway)
  h += `<section class="card timercard slim"><div class="row between"><div><div class="small muted">세트 사이 휴식</div><div class="tlabel num">${fmtSec(S.rest)}</div></div>
      <div class="row" style="gap:6px"><button class="btn sm" data-act="timer-presets">바꾸기</button><button class="btn primary sm" data-act="timer-start" data-s="${S.rest}">시작</button></div></div>
    ${state.timerPresets ? `<div class="presets">${[45, 60, 90, 120, 150, 180, 240].map(s => `<button class="chip ${s === S.rest ? 'on' : ''}" data-act="rest-default" data-s="${s}">${fmtSec(s)}</button>`).join('')}</div>` : ''}
  </section>`;
  if (DB.settings.tcUsed || state.voicePresets) { const v = tcVoice(); h += `<section class="card timercard slim" id="voice-card"><div class="row between"><div><div class="small muted">페이스메이커 (숫자 세기) 목소리</div><div class="tlabel" style="font-size:20px">${esc(v.l)}</div></div>
      <div class="row" style="gap:6px"><button class="btn sm" data-act="voice-presets">바꾸기</button><button class="btn sm" data-act="voice-try">듣기</button></div></div>
    ${state.voicePresets ? `<div class="presets">${TC_VOICES.map(x => `<button class="chip ${x.id === v.id ? 'on' : ''}" data-act="tc-voice" data-v="${x.id}">${esc(x.l)}</button>`).join('')}</div>` : ''}</section>`; }

  // 3) optional extras
  h += `<div style="margin-top:22px"></div>
  <details class="check" ${state.checkOpen ? 'open' : ''}>
    <summary>컨디션 체크<span class="val">${esc(checkVal)}</span></summary>
    <div class="body">
      <div class="flabel">전반적 컨디션</div>${scale('cond', c.cond)}<div class="scale-lbl"><span>최악</span><span>최상</span></div>
      <div class="flabel">근육통</div>${scale('sore', c.sore)}<div class="scale-lbl"><span>없음</span><span>심함</span></div>
      <div class="grid2">
        <div><div class="flabel">지난밤 수면 (시간)</div>
        <input type="number" inputmode="decimal" step="0.5" min="0" max="16" placeholder="예: 6.5" value="${c.sleep != null ? c.sleep : ''}" data-on="check-sleep"></div>
        <div><div class="flabel">아침 체중 (kg)</div>
        <input type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="${latestBodyweight() || '예: 72.4'}" value="${c.bw != null ? c.bw : ''}" data-on="check-bw"></div>
      </div>
    </div>
  </details>
  <details class="check" style="margin-top:8px" ${state.musOpen ? 'open' : ''} data-k="mus">
    <summary>부위만 체크<span class="val">${mus.all.length ? esc(mus.all.join(' · ')) : '–'}</span></summary>
    <div class="body">
    <div class="chips">${STRENGTH_MUSCLES.concat(['유산소', '전신']).map(m => {
      const on = mus.all.includes(m), auto = mus.auto.has(m);
      return `<button class="chip ${on ? 'done' : ''} ${auto ? 'auto' : ''}" data-act="done-toggle" data-m="${esc(m)}">${on ? '✓ ' : ''}${esc(mName(m))}</button>`;
    }).join('')}</div></div>
  </details>`;
  return h;
}

const groupsHas = (sets, eq) => sets.some(s => s.eq === eq);
/* right after "세트 끝": confirm how many reps it really was, one tap */
function fixStrip(s) {
  const r = +s.r, opts = [];
  for (let x = Math.max(1, r - 3); x <= r + 2; x++) opts.push(x);
  return `<div class="fixstrip"><div class="q">몇 개 했어요? <span class="muted">쉬는 동안 맞춰주세요</span></div>
    <div class="fx-r">${opts.map(x => `<button class="${x === r ? 'on' : ''}" data-act="fix-r" data-id="${esc(s.id)}" data-r="${x}">${x}</button>`).join('')}</div>
    <div class="row" style="gap:6px;margin-top:6px"><span class="small muted">무게</span>
      <button class="btn sm" data-act="fix-w" data-id="${esc(s.id)}" data-d="-1">−</button><b class="num">${trimNum(s.w)}${s.u}</b><button class="btn sm" data-act="fix-w" data-id="${esc(s.id)}" data-d="1">+</button>
      <button class="btn sm primary" style="margin-left:auto" data-act="fix-ok">맞아요</button></div></div>`;
}

/* ---------- routines: my saved routines + well-known programs ---------- */
const tgSets = t => String(t).split('+').reduce((a, part) => { part = part.trim(); return a + (/^\d+\/\d+\/\d+/.test(part) ? 3 : parseInt(part, 10) || 0); }, 0) || 3;
/* ---------- workout mode: one exercise at a time, big buttons, rest timer in the same screen ---------- */
/* ---------- today only: swap an exercise, pair two into a superset (plan.ss = [[a, b], ...]) ---------- */
/* exercises done together from the set table (super set = 2, giant set = 3+): day.gs = [[a, b, c], ...].
   A set on one moves straight to the next with no rest; the rest comes after the last one of the round. */
function prBannerHtml(e) {
  const b = state.prBanner; if (!b || b.eq !== e.id || b.k !== state.date || Date.now() - b.at > 20 * 60000) return '';
  return `<div class="prban"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>
    <div><b>새 최고 기록</b><span>${esc(b.text)}${b.was ? ` · 전 최고 ${esc(b.was)}` : ''}</span></div><button class="btn sm" data-act="pr-share">공유</button><button class="x" data-act="pr-x" aria-label="닫기">×</button></div>`;
}
/* canvases for sharing (1080×1920 story) */
function cvBase(H) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = H || 1920; const g = c.getContext('2d');
  const cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue(n).trim() || '#111';
  const C = { bg: col('--bg'), ink: col('--ink'), ink3: col('--ink3'), hi: col('--hi'), mark: col('--mark'), line: col('--line'), card: col('--card') };
  const F = (w, sz) => `${w} ${sz}px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
  g.fillStyle = C.bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = C.ink; g.font = F(800, 56); g.fillText('오운', 96, 200); const ow = g.measureText('오운').width; g.fillStyle = C.mark; g.fillText('완', 96 + ow, 200);
  g.fillStyle = C.ink3; g.font = F(500, 30); g.textAlign = 'center'; g.fillText('ounwan-log.vercel.app', 540, 1780); g.textAlign = 'left';
  return { c, g, C, F, col };
}
function prCardCanvas(b) {
  const { c, g, C, F } = cvBase(), s = findSet(b.id) || allSets().find(x => x.id === b.id), e = eqById(b.eq) || {};
  g.translate(0, 260);
  g.fillStyle = C.ink3; g.font = F(600, 40); g.fillText(`${+b.k.slice(5, 7)}월 ${+b.k.slice(8, 10)}일 · 새 최고 기록`, 96, 520);
  g.fillStyle = C.ink; g.font = F(800, 72); let nm = e.name || ''; while (g.measureText(nm).width > 888 && nm.length > 4) nm = nm.slice(0, -2) + '…'; g.fillText(nm, 96, 640);
  g.fillStyle = C.hi; g.font = F(800, 150); g.fillText(s ? fmtSetFull(s) : b.text, 96, 850);
  if (b.was) { g.fillStyle = C.ink3; g.font = F(600, 44); g.fillText(`전 최고 ${b.was}`, 96, 950); }
  if (s) { let old = null; for (const x of allSets()) if (x.eq === s.eq && x.date < b.k && !isCardioSet(x) && better(x, old)) old = x;
    if (old) { const pct = Math.round((setE1(s) / Math.max(1, setE1(old)) - 1) * 100); if (pct > 0) { g.fillStyle = C.mark; g.font = F(800, 64); g.fillText(`추정 최대 +${pct}%`, 96, 1080); } } }
  return c;
}
function recapCanvas(R, i) {
  const { c, g, C, F, col } = cvBase(), W = 1080, pad = 96;
  // keep each card's content in the middle of the story frame
  if (i === 0) g.translate(0, R.best ? 200 : 300); else if (i === 2) g.translate(0, Math.max(120, 420 - Math.min(7, R.prs.length) * 50)); else g.translate(0, 60);
  g.fillStyle = C.ink3; g.font = F(700, 44); g.fillText(`${R.y}년 ${R.m}월의 오운완`, pad, 300);
  if (i === 0) {
    g.fillStyle = C.ink; g.font = F(800, 220); g.fillText(`${R.nDays}`, pad, 560); const w0 = g.measureText(`${R.nDays}`).width; g.font = F(700, 64); g.fillText('일 운동', pad + w0 + 20, 560);
    const T = [[fmtInt(R.nSets), '세트'], [`${r1(R.vol / 1000)}톤`, '들어 올린 무게'], [`${R.prs.length}`, '최고 기록'], [`${R.streak}일`, '최장 연속']];
    if (R.runKm) T[3] = [`${trimNum(R.runKm)}km`, '러닝'];
    T.forEach(([v, l], j) => { const x = pad + (j % 2) * 444, y = 720 + Math.floor(j / 2) * 230; g.fillStyle = C.ink3; g.font = F(600, 36); g.fillText(l, x, y); g.fillStyle = C.ink; g.font = F(800, 92); g.fillText(v, x, y + 100); });
    if (R.best) { g.fillStyle = C.ink3; g.font = F(600, 36); g.fillText('이달의 기록', pad, 1260); g.fillStyle = C.hi; g.font = F(800, 60); let t = `${R.best.name} ${fmtSetFull(R.best.s)}`; while (g.measureText(t).width > W - pad * 2 && t.length > 6) t = t.slice(0, -2) + '…'; g.fillText(t, pad, 1340);
      if (R.best.pct > 0) { g.fillStyle = C.mark; g.font = F(700, 44); g.fillText(`전 최고보다 +${Math.round(R.best.pct * 100)}%`, pad, 1410); } }
  } else if (i === 1) {
    g.fillStyle = C.ink; g.font = F(800, 80); g.fillText('많이 쓴 부위', pad, 440);
    const mx = Math.max(0, ...Object.values(R.reg)), sc = 2.6, bw = 140 * sc, gap = 40, x0 = (W - bw * 2 - gap) / 2;
    drawBody(g, 'front', R.reg, mx, x0, 540, sc, col); drawBody(g, 'back', R.reg, mx, x0 + bw + gap, 540, sc, col);
    if (R.topPart) { g.fillStyle = C.hi; g.font = F(800, 56); g.textAlign = 'center'; g.fillText(`${mName(R.topPart[0])} ${R.topPart[1]}세트로 제일 꾸준히`, W / 2, 1640); g.textAlign = 'left'; }
  } else {
    g.fillStyle = C.ink; g.font = F(800, 80); g.fillText('이달의 최고 기록', pad, 440);
    const L = [...R.prs].map(s => { let old = null; for (const x of allSets()) if (x.eq === s.eq && x.date < s.date && !isCardioSet(x) && better(x, old)) old = x; return { s, pct: old ? setE1(s) / Math.max(1, setE1(old)) - 1 : 0 }; })
      .sort((p, q) => q.pct - p.pct).filter((x, j, A) => A.findIndex(y => y.s.eq === x.s.eq) === j).slice(0, 7);
    let y = 580;
    if (!L.length) { g.fillStyle = C.ink3; g.font = F(600, 44); g.fillText('이번 달은 기록을 다지는 달이었어요', pad, y); }
    for (const x of L) { const nm = (eqById(x.s.eq) || x.s).name; g.fillStyle = C.ink; g.font = F(700, 46); let t = nm; while (g.measureText(t).width > 620 && t.length > 4) t = t.slice(0, -2) + '…'; g.fillText(t, pad, y);
      g.fillStyle = C.ink3; g.font = F(500, 38); g.fillText(fmtSetFull(x.s), pad, y + 56); if (x.pct > 0) { g.fillStyle = C.hi; g.font = F(800, 46); g.textAlign = 'right'; g.fillText(`+${Math.round(x.pct * 100)}%`, W - pad, y + 20); g.textAlign = 'left'; } y += 150; }
  }
  return c;
}
function recapStripHtml(ym) {
  const R = monthRecap(ym); if (R.nDays < 2) return '';
  const T = [
    ['최고 갱신', R.best ? `${R.best.name}` : '–', R.best && R.best.pct > 0 ? `+${Math.round(R.best.pct * 100)}%` : `${R.prs.length}개`],
    ['볼륨 최고인 날', R.maxDay ? shortDate(R.maxDay[0]) : '–', R.maxDay ? `${r1(R.maxDay[1] / 1000)}톤` : ''],
    ['제일 꾸준한 부위', R.topPart ? mName(R.topPart[0]) : '–', R.topPart ? `${R.topPart[1]}세트` : ''],
    R.runKm ? ['러닝', `${trimNum(R.runKm)}km`, ''] : ['최장 연속', `${R.streak}일`, '']];
  return `<section class="card recap"><div class="rc-h"><b>${R.m}월 결산</b><span>${R.nDays}일 · ${fmtInt(R.nSets)}세트 · ${r1(R.vol / 1000)}톤</span><button class="btn sm" data-act="recap-open" data-ym="${R.ym}">공유 카드</button></div>
    <div class="rc-grid">${T.map(([l, v, s]) => `<div><span>${l}</span><b>${esc(v)}</b>${s ? `<i>${esc(s)}</i>` : ''}</div>`).join('')}</div></section>`;
}
function openRecap(ym) {
  const R = monthRecap(ym), imgs = [0, 1, 2].map(i => recapCanvas(R, i).toDataURL('image/jpeg', 0.85));
  openSheet(`${R.m}월 결산`, '스토리 카드 3장', `<div class="rc-imgs">${imgs.map((u, i) => `<figure><img src="${u}" alt="${R.m}월 결산 ${i + 1}"><button class="btn sm block" data-act="recap-share" data-ym="${ym}" data-i="${i}">${i + 1}번 공유</button></figure>`).join('')}</div>
    <div class="small muted" style="margin-top:8px">공유 → Instagram → 스토리를 고르면 꽉 찬 화면으로 올라가요.</div>`, { kind: 'recap' });
}
/* share codes: paste-in sheet */
function openCodeSheet(k) {
  state.codeIn = null;
  openSheet(k === 'G' ? '헬스장 기구 받기' : '루틴 코드 받기', '받은 코드 붙여넣기', `<textarea id="code-in" rows="4" placeholder="카톡으로 받은 글을 통째로 붙여넣으세요 (OUNWAN-…)" style="width:100%"></textarea>
    <button class="btn primary block" style="margin-top:8px" data-act="code-read">읽기</button><div id="code-out" style="margin-top:10px"></div>`, { kind: 'code' });
}
function codePreviewHtml(R) {
  const eq = R.data.eq || [], key = e => norm(`${e.name}${e.brand || ''}`), have = eq.filter(d => allEq().some(e => key(e) === key(d))).length;
  if (R.kind === 'G') return `<div class="infobox"><b>기구 ${eq.length}개</b><div class="small">${esc(eq.slice(0, 6).map(e => e.name).join(', '))}${eq.length > 6 ? ' …' : ''}</div><div class="small muted">새로 추가 ${eq.length - have}개 · 이미 있는 ${have}개는 그대로</div></div>
    <button class="btn primary block" style="margin-top:8px" data-act="code-apply">기구 추가</button>${(R.data.gym || []).length ? `<button class="btn block" style="margin-top:6px" data-act="code-apply" data-gym="1">기구 추가 + 헬스장 체크 목록도 받기</button>` : ''}`;
  const names = (R.data.l || []).map(([id, tg]) => { const d = eq.find(x => x.id === id), e = eqById(id); return `${(d || e || {}).name || '?'}${tg ? ` ${tg}` : ''}`; });
  return `<div class="infobox"><b>${esc(R.data.n || '받은 루틴')}</b><div class="small" style="margin-top:4px;line-height:1.6">${names.map(esc).join('<br>')}</div>${eq.length ? `<div class="small muted" style="margin-top:4px">보낸 사람이 직접 추가한 기구 ${eq.length}개 포함 (새로 ${eq.length - have}개)</div>` : ''}</div>
    <div class="grid2" style="margin-top:8px"><button class="btn" data-act="code-apply" data-save="1">내 루틴에 저장</button><button class="btn primary" data-act="code-apply" data-start="1" data-save="1">저장하고 시작</button></div>`;
}
/* picker: what I've used, grouped by movement; machines used once long ago fold away */
function mineGroupedHtml(mine) {
  const D = eqDays(), t = today(), month = t.slice(0, 7), U = eqUse();
  const stale = e => !e.fav && !(DB.fav || []).includes(e.id) && (D[e.id] ? D[e.id].size : 0) <= 1 && (U[e.id] ? daysBetween(U[e.id].last, t) > 30 : !e.custom ? true : false);
  const live = mine.filter(e => !stale(e)), old = mine.filter(stale);
  const byT = {}; for (const e of live) (byT[typeOfEq(e)] = byT[typeOfEq(e)] || []).push(e);
  const monthSets = id => allSets().filter(s => s.eq === id && s.date.startsWith(month)).length;
  const groups = Object.entries(byT).sort((a, b) => byUse(a[1][0], b[1][0]));
  state.eqOpen = state.eqOpen || {};
  const lim = state.eqOpen['mine'] ? Infinity : 6;
  let h = `<div class="eqgroup-h">최근에 한 운동<span>${live.length}</span></div>`;
  for (const [T, L] of groups.slice(0, lim)) {
    if (L.length === 1) { h += eqRow(L[0]); continue; }
    const k = 'g' + T, open = state.eqOpen[k], n = L.reduce((a, e) => a + monthSets(e.id), 0);
    h += `<button class="eqfam" data-act="eq-more" data-k="${esc(k)}"><b>${esc(tLabel(T))} 계열</b><span>기구 ${L.length}개${n ? ` · 이번 달 ${n}세트` : ''}</span><i>${open ? '접기' : '펼치기'}</i></button>`;
    h += open ? L.map(eqRow).join('') : eqRow(L[0]);
  }
  if (groups.length > lim) h += `<button class="btn sm ghost block" style="margin-bottom:6px" data-act="eq-more" data-k="mine">${groups.length - lim}개 더 보기</button>`;
  if (old.length) h += state.eqOpen['old'] ? `<div class="eqgroup-h">한 번 쓰고 한 달 넘게 안 쓴 기구<span>${old.length}</span></div>` + old.map(eqRow).join('')
    : `<button class="btn sm ghost block" style="margin:4px 0 8px" data-act="eq-more" data-k="old">한 번 쓰고 안 쓰는 기구 ${old.length}개 보기</button>`;
  return h;
}
function gsOf(k, id) { const g = dayRO(k).gs; return g ? g.find(x => x.includes(id)) || null : null; }
function gsLeft(k, id) { const done = (dayRO(k).sets || []).filter(s => s.eq === id).length; return ((state.gsN || {})[id] || targetFor(id).n) - done; }
function gsBarHtml(k, e) {
  const g = gsOf(k, e.id);
  if (!g) return `<button class="gs-add" data-act="gs-add"><b>+ 슈퍼세트 (다른 운동 같이하기)</b><span>2~3개 운동을 쉬지 않고 번갈아</span></button>`;
  const nm = id => (eqById(id) || eqOrRecord(id) || {}).name || '';
  const kind = g.length >= 3 ? '자이언트 세트' : '슈퍼세트';
  return `<div class="gs-bar"><div class="gs-h"><b>${kind}</b><span>${g.length}개 번갈아 · 마지막 뒤에만 휴식</span><button class="linkbtn" data-act="gs-off">풀기</button></div>
    <div class="gs-chips">${g.map((id, i) => { const done = (dayRO(k).sets || []).filter(s => s.eq === id).length;
      return `<button class="${id === e.id ? 'on' : ''}" data-act="gs-go" data-eq="${esc(id)}"><i>${i + 1}</i>${esc(nm(id))}<small>${done}세트</small></button>`; }).join('')}
      ${g.length < 5 ? '<button class="gs-plus" data-act="gs-add" aria-label="운동 추가">+</button>' : ''}</div></div>`;
}
function ssPair(k, id) { const p = dayRO(k).plan; return p && p.ss ? p.ss.find(x => x.includes(id)) || null : null; }
function ssPartner(k, id) { const g = ssPair(k, id); return g ? g.find(x => x !== id) : null; }
function planSwap(k, from, to) {
  const p = day(k).plan; if (!p || from === to) return;
  if (p.eqs.includes(to)) { toast('이미 계획에 있는 운동이에요'); return; }
  p.eqs = p.eqs.map(x => x === from ? to : x);
  for (const key of ['tg', 'dl']) if (p[key] && p[key][from] != null) { p[key][to] = p[key][from]; delete p[key][from]; }
  if (p.goal) delete p.goal[from]; // a goal was set from the old machine's numbers
  if (p.ss) p.ss = p.ss.map(g => g.map(x => x === from ? to : x));
  save();
}
function planExHtml(k, id) {
  const p = dayRO(k).plan, e = eqById(id) || eqOrRecord(id) || { name: id }, i = p.eqs.indexOf(id), nx = p.eqs[i + 1], pr = ssPartner(k, id);
  const nxE = nx && (eqById(nx) || eqOrRecord(nx));
  return `<div class="actlist">
    <button data-act="plan-swap" data-eq="${esc(id)}"><b>오늘만 다른 운동으로 바꾸기</b><span>기구가 차 있거나 컨디션에 안 맞을 때. 다음 계획은 그대로예요.</span></button>
    ${pr ? `<button data-act="ss-off" data-eq="${esc(id)}"><b>슈퍼세트 풀기</b><span>${esc(jo((eqById(pr) || eqOrRecord(pr) || {}).name || '', '과', '와'))} 따로 해요</span></button>`
      : nxE && !ssPair(k, nx) ? `<button data-act="ss-on" data-eq="${esc(id)}"><b>다음 운동과 슈퍼세트로 묶기</b><span>${esc(e.name)} → ${esc(nxE.name)}, 쉬지 않고 번갈아 해요. 휴식은 한 바퀴 끝나고 한 번.</span></button>` : ''}
    <button data-act="plan-rm" data-eq="${esc(id)}"><b>오늘 계획에서 빼기</b><span>기록은 지워지지 않아요.</span></button></div>`;
}
function fxList() {
  const d = dayRO(state.date), plan = d.plan, done = (d.sets || []).filter(s => !isCardioSet(s));
  const ids = plan && plan.eqs && plan.eqs.length ? plan.eqs.slice() : [];
  for (const s of done) if (!ids.includes(s.eq)) ids.push(s.eq);
  return ids.filter(id => { const e = eqById(id) || eqOrRecord(id); return e && e.kind !== 'cardio'; });
}
function fxTarget(id) {
  const d = dayRO(state.date), tg = d.plan && d.plan.tg && d.plan.tg[id], dl = deloadOn(state.date), prev = dl ? dlPrev(id, state.date) : prevSessionOfEq(id, state.date);
  return { tg, n: tg ? tgSets(tg) : prev ? (dl ? Math.ceil(prev.sets.length / 2) : prev.sets.length) : 3, prev };
}
/* the set that stands for last time's work: the weight done for the most sets (ties → heavier) — not a warm-up, not a lone heavy single */
function workSetOf(L) { const S = L.filter(x => !isCardioSet(x)); if (!S.length) return L[0] || null; const n = {}; for (const x of S) { const k = Math.round(setKg(x) * 10); n[k] = (n[k] || 0) + 1; }
  return S.reduce((a, x) => { const ka = Math.round(setKg(a) * 10), kx = Math.round(setKg(x) * 10); return n[kx] > n[ka] || (n[kx] === n[ka] && kx > ka) ? x : a; }, S[0]); }
function fxPrefill() {
  const F = state.fx, id = fxList()[F.i]; if (!id) return;
  const e = eqById(id) || eqOrRecord(id), u = unitFor(id), todays = (dayRO(state.date).sets || []).filter(s => s.eq === id);
  const { prev } = fxTarget(id), last = todays[todays.length - 1], plan = dayRO(state.date).plan, dlx = plan && plan.dl && plan.dl[id];
  const gl = goalOf(state.date, id);
  const sg = !last && gl ? { kind: 'goal', w: gl.u === u || !(gl.w > 0) ? gl.w : r1(fromKg(toKg(gl.w, gl.u), u)), r: gl.r, why: '전날 잡은 내 목표예요' } : !last && dlx ? { w: dlx.u === u ? dlx.w : r1(fromKg(toKg(dlx.w, dlx.u), u)), r: dlx.r, why: '디로딩: 평소 무게, 세트 절반, 2–3회 남기고 끝내기' } : !last && prev && deloadOn(state.date) ? dlHint(prev, u) : !last && prev ? progressionHint(e, prev, u) : null;
  const src = last || (sg && !sg.next ? { w: sg.w, r: sg.r, u } : prev ? workSetOf(prev.sets) : null);
  const tgR = plan && plan.tg && plan.tg[id] ? +((String(plan.tg[id]).match(/[×x]\s*(\d+)/) || [])[1] || 0) : 0;
  F.w = src ? (src.u === u || !src.u ? +src.w || 0 : r1(fromKg(setKg(src), u))) : isBarbell(e) ? (u === 'lb' ? 45 : 20) : 0; F.r = src ? +src.r || tgR || 10 : tgR || 10; F.sg = sg;
}
/* keep the screen on while workout mode is open (Android Chrome; silently skipped elsewhere) */
let wakeL = null;
async function wakeOn() { try { if ('wakeLock' in navigator && !wakeL) { wakeL = await navigator.wakeLock.request('screen'); wakeL.addEventListener('release', () => { wakeL = null; }); } } catch (e) { wakeL = null; } }
function wakeOff() { try { if (wakeL) wakeL.release(); } catch (e) {} wakeL = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.sheet && state.sheet.kind === 'focus') wakeOn(); });
/* every set as a spreadsheet row (opens in Excel / Google Sheets; BOM so Korean shows right) */
function setsCsv() {
  const q = v => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const rows = [['날짜', '부위', '종목', '기구', '무게', '단위', 'kg 환산', '횟수', 'RIR', '시간(분)', '거리(km)']];
  for (const x of allSets()) rows.push([x.date, mName(x.m), x.name, x.brand || '', isCardioSet(x) ? '' : x.w, isCardioSet(x) ? '' : x.u, isCardioSet(x) ? '' : r1(setKg(x)), isCardioSet(x) ? '' : x.r, x.rir ?? '', x.mins || '', x.km || '']);
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\n');
}
/* a day's plan as a calendar event (.ics): opens in Google / Samsung calendar */
function planIcs(k) {
  const p = dayRO(k).plan; if (!p) return null;
  const names = p.eqs.map(id => (eqById(id) || eqOrRecord(id) || {}).name).filter(Boolean), d = k.replace(/-/g, '');
  const esc2 = t => String(t).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ounwan//KO', 'BEGIN:VEVENT', `UID:${d}-${uid()}@ounwan`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(k, 1).replace(/-/g, '')}`, `SUMMARY:${esc2(`운동 · ${p.label || names.slice(0, 2).join(', ')}`)}`, `DESCRIPTION:${esc2(names.map((n, i) => `${i + 1}. ${n}${p.tg && p.tg[p.eqs[i]] ? ` ${p.tg[p.eqs[i]]}` : ''}`).join('\n'))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function saveBlob(text, type, name) {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true; } catch (e) { return false; }
}
function openFocus() {
  const L = fxList(); if (!L.length) { toast('먼저 운동을 추가하세요'); return; }
  const todays = dayRO(state.date).sets || [];
  let i = L.findIndex(id => todays.filter(s => s.eq === id).length < fxTarget(id).n); if (i < 0) i = L.length - 1;
  state.fx = { i }; fxPrefill();
  openSheet('운동 모드', '지금 할 운동', focusHtml(), { kind: 'focus' });
  if (P.WearBridge && P.WearBridge.notifPermission && DB.settings.wearNotif !== false && !DB.settings.notifAsked) { DB.settings.notifAsked = 1; save(); P.WearBridge.notifPermission().catch(() => {}); }
  wakeOn();
}
function focusHtml() {
  const F = state.fx, L = fxList(), id = L[F.i]; if (!id) return '<div class="empty">운동이 없어요</div>';
  const e = eqById(id) || eqOrRecord(id), u = unitFor(id), bw = e.bw || BW_NEXT[id], { tg, n, prev } = fxTarget(id);
  const did = (dayRO(state.date).sets || []).filter(s => s.eq === id);
  const steps = u === 'lb' ? [2.5, 5, 10] : [1, 2.5, 5], step = (DB.eqStep || {})[id + u] || (u === 'lb' ? 5 : 2.5), rem = timerRemain();
  const lastTxt = prev ? setsTxt(prev.sets) : '첫 기록';
  return `<div class="fx">
    <div class="fx-top"><span class="small muted">${F.i + 1} / ${L.length} 종목</span><button class="linkbtn" data-act="open-set" data-eq="${esc(id)}">자세히 기록 ›</button></div>
    ${(q => q ? `<div class="fx-rir"><div class="small"><b>${esc(q.name)}</b> 마지막 세트, 몇 개 더 할 수 있었어요?</div><div class="fx-rir-b">${[[0, '0개 · 한계'], [1.5, '1–2개'], [3, '3개 이상']].map(([v, l]) => `<button data-act="fx-rir" data-v="${v}">${l}</button>`).join('')}<button class="x" data-act="fx-rir" data-v="">건너뛰기</button></div></div>` : '')(F.rirAsk)}
    ${(g => g ? `<div class="fx-ss">슈퍼세트 <b>${g.map(x => esc((eqById(x) || eqOrRecord(x) || {}).name || '')).join(' ⇄ ')}</b> · 쉬지 않고 번갈아</div>` : '')(ssPair(state.date, id))}
    <div class="fx-name">${esc(e.name)}${(dayRO(state.date).plan || {}).eqs && dayRO(state.date).plan.eqs.includes(id) ? ` <button class="linkbtn small" data-act="fx-swap" data-eq="${esc(id)}">바꾸기</button>` : ''}</div>
    ${(g => g ? `<div class="fx-mygoal ${goalMet(state.date, id) ? 'met' : ''}">내 목표 <b>${esc(goalTxt(g))}</b>${goalMet(state.date, id) ? ' · 달성 ✓' : ''}</div>` : '')(goalOf(state.date, id))}
    <div class="small muted">${tg ? `목표 ${esc(tg)} · ` : ''}지난번 ${esc(lastTxt)}${prev ? ` <button class="linkbtn small" data-act="eq-hist" data-eq="${esc(id)}">전체 기록</button>` : ''}</div>
    <details class="fx-musc"><summary>쓰는 부위 보기</summary>${musclePeekHtml(e.name, typeOfEq(e), e.m, false, gripOf(e))}</details>
    <input class="fx-note" type="text" maxlength="60" placeholder="메모 — 의자 4칸, 그립 넓게 등 (다음에도 보여요)" value="${esc((DB.eqNote || {})[id] || '')}" data-on="eq-note" data-eq="${esc(id)}">
    <div class="fx-dots">${Array.from({ length: Math.max(n, did.length) }, (_, k) => `<span class="${k < did.length ? 'on' : 'todo'}">${k < did.length ? esc(`${did[k].w > 0 ? trimNum(did[k].w) : ''}${did[k].w > 0 ? '×' : ''}${did[k].r}`) : k + 1}</span>`).join('')}</div>
    ${(sg => sg ? `<div class="small muted fx-goal">${sg[0] === id ? `세트 끝나면 쉬지 말고 바로 <b>${esc((eqById(sg[1]) || eqOrRecord(sg[1]) || {}).name || '')}</b>` : `세트 끝나고 쉰 다음 <b>${esc((eqById(sg[0]) || eqOrRecord(sg[0]) || {}).name || '')}</b>로 돌아가요`} · 화면이 알아서 넘어가요</div>` : did.length && did.length < n ? `<div class="small muted fx-goal">${tg ? `루틴 목표 ${n}세트` : `지난번에 ${n}세트 해서 ${n}세트까지 표시`} — 끝났으면 <b>다음 종목</b>으로 넘어가면 돼요</div>` : '')(ssPair(state.date, id))}
    ${rem != null ? `<div class="fx-rest" id="fx-rest"><span class="small">휴식</span><b class="num" id="fx-rest-t">${fmtSec(Math.ceil(rem))}</b>
        <div class="row" style="gap:6px"><button class="btn sm" data-act="fx-add15">+15초</button><button class="btn sm" data-act="fx-skip">건너뛰기</button></div></div>` : did.length && isLive(state.date) ? `<button class="btn sm block" style="margin:6px 0" data-act="timer-start" data-s="${restFor(id)}">휴식 ${fmtSec(restFor(id))} 시작</button>` : ''}
    ${bw ? '' : `<div class="fx-opts"><div class="unitseg"><button class="${u === 'kg' ? 'on' : ''}" data-act="fx-unit" data-u="kg">kg</button><button class="${u === 'lb' ? 'on' : ''}" data-act="fx-unit" data-u="lb">lb</button></div>
      <div class="fx-inc"><span class="small muted">한 번에</span>${steps.map(v => `<button class="${v === step ? 'on' : ''}" data-act="fx-inc" data-v="${v}">${v}</button>`).join('')}</div></div>
      <div class="fx-step"><span class="lb">무게 ${u}</span><button class="btn" data-act="fx-w" data-d="${-step}" aria-label="무게 줄이기">−</button><input class="num fx-wi" type="number" inputmode="decimal" step="any" min="0" value="${trimNum(F.w)}" data-on="fx-wi" aria-label="무게 직접 입력"><button class="btn" data-act="fx-w" data-d="${step}" aria-label="무게 늘리기">+</button></div>`}
    <div class="fx-step"><span class="lb">횟수</span><button class="btn" data-act="fx-r" data-d="-1" aria-label="횟수 줄이기">−</button><b class="num">${F.r}</b><button class="btn" data-act="fx-r" data-d="1" aria-label="횟수 늘리기">+</button></div>
    ${F.sg && !did.length ? `<div class="small muted" style="text-align:center">${esc(F.sg.why)}</div>${F.sg.next && eqById(F.sg.next) ? `<button class="btn sm block" style="margin-top:6px" data-act="fx-next-var" data-from="${esc(id)}" data-to="${esc(F.sg.next)}" data-r="${F.sg.r}">${esc(eqById(F.sg.next).name)}로 바꾸기</button>` : ''}` : ''}
    ${!bw && BARBELL.has(id) && F.w > 0 ? plateText(F.w, u) : ''}
    ${!bw && !did.length && warmupTxt(id, F.w, u) ? `<div class="fx-wu"><b>웜업</b> ${esc(warmupTxt(id, F.w, u))}</div>` : ''}
    <button class="btn primary block fx-go" data-act="fx-done">✓ ${did.length + 1}세트 완료</button>
    <div class="fx-rs"><span class="small muted">이 운동 쉬는 시간</span>${[60, 90, 120, 180].map(v => `<button class="${restFor(id) === v ? 'on' : ''}" data-act="fx-rs" data-v="${v}">${fmtSec(v)}</button>`).join('')}</div>
    <div class="grid2" style="margin-top:8px"><button class="btn" data-act="fx-move" data-d="-1" ${F.i ? '' : 'disabled'}>← 이전 종목</button><button class="btn" data-act="fx-move" data-d="1" ${F.i < L.length - 1 ? '' : 'disabled'}>다음 종목 →</button></div>
  </div>`;
}
const fxRender = () => { if (state.sheet && state.sheet.kind === 'focus') setSheetBody(focusHtml(), true); if (typeof wearPush === 'function') wearPush(); };
function startPlan(list, label, from) {
  // list: [[eqId, target]]; the same exercise twice (5/3/1 main + 5×10) becomes one row with both targets
  const eqs = [], tg = {};
  let swapped = 0;
  let backN = 0; const inDay = new Set(list.map(([x]) => gymSwap(x)));
  for (const [id00, t] of list) { const id0 = backSwap(id00, new Set([...inDay, ...eqs])); if (id0 !== id00) inDay.add(gymSwap(id0)); if (id0 !== id00) backN++; const id = gymSwap(id0); if (id !== id0) swapped++; if (!eqById(id)) continue; if (!eqs.includes(id)) { eqs.push(id); tg[id] = t; } else if (id0 === id00) tg[id] += ` + ${t}`; } // a swap landing on an exercise already in the day is dropped, not merged into its target
  day(state.date).plan = { from: from || state.date, eqs, tg, label };
  if (backN || swapped) setTimeout(() => toast([backN ? `허리 부담 운동 ${backN}개를 허리 부담이 적은 운동으로(자극 부위는 조금 달라요)` : '', swapped ? `헬스장에 없는 기구 ${swapped}개를 같은 운동으로` : ''].filter(Boolean).join(', ') + ' 바꿨어요'), 1600);
  state.planOpen = false; state.openEq = null;
  save(); closeSheet(); render(); window.scrollTo(0, 0);
  toast(`${label} · ${eqs.length}종목 · 종목을 눌러 기록하세요`);
}
/* ---------- moving on to the next routine ----------
   Time alone isn't enough (weeks get missed), so each step needs weeks on the routine, enough sessions, and for
   bodyweight something the body can now do. Bases: the first 3–5 weeks of training are mostly learning the movement
   (Moritani & deVries 1979); about 6 months of consistent training is where ACSM (2009) starts "intermediate". */
const PUSH_UP = ['bw-inclinepush', 'bw-kneepush', 'fw-pushup', 'bw-declinepush', 'bw-archer', 'bw-diamond'];
const LU_BW1 = { wk: 12, n: 30, perf: [[['fw-pullup', 'fw-chinup'], 5, '풀업'], [['fw-dips'], 6, '딥스']], next: ['bwul4'], bar: 1 };
const LEVEL_UP = {
  bwstart3: { wk: 4, n: 9, perf: [[PUSH_UP.filter(x => x !== 'bw-kneepush'), 12, '푸시업(인클라인 이상)'], [['bw-squat', 'bw-jumpsquat', 'bw-bss', 'bw-pistol'], 15, '맨몸 스쿼트']], next: ['bwfb3', 'bwul3'] },
  bwfb3: LU_BW1, bwul3: LU_BW1, bwquick3: LU_BW1, bwdiet3: LU_BW1, bwfunc3: LU_BW1,
  bwul4: { wk: 12, n: 36, perf: [[['fw-pullup'], 12, '풀업'], [['fw-dips'], 15, '딥스']], next: ['bwadv3'] },
};
function levelUp(P0) {
  if (!P0 || (P0.tier || 2) >= 3) return null;
  const L = LEVEL_UP[P0.id] || (P0.bw ? null : { wk: 24, n: 48, gym: 1 }); if (!L) return null;
  const mine = Object.keys(DB.days).filter(k => (dayRO(k).plan || {}).prog === P0.id && liftedDay(k)).sort();
  const from = [mine[0], DB.prog && DB.prog.id === P0.id ? DB.prog.at : null].filter(Boolean).sort()[0];
  if (!from) return null;
  const wk = Math.floor(daysBetween(from, today()) / 7), n = mine.length;
  const best = ids => Math.max(0, ...allSets().filter(s => ids.includes(s.eq) && !(setKg(s) > 0 && !eqById(s.eq).bw)).map(s => +s.r || 0));
  const perf = (L.perf || []).map(([ids, goal, l]) => { const b = best(ids); return { l, b, goal, ok: b >= goal }; });
  let ready = wk >= L.wk && n >= L.n && perf.every(x => x.ok), why = '';
  if (L.gym && !ready && wk >= 12 && n >= 24) { // the gym: 6 months, or 3 months and the lifts have stopped going up
    const pr = progression().filter(x => x.n >= 3), stuck = pr.filter(x => x.status === 'flat' || x.status === 'down').length;
    if (pr.length >= 3 && stuck * 2 >= pr.length) { ready = true; why = '무게가 잘 안 오르기 시작했어요'; }
  }
  const tier = (P0.tier || 2) + 1;
  const next = (L.next ? L.next.map(id => PROGRAMS.find(p => p.id === id)).filter(Boolean) : recPrograms(tier).map(x => x.p)).slice(0, 2);
  // bodyweight without a bar: six months in, the pull-up gate can't be met at home — say what to do instead
  const noBar = L.bar && !ready && wk >= 24 && n >= 48 && !perf[0].ok;
  return { wk, n, L, perf, ready, why, next, noBar };
}
function levelHtml(P0, big) {
  const U = levelUp(P0); if (!U) return '';
  if (U.ready) return `<div class="lvup"><b>다음 단계로 갈 때예요</b><div class="small">${esc(P0.name)} ${U.wk}주 · ${U.n}번 했어요${U.why ? ` · ${U.why}` : ''}${U.perf.length ? ' · ' + U.perf.map(x => `${x.l} ${x.b}회`).join(' · ') : ''}</div>
    <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${U.next.map(p => `<button class="btn sm primary" data-act="prog-open" data-p="${p.id}">${esc(p.name)} 보기</button>`).join('')}</div></div>`;
  if (U.noBar) return `<div class="small muted" style="margin-top:6px">6개월 꾸준히 했어요. 다음 단계(${esc(U.next[0] ? U.next[0].name : '중급')})는 풀업 5개가 기준이라 철봉이 있으면 풀업부터 늘려보세요. 철봉이 없으면 지금 루틴에서 한 다리 동작·천천히 내리기로 강도를 올리거나, 헬스장 초급 루틴도 좋아요.</div>`;
  if (!big) return `<div class="small muted" style="margin-top:6px">다음 단계까지 · ${Math.min(U.wk, U.L.wk)}/${U.L.wk}주 · 운동 ${Math.min(U.n, U.L.n)}/${U.L.n}번${U.perf.map(x => ` · ${x.l} ${Math.min(x.b, x.goal)}/${x.goal}회`).join('')}</div>`;
  return `<div class="lvnext"><div class="small muted">다음 단계로 가는 기준</div>
    <div class="small" style="margin-top:4px">${U.L.wk}주 이상 · 운동 ${U.L.n}번 이상${U.perf.map(x => ` · ${x.l} ${x.goal}회`).join('')}${U.L.gym ? ' (3개월이 지나고 무게가 정체되면 더 일찍)' : ''}</div>
    <div class="small muted" style="margin-top:4px">지금: ${U.wk}주 · ${U.n}번${U.perf.map(x => ` · ${x.l} ${x.b}회`).join('')} → 다음: ${esc(U.next.map(p => p.name).join(', ') || '중급 루틴')}</div>
    <div class="small muted" style="margin-top:4px">처음 3–5주는 근육보다 동작에 익숙해지는 시기예요(Moritani & deVries 1979). 꾸준히 6개월이면 중급으로 봐요(ACSM 2009).</div></div>`;
}
function routinesHtml() {
  const P0 = DB.prog && PROGRAMS.find(p => p.id === DB.prog.id);
  const d = dayRO(state.date), todays = d.sets || [];
  const TAB = state.rtTab || 'rec';
  let h = '';
  if (P0) {
    const nx = progDay(P0, DB.prog.next), nd = P0.days[nx];
    h += `<section class="card nextcard" style="margin-bottom:10px"><div class="small muted">진행 중</div>
      <div class="row between" style="gap:8px;margin-top:2px"><b style="font-size: 16px">${esc(P0.name)}</b><button class="btn sm ghost" data-act="prog-open" data-p="${P0.id}">보기</button></div>
      <div class="grid2" style="margin-top:10px"><button class="btn primary" data-act="prog-start" data-p="${P0.id}" data-d="${nx}">다음: ${esc(nd.t)}${P0.rep ? ` · ${progWeek(P0, DB.prog.next)}주차` : ''}</button><button class="btn" data-act="prog-stop">그만하기</button></div>${levelHtml(P0)}</section>`;
  }
  // four tabs instead of one long page
  h += `<div class="seg rttabs">${[['rec', '추천'], ['bw', '집에서'], ['all', '전체'], ['mine', '내 루틴']].map(([v, l]) => `<button class="${TAB === v ? 'on' : ''}" data-act="rt-tab" data-v="${v}">${l}</button>`).join('')}</div>`;
  const isPro = p => /선수 루틴|Heavy Duty|트레이너 루틴/.test(p.who);
  const card = (p, extra) => `<button class="progcard" data-act="prog-open" data-p="${p.id}">
      <div class="row between" style="gap:8px"><b>${esc(p.name)}</b><span class="small muted" style="flex:0 0 auto">${esc(p.per)}</span></div>
      <div class="small muted" style="margin-top:3px"><b class="tier t${p.tier || 2}">${esc(p.lv)}</b> ${esc(p.why || p.who)}</div>${extra || ''}</button>`;

  if (TAB === 'rec') {
    const pf = DB.settings.profile || {}, sex = pf.sex, R = recPrograms();
    const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${cur == v ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
    h += R.map(({ p, why }) => card(p, `<div class="small recwhy">${esc(why)}</div>`)).join('');
    h += `<details class="more"><summary>${esc([trainPlace() ? PLACE_L.find(x => x[0] === trainPlace())[1] : '장소', pf.exp != null ? EXP_OPTS[pf.exp][1] : '경력', pf.freq ? `주 ${FREQ_L[pf.freq]}` : '주 횟수', sex ? (sex === 'f' ? '여성' : '남성') : '성별'].join(' · '))} 바꾸기</summary>
      <div class="rtpf" style="margin-top:8px">
        <div><span class="small muted">장소</span>${seg('rt-place', trainPlace(), PLACE_L)}</div>
        <div><span class="small muted">경력</span>${seg('rt-exp', pf.exp, EXP_OPTS.map(([, l], i) => [i, l]))}</div>
        <div><span class="small muted">주 횟수</span>${seg('rt-freq', pf.freq, Object.entries(FREQ_L))}</div>
        <div><span class="small muted">성별</span>${seg('rt-sex', sex, [['f', '여성'], ['m', '남성']])}</div>
      </div></details>`;
    return h;
  }
  if (TAB === 'bw') {
    return h + PROGRAMS.filter(p => p.bw).sort((a, b) => (a.tier || 2) - (b.tier || 2)).map(p => card(p)).join('');
  }
  if (TAB === 'mine') {
    h += DB.routines.length ? DB.routines.map(r => `<div class="myrt"><button class="main" data-act="my-start" data-id="${r.id}"><b>${esc(r.name)}</b>
        <div class="small muted">${r.list.length}종목 · ${esc(r.list.slice(0, 3).map(([id]) => (eqById(id) || {}).name).filter(Boolean).join(', '))}${r.list.length > 3 ? '…' : ''}</div></button>
        <button class="sendb" data-act="rt-send" data-id="${r.id}">보내기</button><button class="x" data-act="my-del" data-id="${r.id}" aria-label="루틴 삭제">×</button></div>`).join('')
      : '<div class="small muted" style="margin:4px 0 8px">저장한 루틴이 없어요.</div>';
    if (todays.length || (d.plan && d.plan.eqs && d.plan.eqs.length)) h += `<div class="row" style="margin-top:8px;gap:6px"><input id="rt-name" placeholder="예: 월요일 가슴·삼두" maxlength="20"><button class="btn" style="flex:0 0 auto" data-act="my-save">오늘 운동 저장</button></div>`;
    if (pastSessions(state.date, 1).length) h += `<button class="btn block ghost" style="margin-top:8px" data-act="routine-load">↻ 지난 운동 그대로 불러오기</button>`;
    h += `<div class="grid2" style="margin-top:8px">${todays.some(s => !isCardioSet(s)) ? '<button class="btn" data-act="rt-send" data-id="today">오늘 운동 보내기</button>' : ''}<button class="btn" data-act="code-open" data-k="R">코드로 받기</button></div>
      <div class="small muted" style="margin-top:6px">보내기 → 카톡으로 친구한테. 친구가 '코드로 받기'에 붙여넣으면 같은 루틴으로 시작해요 (직접 추가한 기구도 같이 가요).</div>`;
    return h;
  }
  // all: by body part, or every program by level
  const M = state.rtM || '전체';
  h += `<div class="chips rtchips">${['전체', '가슴', '등', '어깨', '하체', '엉덩이', '팔', '전신'].map(m => `<button class="chip ${m === M ? 'on' : ''}" data-act="rt-m" data-m="${m}">${m}</button>`).join('')}</div>`;
  if (M !== '전체') {
    const days = [];
    for (const p of PROGRAMS) p.days.forEach((dd, i) => { if (dayMuscles(dd).has(M) && !days.some(([q, x]) => q === p && x.t === dd.t)) days.push([p, dd, i]); });
    days.sort((a, b) => dayMuscles(b[1]).share(M) - dayMuscles(a[1]).share(M));
    h += days.length ? days.map(([p, dd, i]) => { const names = [...new Set(dd.ex.map(([id]) => (eqById(id) || {}).name).filter(Boolean))];
      return `<div class="daycard"><div class="row between" style="gap:8px"><div style="min-width:0"><b>${esc(dd.t)}</b><div class="small muted">${esc(p.name)} · ${esc(p.lv)}</div></div>
        <a class="vlink" href="${ytLink(dayQuery(p, dd))}" target="_blank" rel="noopener">▶ 영상</a></div>
        <div class="small" style="margin-top:4px;color:var(--ink2)">${esc(names.slice(0, 4).join(', '))}${names.length > 4 ? '…' : ''}</div>
        <div class="grid2" style="margin-top:8px"><button class="btn sm" data-act="prog-open" data-p="${p.id}">루틴 보기</button><button class="btn sm primary" data-act="day-start" data-p="${p.id}" data-d="${i}">오늘 이걸로</button></div></div>`; }).join('')
      : '<div class="small muted">해당하는 날이 없어요.</div>';
    return h;
  }
  const TIERS = [[1, '초급'], [2, '중급'], [3, '상급']];
  const LV = state.rtLv || 0, SX = state.rtSx || (DB.settings.profile || {}).sex || 'a';
  const inSx = p => SX === 'a' ? true : SX === 'f' ? !!(p.fem || p.uni) : !p.fem || !!p.uni;
  h += `<div class="row" style="gap:6px;margin:4px 0 8px"><div class="seg">${[['f', '여성'], ['m', '남성'], ['a', '전체']].map(([v, l]) => `<button class="${SX === v ? 'on' : ''}" data-act="rt-sx" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="seg">${[[0, '전체'], ...TIERS].map(([t, l]) => `<button class="${LV === t ? 'on' : ''}" data-act="rt-lv" data-v="${t}">${l}</button>`).join('')}</div></div>`;
  for (const [t, l] of TIERS) {
    if (LV && LV !== t) continue;
    const list = PROGRAMS.filter(p => (p.tier || 2) === t && inSx(p) && !p.bw).sort((x, y) => (SX === 'f' ? !!y.fem - !!x.fem : 0) || isPro(x) - isPro(y));
    if (list.length) h += `<div class="tierh"><b class="tier t${t}">${l}</b></div>` + list.map(p => card(p)).join('');
  }
  return h;
}
/* program sequence: plain programs cycle their days; `rep`/`block` programs run each block of `block` days `rep` times (e.g. A·B·C for 4 weeks, then the next phase) */
const progLen = p => p.rep ? p.days.length * p.rep : p.days.length;
const progDay = (p, n) => { n = (n || 0) % progLen(p); return p.rep ? Math.floor(n / (p.block * p.rep)) * p.block + n % p.block : n; };
const progWeek = (p, n) => Math.floor(((n || 0) % progLen(p)) / p.block) + 1;
/* ---------- program recommendation ---------- */
const EXP_OPTS = [[1, '처음'], [1, '1년 미만'], [2, '1–3년'], [3, '3년 이상']]; // [tier, label]
const FREQ_L = { 2: '2회', 3: '3회', 4: '4회', 5: '5–6회' };
const expTier = () => { const e = (DB.settings.profile || {}).exp; return e != null ? EXP_OPTS[e][0] : 1; };
const progDays = p => { const m = /주 (\d)/.exec(p.per); return m ? +m[1] : p.id === 'mentzer' ? 1 : p.id === 'haney' ? 5 : p.id === 'y3t' ? 4 : 3; };
// programs that suit each goal, best first
/* where they train: set in the profile, or read from the log (mostly bodyweight moves lately → at home).
   Home gets only bodyweight routines, the gym none of them — a home beginner was being shown barbell plans. */
function trainPlace() {
  const pf = DB.settings.profile || {}; if (pf.place) return pf.place;
  const ss = workSets(setsBetween(addDays(today(), -27), today()).filter(s => !isCardioSet(s)));
  if (ss.length < 10) return null;
  const bw = ss.filter(s => { const e = eqById(s.eq); return e && (e.bw || e.brand === '맨몸'); }).length;
  return bw / ss.length >= 0.7 ? 'home' : 'gym';
}
const PLACE_L = [['gym', '헬스장'], ['home', '집·맨몸']];
const GOAL_PROGS = {
  cut: ['fatloss3', 'circuit3', 'db2', 'mach3', 'ul4', 'sc12', 'glute3', 'fb3', 'bwdiet3', 'bwquick3'], contest: ['ul4', 'phul', 'wul4', 'gg12', 'gluteadv5', 'glute3', 'fatloss3', 'ppl'],
  recomp: ['sc12', 'gg12', 'glute3', 'ul4', 'fb3', 'phul', 'wul4', 'bwfb3', 'bwul3'], keep: ['db2', 'mach3', 'fb3', 'ul4', 'bwfb3', 'bwquick3'], health: ['fatloss3', 'circuit3', 'db2', 'mach3', 'fb3', 'bwdiet3', 'bwfb3', 'bwfunc3'],
  strength: ['sl5', 'bbb', 'phul', 'regpark', 'ul4', 'bwadv3'], leanbulk: ['ul4', 'phul', 'sc12', 'gg12', 'glute3', 'wul4', 'gluteadv5', 'ppl', 'phat', 'fb3', 'sl5', 'bwul3', 'bwfb3'],
  bulk: ['ppl', 'phul', 'phat', 'ul4', 'bbb', 'arnold', 'fb3', 'sl5', 'bwul3', 'bwul4'],
};
function recPrograms(tierAt) {
  const pf = DB.settings.profile || {}, gk = goalKey(), T = tierAt || expTier(), F = pf.freq ? +pf.freq : null, pref = GOAL_PROGS[gk] || [], place = trainPlace();
  const isPro = p => /선수 루틴|Heavy Duty|트레이너 루틴/.test(p.who);
  const scored = PROGRAMS.filter(p => (place === 'home' ? p.bw : place === 'gym' ? !p.bw : true) && (!tierAt || (p.tier || 2) === tierAt)).map(p => {
    const t = p.tier || 2, d = progDays(p), gi = pref.indexOf(p.id);
    let sc = 0;
    sc -= t > T ? (t - T) * 4 : (T - t) * 1.5;           // too hard is worse than too easy
    if (F) sc -= Math.abs((F === 5 ? 5.5 : F) - d) * 1.6; // fits the days you can train
    sc += gi >= 0 ? 4 - gi * 0.4 : 0;                     // suits the goal
    if (pf.sex === 'f' && p.fem) sc += 1.5;
    if (pf.sex === 'm' && p.fem && !p.uni) sc -= 4; // glute-centred plans
    if (isPro(p) && T < 3) sc -= 2;
    if (p.id === 'bwstart3') sc += pf.exp === 0 ? 3 : -1.5; // the very first steps: for someone who's never trained
    const why = [t > T ? '한 단계 위 수준' : '', F ? `주 ${d}일${Math.abs((F === 5 ? 5.5 : F) - d) < 1 ? ' — 가능한 횟수와 맞음' : ''}` : `주 ${d}일`, gi >= 0 ? `${goal().l}에 맞음` : ''].filter(Boolean).join(' · ');
    return { p, sc, why };
  }).sort((a, b) => b.sc - a.sc);
  return scored.slice(0, 3);
}
const ytLink = q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
// a search for one day of a program: "<program> <body parts of that day>"
const dayQuery = (p, d) => `${(PROGRAM_INFO[p.id] || {}).yt || p.name} ${d.t.replace(/\(.*?\)/g, '').replace(/[·]/g, ' ').replace(/\d주차/g, '').replace(/\s+/g, ' ').trim()} 운동`;
function progInfoHtml(p) {
  const I = PROGRAM_INFO[p.id]; if (!I) return '';
  return `<div class="proginfo">
    <div class="pi-row"><span class="k">목표</span><b>${esc(I.goal)}</b></div>
    <div class="pi-row"><span class="k">추천 대상</span><span>${esc(I.for)}</span></div>
    <div class="k" style="margin-top:10px">이것만 지키세요</div>
    <ul>${I.keys.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="links">
      <a href="${ytLink(I.yt)}" target="_blank" rel="noopener">▶ 유튜브에서 영상 찾기</a></div>
    <div class="note">근비대 = 근육 크기 키우기 · 근력 = 들 수 있는 최대 무게 늘리기. 둘은 겹치지만 반복 수·휴식이 달라요(근력은 무겁게 적게 오래 쉬고, 근비대는 6–15회 정도로 세트 수를 쌓아요).</div>
  </div>`;
}
/* which body parts a program day mainly trains (share of its target sets) */
function dayMuscles(dd) {
  const n = {}; let tot = 0;
  let gl = 0;
  for (const [id, t] of dd.ex) { const e = eqById(id); if (!e) continue; if (e.kind !== 'cardio') gl += ((regionsOf(e.name, e.type, e.m).glutes || 0) >= 1 ? tgSets(t) : 0); const m = e.m === '다리' ? '하체' : e.m === '코어' ? null : e.m === '전신' ? '하체' : e.m; const k = tgSets(t); tot += k; if (m) n[m] = (n[m] || 0) + k; }
  const out = new Set(Object.entries(n).filter(([, v]) => v / tot >= 0.25).map(([m]) => m));
  n['엉덩이'] = gl; if (tot && gl / tot >= 0.4) out.add('엉덩이');
  out.share = m => m === '전신' ? 1 : (n[m] || 0) / tot;
  // full body = real lower-body work and real upper-body work in the same day
  const up = ['가슴', '등', '어깨', '팔'].reduce((x, m) => x + (n[m] || 0), 0);
  if ((n['하체'] || 0) / tot >= 0.2 && up / tot >= 0.35) out.add('전신');
  return out;
}
function openRoutines() { openSheet('루틴', '어떤 루틴으로 할까요?', routinesHtml(), { kind: 'routines' }); }
function openProgram(id) {
  const p = PROGRAMS.find(x => x.id === id); if (!p) return;
  const nx = DB.prog && DB.prog.id === id ? progDay(p, DB.prog.next) : 0;
  const h = `<button class="linkbtn" data-act="routines-open">← 루틴 목록</button>
    <div class="row" style="gap:6px;flex-wrap:wrap"><span class="mtag" style="--mc:var(--acc)">${esc(p.per)}</span><span class="mtag" style="--mc:var(--ink3)">${esc(p.lv)}</span><span class="small muted">${esc(p.who)}</span></div>
    <div style="margin-top:8px;font-size: 14px">${esc(p.desc)}</div>
    ${progInfoHtml(p)}
    <div class="sec-h" style="margin-top:16px"><h2 style="font-size: 15px">날짜별 구성</h2></div>
    ${p.days.map((d, i) => `<div class="progday ${i === nx ? 'next' : ''}">
      <div class="row between"><b>${esc(d.t)}</b><span class="row" style="gap:8px">${i === nx && DB.prog && DB.prog.id === id ? '<span class="small" style="color:var(--acc);font-weight:800">다음 차례</span>' : ''}<a class="vlink" href="${ytLink(dayQuery(p, d))}" target="_blank" rel="noopener">▶ 영상</a></span></div>
      ${d.ex.map(([eid0, t]) => { const eid = backSwap(eid0, new Set(d.ex.map(([x]) => gymSwap(x)))), e = eqById(eid) || { name: eid, m: '' }, was = eid !== eid0 ? (eqById(eid0) || {}).name : null; return `<div class="pex"><a href="${ytLink(`${e.name} 자세`)}" target="_blank" rel="noopener">${esc(e.name)}${was ? ` <span class="small muted">← ${esc(was)} 대신</span>` : ''} <span class="yt">▶</span></a><span class="num">${esc(t)}</span></div>`; }).join('')}
      <button class="btn ${i === nx ? 'primary' : ''} sm block" style="margin-top:8px" data-act="prog-start" data-p="${p.id}" data-d="${i}">오늘 이걸로 시작</button></div>`).join('')}
    <div class="infobox" style="margin-top:12px"><div class="k">진행 방법</div>${esc(p.note)}</div>
    ${DB.prog && DB.prog.id === id ? levelHtml(p, true) : (LEVEL_UP[p.id] || (!p.bw && (p.tier || 2) === 1)) ? `<div class="lvnext"><div class="small muted">다음 단계로 가는 기준</div><div class="small" style="margin-top:4px">${(L => `${L.wk}주 이상 · 운동 ${L.n}번 이상${(L.perf || []).map(x => ` · ${x[2]} ${x[1]}회`).join('')}${L.gym ? ' (3개월이 지나고 무게가 정체되면 더 일찍)' : ''}`)(LEVEL_UP[p.id] || { wk: 24, n: 48, gym: 1 })}</div></div>` : ''}
    <div class="note">▶ 영상은 그 날 부위의 유튜브 검색으로, 종목 이름을 누르면 그 종목 자세 영상 검색으로 열려요. 종목은 같은 동작이면 다른 기구로 바꿔도 돼요. 계획에서 다른 기구로 기록해도 같은 패턴으로 묶어 분석해요.</div>`;
  openSheet(p.who, p.name, h, { kind: 'program', id });
}

/* ---------- exercise picker (full-height sheet) ---------- */
const EQ_VIEWS = [['move', '운동별'], ['all', '기구 전체'], ['cardio', '유산소'], ['fav', '★ 즐겨찾기']];
/* movement-first picker: the well-known movements of each part first, the rest behind "더 보기" */
const TYPE_ORDER = {
  '가슴': ['벤치프레스', '인클라인 프레스', '디클라인 프레스', '체스트 프레스', '펙 플라이', '푸시업', '딥스'],
  '등': ['랫 풀다운', '로우', '풀업', '풀오버', '슈러그'],
  '어깨': ['숄더 프레스', '레터럴 레이즈', '리어 델트', '핸드스탠드 푸시업'],
  '팔': ['바이셉 컬', '트라이셉 익스텐션', '트라이셉 딥'],
  '다리': ['스쿼트', '레그 프레스', '런지', '레그 익스텐션', '레그 컬', '루마니안 데드리프트', '데드리프트', '힙 쓰러스트', '힙 어브덕션', '힙 어덕션', '카프 레이즈'],
  '코어': ['복근 크런치', '레그 레이즈', '코어 로테이션', '백 익스텐션'],
};
/* plain names and sub-parts, so the list reads like "옆 어깨 · 뒤 어깨", "이두 · 삼두" */
const TYPE_LABEL = { '풀오버': '풀오버·암 풀다운', '바이셉 컬': '이두 컬', '트라이셉 익스텐션': '삼두 익스텐션·푸시다운', '트라이셉 딥': '삼두 딥스', '리어 델트': '리어 델트 (리버스 플라이·페이스풀)', '레터럴 레이즈': '레터럴 레이즈 (옆으로 들기)', '핸드스탠드 푸시업': '물구나무 푸시업', '힙 어브덕션': '다리 벌리기 (어브덕션)', '힙 어덕션': '다리 모으기 (어덕션)', '펙 플라이': '체스트 플라이' };
const tLabel = t => TYPE_LABEL[t] || t;
/* gym slang and other names people type, by movement */
const SEARCH_ALIAS = {
  '풀오버': '암풀다운 스트레이트암 스암풀 풀오버', '랫 풀다운': '랫풀 렛풀다운 광배 풀다운', '풀업': '턱걸이 풀업 친업 어시스트', '로우': '시티드로우 케이블로우 바벨로우 티바 덤벨로우 등',
  '레터럴 레이즈': '사레레 사이드레터럴 사이드레이즈 측면', '리어 델트': '후면 리어 리버스플라이 페이스풀 뒤어깨', '숄더 프레스': '숄프 밀프 밀리터리 ohp 오버헤드', '슈러그': '승모',
  '바이셉 컬': '이두 팔 팔운동 팔컬 덤벨컬 해머컬 암컬 바벨컬 이지바 프리처 케이블컬 로프', '트라이셉 익스텐션': '삼두 팔 팔운동 푸시다운 푸쉬다운 케이블푸시다운 로프 스컬 스컬크러셔 오버헤드 킥백 암익스텐션', '트라이셉 딥': '삼두 딥스',
  '벤치프레스': '벤치 가슴', '인클라인 프레스': '인클 윗가슴', '디클라인 프레스': '디클 디클라인 아랫가슴 하부', '체스트 프레스': '체프 가슴', '펙 플라이': '펙덱 플라이 버터플라이 가슴', '딥스': '딥',
  '스쿼트': '스쿼트 스쿼드 하체', '레그 프레스': '레프 레그프레스', '레그 익스텐션': '레그익스 레익 대퇴', '레그 컬': '레그컬 햄스트링 레컬', '런지': '런지 불가리안 스플릿',
  '루마니안 데드리프트': 'rdl 루마 루데', '데드리프트': '데드 데드리프트', '힙 쓰러스트': '힙쓰 힙쓰러스트 엉덩이', '힙 어브덕션': '어브덕션 아웃타이 엉덩이옆', '힙 어덕션': '어덕션 이너타이 안쪽허벅지',
  '카프 레이즈': '종아리 카프', '복근 크런치': '복근 크런치 앱', '레그 레이즈': '복근 하복부', '백 익스텐션': '허리 백익', '푸시업': '팔굽혀펴기 푸쉬업',
};
const searchText = e => { const t = typeOfEq(e); return `${e.name} ${e.brand} ${t} ${tLabel(t)} ${mName(e.m)} ${SEARCH_ALIAS[t] || ''}`; };
/* what you actually hold or sit at, read from the name — so a row says "덤벨 · 케이블 · 머신", not a generic "바벨·덤벨" */
const TOOL_ORDER = ['덤벨', '바벨', '케이블', '머신', '맨몸', '밴드', '케틀벨'];
function toolOf(e) {
  const n = `${e.brand || ''} ${e.name || ''}`;
  if (e.bw) return '맨몸';
  if (/케이블/.test(n) || /^cb-/.test(e.id)) return '케이블';
  if (/밴드/.test(n)) return '밴드';
  if (/케틀벨/.test(n)) return '케틀벨';
  if (e.kind === 'machine') return '머신';
  if (/덤벨/.test(n)) return '덤벨';
  if (/바벨|EZ바|스미스|랜드마인|티바|트랩바|데드리프트|스쿼트|굿모닝|클린|스내치|저크|쓰러스터/.test(n)) return '바벨';
  return e.kind === 'crossfit' ? '맨몸' : '바벨';
}
const toolsTxt = items => { const c = {}; for (const e of items) { const t = toolOf(e); c[t] = (c[t] || 0) + 1; } return TOOL_ORDER.filter(t => c[t]).map(t => t === '머신' ? `머신 ${c[t]}` : t).join(' · '); };
const TYPE_SUB = {
  '어깨': [['앞 어깨', ['숄더 프레스', '핸드스탠드 푸시업']], ['옆 어깨 (측면)', ['레터럴 레이즈']], ['뒤 어깨 (후면)', ['리어 델트']]],
  '팔': [['이두 (팔 앞쪽)', ['바이셉 컬']], ['삼두 (팔 뒤쪽)', ['트라이셉 익스텐션', '트라이셉 딥']]],
  '다리': [['허벅지 앞', ['스쿼트', '레그 프레스', '런지', '레그 익스텐션']], ['허벅지 뒤 · 엉덩이', ['루마니안 데드리프트', '데드리프트', '레그 컬', '힙 쓰러스트', '힙 익스텐션']], ['엉덩이 옆 · 허벅지 안쪽', ['힙 어브덕션', '힙 어덕션']], ['종아리', ['카프 레이즈']]],
};
const KIND_RANK = e => e.custom ? 0 : e.kind === 'free' ? (e.bw ? 2 : 1) : e.kind === 'crossfit' ? 3 : 4;
function typesOf(m, pool) {
  const by = {};
  for (const e of pool) { if (e.kind === 'cardio' || e.m !== m) continue; const t = typeOfEq(e); (by[t] = by[t] || []).push(e); }
  const ord = TYPE_ORDER[m] || [], U = eqUse();
  const used = t => by[t].reduce((a, e) => a + ((U[e.id] || {}).n || 0), 0);
  return Object.keys(by).sort((a, b) => (used(b) > 0) - (used(a) > 0) || (ord.includes(a) ? ord.indexOf(a) : 99) - (ord.includes(b) ? ord.indexOf(b) : 99) || by[b].length - by[a].length)
    .map(t => ({ t, items: by[t].sort((x, y) => byUse(x, y) || KIND_RANK(x) - KIND_RANK(y)) }));
}
/* a tiny body icon for an exercise: the side (front/back) where it works most, its muscles lit */
function exIcon(e) {
  if (!e || e.kind === 'cardio' || isCardioSet({ type: typeOfEq(e) })) return '';
  const R = regionsOf(e.name, typeOfEq(e), e.m, typeof gripOf === 'function' ? gripOf(e) : null);
  // the group with the most work picks the crop; back-side regions pick the back view
  const gs = Object.entries(REG_GROUP).map(([g, ks]) => [g, ks.reduce((a, k) => a + (R[k] || 0), 0)]).sort((a, b) => b[1] - a[1]);
  const g = (gs[0] && gs[0][1] > 0 ? gs[0][0] : e.m) || '가슴', back = ['lats', 'latsL', 'midback', 'traps', 'lowback', 'deltR', 'triceps', 'hams', 'glutes', 'gluteMed', 'calves'];
  const bw = back.reduce((a, k) => a + (R[k] || 0), 0), fw = Object.entries(R).filter(([k]) => !back.includes(k)).reduce((a, [, v]) => a + v, 0);
  const view = bw > fw ? 'back' : 'front', box = (TILE_VIEW[g] || TILE_VIEW['가슴'])[1];
  return `<span class="exicon">${bodySvg(view, R, 1, '').replace('viewBox="30 0 140 345"', `viewBox="${box}"`)}</span>`;
}
/* a small body crop with the group lit up — the picker's muscle buttons */
const TILE_VIEW = { 가슴: ['front', '52 55 96 80'], 등: ['back', '50 52 100 112'], 어깨: ['front', '46 52 108 62'], 팔: ['front', '36 70 128 112'], 다리: ['front', '56 160 88 175'], 코어: ['front', '62 92 76 90'], 전신: ['front', '30 0 140 345'] };
function muscleTile(m) {
  const v = TILE_VIEW[m]; if (!v) return '<svg viewBox="0 0 40 40" class="bodymap"><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14 20h12M20 14v12" stroke="currentColor" stroke-width="2.5"/></svg>';
  const vals = {}; for (const k of (m === '전신' ? Object.values(REG_GROUP).flat() : REG_GROUP[m] || [])) vals[k] = 1;
  return bodySvg(v[0], vals, 1, mName(m)).replace('viewBox="30 0 140 345"', `viewBox="${v[1]}"`).split(`fill:${heatColor(1)}`).join('fill:var(--hi)');
}
function pickerHtml() {
  return `<div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    <input id="eq-q" type="search" placeholder="운동 검색 (예: 암풀다운, 사레레, 힙쓰)" value="${esc(state.eqQ)}" data-on="eq-q" autocomplete="off"></div>
  <div class="seg" style="margin-top:10px">${EQ_VIEWS.map(([v, l]) => `<button class="${state.eqView === v ? 'on' : ''}" data-act="eq-view" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="mtiles ${['all', 'move'].includes(state.eqView) ? '' : 'hidden'}" id="eq-mchips">${['전체'].concat(STRENGTH_MUSCLES, ['전신']).map(m => `<button class="mtile chip ${state.eqM === m ? 'on' : ''}" data-act="eq-m" data-m="${esc(m)}">${muscleTile(m)}<span>${esc(m === '전체' ? '전체' : mName(m))}</span></button>`).join('')}</div>
  <div class="gymbar">${DB.settings.gym && DB.settings.gym.length
    ? `<button class="chip ${state.gymOnly !== false ? 'on' : ''}" data-act="gym-only">내 헬스장 기구만</button><button class="linkbtn" data-act="gym-open">기구 고치기</button>`
    : `<button class="linkbtn" data-act="gym-open">+ 내 헬스장 기구 등록하면 있는 머신만 보여요</button>`}</div>
  <div class="eqlist" id="eqlist"></div>
  <button class="btn block" style="margin-top:8px" data-act="custom-eq">+ 목록에 없는 기구 직접 추가</button>`;
}
/* ---------- my gym: the machines this person's gym has ----------
   Free weights, cables and bodyweight are everywhere; only brand machines are filtered.
   Any machine already logged counts as "in my gym". */
const gymOn = () => !!(DB.settings.gym && DB.settings.gym.length) && state.gymOnly !== false;
const gymHas = e => !gymOn() || toolOf(e) !== '머신' || DB.settings.gym.includes(e.id) || !!eqUse()[e.id] || e.custom;
// the plan uses an exercise this gym doesn't have → the same movement on something it does have
/* lower-back care: spine-loaded barbell lifts (squat, deadlift family, barbell row) swapped for back-supported
   machines the person already uses — chosen once in the balance card, or guessed from never doing them */
const BACK_LIFT = new Set(['fw-squat', 'fw-front', 'fw-deadlift', 'fw-sumo', 'fw-rdl', 'fw-db-rdl', 'fw-goodmorning', 'fw-bbrow']);
const BACK_TO = { 'fw-squat': [['스쿼트', '레그 프레스'], 'lf-legpress'], 'fw-front': [['스쿼트', '레그 프레스'], 'lf-legpress'],
  'fw-deadlift': [['힙 쓰러스트'], 'fw-hipthrust'], 'fw-sumo': [['힙 쓰러스트'], 'fw-hipthrust'],
  'fw-rdl': [['레그 컬'], 'tg-legcurl'], 'fw-db-rdl': [['레그 컬'], 'tg-legcurl'], 'fw-goodmorning': [['레그 컬'], 'tg-legcurl'], 'fw-bbrow': [['로우'], 'cb-row'] };
function backSafe() { return DB.settings.backSafe === true; }
function backAvoidGuess() {
  // a month or more of training with legs and back, and not one squat / deadlift / barbell row
  if (DB.settings.backSafe != null) return false;
  const ss = allSets().filter(x => !isCardioSet(x)), first = ss.length ? ss[0].date : today();
  if (daysBetween(first, today()) < 21 || new Set(ss.map(x => x.date)).size < 10) return false;
  return !ss.some(x => BACK_LIFT.has(x.eq)) && ss.some(x => x.m === '다리') && ss.some(x => x.m === '등');
}
function backSwap(id, avoid) {
  if (!backSafe() || !BACK_LIFT.has(id) || !BACK_TO[id]) return id;
  const [types, fb] = BACK_TO[id];
  // avoid: exercises already in the day (RDL → leg curl on a day that has leg curls takes a second curl machine)
  const pool = allEq().filter(x => (x.kind !== 'cardio' && !BACK_LIFT.has(x.id) && types.includes(typeOfEq(x)) && !(/바벨|barbell/i.test(x.name) && !/스미스|smith/i.test(x.name)) || x.id === fb) && !(avoid && avoid.has(gymSwap(x.id))));
  const best = pool.sort((a, b) => byUse(a, b) || (toolOf(a) === '머신' ? 0 : 1) - (toolOf(b) === '머신' ? 0 : 1))[0];
  return best ? best.id : fb;
}
function gymSwap(id) {
  const e = eqById(id); if (!e || gymHas(e)) return id;
  const t = typeOfEq(e), pool = allEq().filter(x => x.kind !== 'cardio' && typeOfEq(x) === t && x.m === e.m && gymHas(x));
  const best = pool.sort((a, b) => byUse(a, b) || (toolOf(a) === '머신' ? 0 : 1) - (toolOf(b) === '머신' ? 0 : 1))[0];
  return best ? best.id : id;
}
function gymHtml() {
  return `<div class="small muted" style="margin-bottom:8px">다니는 헬스장에 있는 머신을 눌러 체크하세요. 덤벨·바벨·케이블·맨몸은 어디나 있다고 보고, 이미 기록한 머신은 자동으로 포함돼요.</div>
    <div class="search"><input id="gym-q" type="search" placeholder="머신 검색 (예: 해머, 레그프레스)" value="${esc(state.gymQ || '')}" data-on="gym-q" autocomplete="off"></div>
    <div id="gym-list">${gymListHtml()}</div>
    <button class="btn primary block" style="margin-top:12px" data-act="sheet-close">완료</button>`;
}
function gymListHtml() {
  const G = DB.settings.gym || [], used = eqUse(), q = norm(state.gymQ || '');
  const machines = allEq().filter(e => toolOf(e) === '머신' && (!q || matchQ(searchText(e), q)));
  const brands = [...new Set(machines.map(e => e.brand))];
  return `<div class="small" style="margin:8px 0"><b class="num">${G.length}</b>개 체크 · 기록에서 자동 ${machines.filter(e => used[e.id] && !G.includes(e.id)).length}개</div>
    ${brands.map(b => { const list = machines.filter(e => e.brand === b), n = list.filter(e => G.includes(e.id) || used[e.id]).length;
      return `<details class="gymb" ${q || n ? 'open' : ''}><summary><b>${esc(b)}</b><span class="small muted">${n}/${list.length}</span></summary>
        <div class="gymchips">${list.map(e => { const on = G.includes(e.id), auto = !on && !!used[e.id]; return `<button class="chip ${on || auto ? 'on' : ''}" data-act="gym-toggle" data-eq="${esc(e.id)}" ${auto ? 'disabled' : ''}>${esc(e.name)}</button>`; }).join('')}</div></details>`; }).join('') || '<div class="empty">찾는 머신이 없어요</div>'}`;
}
function openGym() { state.gymQ = ''; openSheet('내 헬스장 기구', '어떤 머신이 있나요?', gymHtml(), { kind: 'gym' }); }
function openPicker() {
  if (!EQ_VIEWS.some(([v]) => v === state.eqView)) state.eqView = 'move';
  state.eqQ = ''; state.pkType = null;
  openSheet('운동 추가', '어떤 운동을 할까요?', pickerHtml(), { kind: 'picker' });
  renderEqList();
}

/* the region this exercise mainly works, if the last two weeks left it short or only indirectly worked */
function needRegionOf(e) {
  const need = memo('needRegs', () => { const RF = typeof recentRegionFindings === 'function' ? recentRegionFindings() : { out: [], lows: [] };
    return new Set(RF.lows.map(x => x.k).concat(RF.out.filter(f => ['indirect', 'none', 'thin'].includes(f.kind)).map(f => f.k))); });
  if (!need.size) return null;
  const R = regionsOf(e.name, typeOfEq(e), e.m, null), k = Object.keys(R).filter(r => R[r] >= 0.75 && need.has(r)).sort((a, b) => R[b] - R[a])[0];
  return k ? REGIONS[k] : null;
}
function eqRow(e, slim) {
  const last = lastSetOfEq(e.id);
  const fav = DB.fav.includes(e.id);
  const unit = e.kind === 'cardio' ? '' : `<span class="unitb">${unitFor(e.id)}</span>`;
  const use = eqUse()[e.id];
  const meta = last ? `최근 ${shortDate(last.date)} · ${fmtSetFull(last)}${use && use.n > 1 ? ` · 총 ${use.n}세트` : ''}` : e.custom ? `직접 추가 · ${typeOfEq(e)}` : slim ? '' : (e.kind === 'free' || e.kind === 'machine' ? `${typeOfEq(e)}` : '');
  const need = e.kind === 'cardio' ? null : needRegionOf(e);
  return `<div class="eqrow" data-act="open-set" data-eq="${esc(e.id)}">
    ${exIcon(e)}<div class="main">${slim ? '' : `<div class="b">${esc(e.brand)} ${unit}</div>`}<div class="nm">${esc(e.name)}${need ? ` <span class="needtag">${esc(need)} 채우기</span>` : ''}</div>${meta ? `<div class="meta">${esc(meta)}</div>` : ''}</div>
    <button class="star ${fav ? 'on' : ''}" data-act="fav" data-eq="${esc(e.id)}" aria-label="즐겨찾기"><svg viewBox="0 0 24 24" fill="${fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg></button>
  </div>`;
}

/* how often / how recently each piece of equipment was used */
function eqUse() {
  return memo('eqUse', () => { const u = {}; for (const s of allSets()) { const x = u[s.eq] || (u[s.eq] = { n: 0, last: '' }); x.n++; if (s.date > x.last) x.last = s.date; } return u; });
}
function byUse(a, b) {
  if (!!a.custom !== !!b.custom) return a.custom ? -1 : 1;
  const U = eqUse(), x = U[a.id], y = U[b.id];
  if (!!x !== !!y) return x ? -1 : 1;
  if (x && y && x.last !== y.last) return x.last < y.last ? 1 : -1;
  return x && y ? y.n - x.n : 0;
}
function renderEqList() {
  const box = $('#eqlist'); if (!box) return;
  const q = norm(state.eqQ), v = state.eqView, M = state.eqM, U = eqUse();
  const all = allEq();
  const groups = [];
  const mFilter = e => M === '전체' || e.m === M;
  const inView = e => v === 'all' ? true : v === 'machine' ? (e.kind === 'machine' || !!e.custom) : v === 'free' ? (e.kind === 'free' || e.kind === 'crossfit') : v === 'cardio' ? e.kind === 'cardio' : true;
  if (!q && v === 'move') { box.innerHTML = moveListHtml(all.filter(gymHas), M); return; }
  if (q) {
    // names that contain the words first, then matches through the movement / slang
    const hits = all.filter(e => matchQ(searchText(e), q)), byName = e => matchQ(`${e.name} ${e.brand}`, q) ? 0 : 1;
    groups.push(['검색 결과', hits.sort((x, y) => byName(x) - byName(y) || byUse(x, y))]);
  } else if (v === 'fav') {
    groups.push(['즐겨찾기', DB.fav.map(eqById).filter(Boolean)]);
  } else {
    // 1) everything I've used or added myself, most recent first
    const mine = all.filter(e => (U[e.id] || e.custom) && inView(e) && mFilter(e)).sort(byUse);
    const mineIds = new Set(mine.map(e => e.id));
    if (mine.length) groups.push(['내가 쓴 기구', mine]);
    // 2) the rest of the catalogue
    const rest = all.filter(e => !mineIds.has(e.id) && inView(e) && mFilter(e));
    if (v === 'all' || v === 'machine') {
      const pool = rest.filter(e => e.kind !== 'cardio');
      for (const m of STRENGTH_MUSCLES.concat(['전신'])) { const g = pool.filter(e => e.m === m); if (g.length) groups.push([m, g, m]); }
    } else if (v === 'free') {
      for (const [sec, label] of FREE_SECTORS) { const g = rest.filter(e => e.kind === 'free' && e.sector === sec); if (g.length) groups.push([label, g]); }
    } else if (v === 'cardio') {
      if (rest.length) groups.push([mine.length ? '다른 유산소' : '유산소', rest]);
    }
  }
  let h = '';
  // collapse long groups unless the user narrowed the list
  const collapse = !q && M === '전체' && v !== 'fav' && v !== 'cardio';
  state.eqOpen = state.eqOpen || {};
  for (const [label, items, m] of groups) {
    h += `<div class="eqgroup-h">${m ? mtag(m) : esc(label)}${label === '내가 쓴 기구' ? '<em>최근 순</em>' : ''}<span>${items.length}</span></div>`;
    const limit = collapse && !state.eqOpen[v + label] ? (label === '내가 쓴 기구' ? 8 : 4) : Infinity;
    const shown = items.slice(0, limit);
    h += shown.length ? shown.map(eqRow).join('') + (items.length > shown.length ? `<button class="btn sm ghost block" style="margin-bottom:6px" data-act="eq-more" data-k="${esc(v + label)}">${esc(label)} ${items.length - shown.length}개 더 보기</button>` : '') : `<div class="empty">${v === 'fav' ? '별(★)을 눌러 자주 쓰는 기구를 모아두세요.' : '결과가 없어요. 아래 "직접 추가"로 만들 수 있어요.'}</div>`;
  }
  box.innerHTML = h || `<div class="empty">결과가 없어요.</div>`;
}

function moveListHtml(all, M) {
  state.eqOpen = state.eqOpen || {};
  const U = eqUse();
  // step 2: the equipment for one movement — free weights and bodyweight first, machines by brand after
  if (state.pkType) {
    const T = state.pkType, items = all.filter(e => e.kind !== 'cardio' && typeOfEq(e) === T).sort((x, y) => byUse(x, y) || KIND_RANK(x) - KIND_RANK(y));
    const mine = items.filter(e => U[e.id] || e.custom), free = items.filter(e => !mine.includes(e) && toolOf(e) !== '머신').sort((a, b) => TOOL_ORDER.indexOf(toolOf(a)) - TOOL_ORDER.indexOf(toolOf(b))), mach = items.filter(e => !mine.includes(e) && toolOf(e) === '머신');
    let h = `<button class="linkbtn" data-act="pk-type" data-t="">← ${esc(M === '전체' ? '운동 목록' : mName(M) + ' 운동')}</button><div class="pk-title">${esc(tLabel(T))}</div>`;
    if (mine.length) h += `<div class="eqgroup-h">내가 쓴 기구<span>${mine.length}</span></div>` + mine.map(eqRow).join('');
    if (free.length) h += `<div class="eqgroup-h">${esc(toolsTxt(free))}<span>${free.length}</span></div>` + free.map(e => eqRow(e, true)).join('');
    if (mach.length) {
      const brands = [...new Set(mach.map(e => e.brand))];
      const open = state.eqOpen['m' + T] || (!free.length && !mine.length);
      h += `<div class="eqgroup-h">머신 · 브랜드별<span>${mach.length}</span></div>`;
      h += open ? brands.map(b => `<div class="pk-brand">${esc(b)}</div>` + mach.filter(e => e.brand === b).map(e => eqRow(e, true)).join('')).join('')
        : `<button class="btn block" data-act="eq-more" data-k="${esc('m' + T)}">머신 ${mach.length}개 보기 · ${esc(brands.slice(0, 3).join(', '))}${brands.length > 3 ? ' 등' : ''}</button>`;
    }
    return h;
  }
  // step 1: movements by body part
  let h = '';
  const mine = all.filter(e => e.kind !== 'cardio' && (U[e.id] || e.custom) && (M === '전체' || e.m === M)).sort(byUse);
  if (mine.length) {
    h += mineGroupedHtml(mine);
  }
  if (M === '전체') {
    // every part on one screen: its five best-known movements, the rest one tap away
    for (const m of STRENGTH_MUSCLES.concat(['전신'])) {
      const ts = typesOf(m, all); if (!ts.length) continue;
      h += `<div class="mcard"><div class="mh">${mtag(m)}</div><div class="mchips">${ts.slice(0, 5).map(({ t, items }) => items.length === 1
        ? `<button class="chip" data-act="open-set" data-eq="${esc(items[0].id)}">${esc(tLabel(t))}</button>`
        : `<button class="chip" data-act="pk-type" data-t="${esc(t)}">${esc(tLabel(t))}</button>`).join('')}${ts.length > 5 ? `<button class="chip more" data-act="eq-m" data-m="${esc(m)}">+${ts.length - 5} 더 보기</button>` : ''}</div></div>`;
    }
    return h;
  }
  for (const m of [M]) {
    const ts = typesOf(m, all); if (!ts.length) continue;
    const lim = M !== '전체' || state.eqOpen['t' + m] ? Infinity : 5;
    h += `<div class="eqgroup-h">${mtag(m)}<span>${ts.length}가지</span></div>`;
    const row = ({ t, items }) => {
      const used = items.some(e => U[e.id]);
      const kinds = toolsTxt(items);
      return items.length === 1 ? `<div class="typerow" data-act="open-set" data-eq="${esc(items[0].id)}"><b>${esc(tLabel(t))}</b><span>${esc(items[0].name)}</span></div>`
        : `<div class="typerow" data-act="pk-type" data-t="${esc(t)}"><b>${esc(tLabel(t))}${used ? ' <i class="usedot" aria-label="해본 운동"></i>' : ''}</b><span>${esc(kinds)} ›</span></div>`;
    };
    const SUB = TYPE_SUB[m];
    if (SUB) {
      const done = new Set();
      for (const [sl, list] of SUB) { const g = ts.filter(x => list.includes(x.t)); if (!g.length) continue; g.forEach(x => done.add(x.t)); h += `<div class="pk-sub">${esc(sl)}</div>` + g.map(row).join(''); }
      const rest = ts.filter(x => !done.has(x.t));
      if (rest.length) h += state.eqOpen['r' + m] || rest.length <= 2 ? `<div class="pk-sub">그 밖의 운동</div>` + rest.map(row).join('')
        : `<button class="btn sm ghost block" style="margin-top:10px" data-act="eq-more" data-k="${esc('r' + m)}">그 밖의 운동 ${rest.length}가지 (크로스핏 등)</button>`;
      continue;
    }
    h += ts.slice(0, lim).map(row).join('');
    if (ts.length > lim) h += `<button class="btn sm ghost block" style="margin-bottom:6px" data-act="eq-more" data-k="${esc('t' + m)}">${esc(mName(m))} ${ts.length - lim}가지 더 보기</button>`;
  }
  return h || '<div class="empty">결과가 없어요.</div>';
}

/* ---------- set entry sheet ---------- */
function openSetSheet(eqId, editId) {
  const e = eqOrRecord(eqId);
  if (!e) return;
  const type = typeOfEq(e);
  const fromPicker = !!(state.sheet && (state.sheet.kind === 'picker' || state.sheet.fromPicker));
  if (e.kind === 'cardio' || isCardioType(type)) {
    state.sheet = { kind: 'cardio', eq: eqId, e, fromPicker };
    openSheet(e.brand, e.name, cardioSheetHtml(e), state.sheet);
    return;
  }
  const u = unitFor(eqId);
  state.sheet = { kind: 'set', eq: eqId, e, u, fromPicker, rows: [] };
  buildRows(e);
  const d0 = dayRO(state.date);
  if (!editId && state.date === today() && !(d0.sets || []).some(x => !isCardioSet(x) && !isWalkImport(x)) && !(d0.wu || []).length && state.sheet.rows.length) {
    const S = state.sheet, fw = parseFloat((S.rows[0] || {}).w), step = eqStepOf(e, u) || (u === 'lb' ? 5 : 2.5);
    S.wrows = [{ w: fw > 0 ? Math.max(0, Math.round(fw * 0.5 / step) * step) : '', r: 10 }]; // day's first exercise: one warm-up set first
  }
  openSheet(e.brand, e.name, setSheetHtml(e), state.sheet);
}
/* the set table: rows still to do, prefilled from last session (set by set), the plan target, or today's last set */
function targetFor(eqId) {
  const plan = dayRO(state.date).plan, tg = plan && plan.tg && plan.tg[eqId], dl = deloadOn(state.date);
  const prev = dl ? dlPrev(eqId, state.date) : prevSessionOfEq(eqId, state.date);
  const n = tg ? tgSets(tg) : prev ? (dl ? Math.ceil(prev.sets.length / 2) : prev.sets.length) : 3; // deload: half the sets
  const m = tg && String(tg).match(/×\s*(\d+)/);
  return { n: Math.min(Math.max(n, 1), 10), reps: m ? +m[1] : null, prev };
}
const isBarbell = e => /바벨|barbell/i.test((e && e.name) || '') && !/스미스|smith/i.test((e && e.name) || '') && !(e && e.bw);
const T0reps = e => targetFor(e.id).reps || 0;
function rowFrom(src, u) { return src ? { w: !(+src.w > 0) ? '' : src.u === u ? +src.w : r1(fromKg(setKg(src), u)), r: +src.r } : { w: '', r: '' }; }
function buildRows(e, n) {
  const S = state.sheet, T = targetFor(e.id), todays = dayRO(state.date).sets.filter(x => x.eq === e.id);
  const want = n != null ? n : T.n, done = todays.length;
  const rows = [];
  for (let i = done; i < Math.max(want, done); i++) {
    const p = T.prev && T.prev.sets[Math.min(i, T.prev.sets.length - 1)];
    // follow last session set by set (warm-up 20 → work sets 40) while today matches it so far; once today differs, carry today's last weight
    const last = todays[todays.length - 1], pLast = T.prev && T.prev.sets[Math.min(todays.length - 1, T.prev.sets.length - 1)];
    const sameSoFar = last && pLast && Math.abs(setKg(last) - setKg(pLast)) < 0.6;
    const base = todays.length && !(sameSoFar && p) ? rowFrom(last, S.u) : rowFrom(p, S.u);
    if (!base.r && T.reps) base.r = T.reps;
    rows.push(base);
  }
  // coming from workout mode: the numbers that were on screen go into the next row, so switching views never changes them
  const fc = state.fxCarry; if (fc && fc.eq === e.id && rows[0]) { rows[0].w = fc.w > 0 ? fc.w : rows[0].w; rows[0].r = fc.r || rows[0].r; rows[0].touched = true; state.fxCarry = null; }
  // (2) a same-weight suggestion (reps to aim for) fills in by itself; only a weight change waits for 적용
  else if (!done && T.prev) { const sg = progressionHint(e, T.prev, S.u); if (sg && (sg.kind === 'reps' || sg.kind === 'hold') && !sg.next) for (const r of rows) if (Math.abs((+r.w || 0) - sg.w) < 0.01) r.r = sg.r; }
  if (!done && !T.prev && isBarbell(e)) for (const r of rows) if (r.w === '' || r.w == null) r.w = S.u === 'lb' ? 45 : 20; // first barbell session starts from the empty bar
  S.rows = rows;
}
/* ---------- grip (remembered per machine) ---------- */
// one arm at a time (유니래터럴 on) swaps to single-handle grips, remembered separately
const gripList = (e, g) => (sideOn(e.id) && GRIPS1[g]) ? GRIPS1[g] : GRIPS[g];
const gripKey = e => sideOn(e.id) ? e.id + '~1' : e.id;
function gripOf(e) {
  const g = gripGroup(typeOfEq(e), e.name); if (!g) return null;
  const L = gripList(e, g), pref = (DB.gripPref || {})[gripKey(e)];
  return L.some(x => x[0] === pref) ? pref : (L.find(x => !x[2]) || L[0])[0];
}
function gripHtml(e, type) {
  const g = gripGroup(type, e.name); if (!g) return '';
  const L = gripList(e, g), cur = gripOf(e), opt = L.find(x => x[0] === cur);
  return `<div class="grips"><div class="k">그립${L !== GRIPS[g] ? ' · 한 손' : ''} <span class="muted">— 고르면 쓰는 부위가 바뀌어요</span></div>
    <div class="gripchips">${L.map(([id, l]) => `<button class="${id === cur ? 'on' : ''}" data-act="set-grip" data-g="${id}"><svg viewBox="0 0 36 20" aria-hidden="true">${GRIP_ICON[id]}</svg><span>${l}</span></button>`).join('')}</div>
    <div class="note" style="margin-top:4px">${esc(opt[3])}</div>
    <details class="gripcmp"><summary>그립별로 쓰는 부위 비교</summary><div class="gc-row" style="grid-template-columns:repeat(${L.length === 3 ? 3 : 2},1fr)">${L.map(([id, l]) => {
      const R = regionsOf(e.name, type, e.m, id), view = g === 'lat' || g === 'row' ? 'back' : 'front';
      const main = Object.entries(R).filter(([, v]) => v >= 0.75).sort((a, b) => b[1] - a[1]).map(([k]) => REGIONS[k]).slice(0, 3).join(' · ');
      return `<div class="gc ${id === cur ? 'on' : ''}"><div class="gc-map">${bodySvg(view, R, 1, '')}</div><b>${esc(l)}</b><span class="small muted">${esc(main)}</span></div>`;
    }).join('')}</div><div class="note">진하게 칠한 곳이 그 그립에서 주로 쓰는 부위예요.</div></details></div>`;
}
function setSheetHtml(e) {
  hintShown = false;
  const S = state.sheet, type = typeOfEq(e);
  const prev = deloadOn(state.date) ? dlPrev(e.id, state.date) : prevSessionOfEq(e.id, state.date);
  const pr = prOfEq(e.id), tpr = prOfType(type);
  const todays = dayRO(state.date).sets.filter(s => s.eq === e.id);
  const fav = DB.fav.includes(e.id);
  const pl = dayRO(state.date).plan, dlx = pl && pl.dl && pl.dl[e.id] && !todays.length ? pl.dl[e.id] : null;
  const sg = dlx ? { kind: 'hold', w: dlx.u === S.u ? dlx.w : r1(fromKg(toKg(dlx.w, dlx.u), S.u)), r: dlx.r, why: '디로딩: 평소 무게, 세트 절반, 2–3회 남기고 끝내기' } : deloadOn(state.date) ? (todays.length ? null : dlHint(prev, S.u)) : progressionHint(e, prev, S.u);
  const prevTxt = i => { if (!prev) return '–'; const p = prev.sets[i]; return !p ? '–' : +p.w > 0 ? `${trimNum(p.u === S.u ? p.w : r1(fromKg(setKg(p), S.u)))}×${p.r}` : `${p.r}${isTimed(e) ? '초' : '회'}`; };
  const wPh = e.bw || BW_NEXT[e.id] ? '맨몸' : '0';
  const note = (DB.eqNote || {})[e.id] || '', showNote = !!note || S.noteOpen;
  const showTc = !!(state.tc && state.tc.eq === e.id) || S.tcOpen || !DB.settings.tcFold, gsOn = !!gsOf(state.date, e.id), side = sideOn(e.id);
  let top = '';
  if (sg) top += `<div class="infobox sugg ${sg.kind}"><div class="row between" style="gap:8px">
      <div><div class="k">오늘 추천</div><b class="num">${esc(sgTxt(sg, S.u, e))}</b><div class="small muted" style="margin-top:2px">${esc(sg.why)}</div></div>
      ${sg.next ? `<button class="btn sm primary" data-act="open-set" data-eq="${esc(sg.next)}">바꾸기</button>` : `<button class="btn sm primary" data-act="apply-sugg" data-w="${sg.w > 0 ? sg.w : ''}" data-r="${sg.r}">적용</button>`}</div></div>`;
  else if (!prev && !todays.length) top += e.bw || BW_NEXT[e.id] ? `<div class="infobox"><div class="k">첫 기록 · 맨몸</div>무게 칸은 비워두고 횟수만 넣으세요${isTimed(e) ? ' (횟수 칸 = 버틴 초)' : ''}. 가중 조끼·배낭을 메면 그 무게만 넣으면 돼요.</div>` : `<div class="infobox"><div class="k">첫 기록</div>${isBarbell(e) ? `빈 봉(${S.u === 'lb' ? '45lb' : '20kg'})부터 시작해서, 3–4회 남길 만큼 여유 있는 무게까지 올려보세요.` : `목표 횟수${T0reps(e) ? `(${T0reps(e)}회)` : ''}를 하고도 2–3회 더 할 수 있는 무게로 시작해보세요.`}</div>`;

  let more = '';
  if (sg && prev) more += `<div class="infobox"><div class="k">지난번 · ${esc(dateLabel(prev.date))}</div>${prev.sets.map(s => esc(fmtSetFull(s))).join(' · ')}</div>`;
  if (pr) more += `<div class="infobox"><div class="k">이 기구 최고 기록</div>${esc(fmtSetFull(pr))}${setE1(pr) ? ` · 추정 최대 ${r1(setE1(pr))}kg` : ''} <span class="small muted">(${shortDate(pr.date)})</span></div>`;
  if (tpr && tpr.eq !== e.id) {
    const te = eqById(tpr.eq) || { brand: tpr.brand, name: tpr.name };
    more += `<div class="infobox"><div class="k">같은 동작(${esc(type)}) 다른 기구 최고</div>${esc(te.brand)} ${esc(te.name)} — ${esc(fmtSetFull(tpr))}
      <div class="note">기구마다 무게 느낌이 달라 1:1 비교는 참고만 하세요.</div></div>`;
  }
  return `
    ${S.fromPicker ? '<button class="linkbtn" data-act="picker-open">← 다른 운동 고르기</button>' : ''}
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">${mtag(e.m)}<span class="mtag" style="--mc:var(--ink3)">${esc(type)}</span>
      <button class="btn sm ghost" style="margin-left:auto" data-act="eq-hist" data-eq="${esc(e.id)}">기록</button>
      <a class="btn sm ghost" href="${ytLink(`${e.name} 자세`)}" target="_blank" rel="noopener">▶ 자세</a>
      <button class="btn sm ghost" data-act="fav" data-eq="${esc(e.id)}">${fav ? '★' : '☆'} 즐겨찾기</button></div>
    ${prBannerHtml(e)}<div id="rest-box">${restBoxHtml()}</div>${S.rows.length && showTc ? `<div id="tc-card">${tcCardHtml(e)}</div>` : ''}${gsOn ? gsBarHtml(state.date, e) : ''}
    ${showNote ? `<input class="fx-note" style="margin:0 0 10px" type="text" maxlength="60" placeholder="메모 — 의자 4칸, 그립 넓게 등 (다음에도 보여요)" value="${esc(note)}" data-on="eq-note" data-eq="${esc(e.id)}">` : ''}
    ${top}
    <div class="row between cntrow" style="margin-top:12px;gap:8px">
      <div class="setcount"><span class="small muted">세트</span>${[3, 4, 5, 6].map(n => `<button class="${todays.length + S.rows.length === n ? 'on' : ''}" data-act="set-count" data-n="${n}">${n}</button>`).join('')}</div>
      ${side ? `<button class="sidetog on" data-act="side-tog" title="유니래터럴 (좌우 따로) 끄기">좌우 따로 ✓</button>` : ''}<div class="unitseg" title="기구에 적힌 단위로 고르세요"><button class="${S.u === 'kg' ? 'on' : ''}" data-act="set-unit" data-u="kg">kg</button><button class="${S.u === 'lb' ? 'on' : ''}" data-act="set-unit" data-u="lb">lb</button></div>
    </div>
    <div class="settable ${side ? 'lr-on' : ''}">
      <div class="st-h"><span>세트</span><span>지난번</span><span>${S.u}</span><span>${side ? '왼 / 오' : '회'}</span><span>완료</span></div>
      ${(dayRO(state.date).wu || []).filter(x => x.eq === e.id).map(x => `<div class="st-row done wu">
        <span class="n"><b class="wub">W</b></span><span class="pv">웜업</span><span class="wv num">${+x.w > 0 ? esc(trimNum(x.w)) : '–'}</span><span class="wv num">${esc(x.r)}</span>
        <button class="ck on" data-act="wu-undo" data-id="${esc(x.id)}" aria-label="웜업 완료 취소">✓</button></div>`).join('')}
      ${(S.wrows || []).map((r, j) => `<div class="st-row wu">
        <span class="n"><b class="wub">W</b></span><button class="pv wu-x" data-act="wrow-del" data-i="${j}" aria-label="웜업 줄 지우기">웜업 ✕</button>
        <input type="number" inputmode="decimal" step="any" placeholder="${wPh}" value="${r.w === '' ? '' : esc(trimNum(r.w))}" data-on="wrow-w" data-i="${j}" aria-label="웜업 무게">
        <input type="number" inputmode="numeric" placeholder="0" value="${r.r === '' ? '' : esc(r.r)}" data-on="wrow-r" data-i="${j}" aria-label="웜업 횟수">
        <button class="ck" data-act="wu-check" data-i="${j}" aria-label="웜업 완료">✓</button></div>`).join('')}
      ${todays.map((s, i) => `<div class="st-row done">
        <span class="n">${i + 1}${prFlags().has(s.id) ? '<b class="prb">PR</b>' : ''}</span><span class="pv">${esc(prevTxt(i))}</span>
        <input type="number" inputmode="decimal" step="any" placeholder="${wPh}" value="${+s.w > 0 ? esc(trimNum(s.w)) : ''}" data-on="done-w" data-id="${esc(s.id)}" aria-label="${i + 1}세트 무게">
        ${s.rR != null ? `<span class="lr num">${esc(s.rL)}<i>/</i>${esc(s.rR)}</span>` : `<input type="number" inputmode="numeric" value="${esc(s.r)}" data-on="done-r" data-id="${esc(s.id)}" aria-label="${i + 1}세트 횟수">`}
        <button class="ck on" data-act="row-undo" data-id="${esc(s.id)}" aria-label="${i + 1}세트 완료 취소">✓</button></div>`).join('')}
      ${S.rows.map((r, j) => { const i = todays.length + j; return `<div class="st-row ${j === 0 ? 'next' : ''}">
        <span class="n">${i + 1}</span><span class="pv">${esc(prevTxt(i))}</span>
        <input type="number" inputmode="decimal" step="any" placeholder="${wPh}" value="${r.w === '' ? '' : esc(trimNum(r.w))}" data-on="row-w" data-i="${j}" aria-label="${i + 1}세트 무게">
        ${sideOn(e.id) ? `<span class="lr2"><input type="number" inputmode="numeric" placeholder="왼" value="${r.r === '' ? '' : esc(r.r)}" data-on="row-r" data-i="${j}" aria-label="${i + 1}세트 왼쪽 횟수"><input type="number" inputmode="numeric" placeholder="오" value="${r.r2 == null || r.r2 === '' ? (r.r === '' ? '' : esc(r.r)) : esc(r.r2)}" data-on="row-r2" data-i="${j}" aria-label="${i + 1}세트 오른쪽 횟수"></span>` : `<input type="number" inputmode="numeric" placeholder="0" value="${r.r === '' ? '' : esc(r.r)}" data-on="row-r" data-i="${j}" aria-label="${i + 1}세트 횟수">`}
        <button class="ck" data-act="row-check" data-i="${j}" aria-label="${i + 1}세트 완료">✓</button></div>`; }).join('')}
    </div>
    <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button class="btn sm" data-act="row-add">+ 세트 추가</button><button class="btn sm ghost" data-act="wu-add">+ 웜업</button>${S.rows.length ? `<button class="btn sm ghost" data-act="row-del">− 마지막 줄 빼기</button>` : ''}${isLive(state.date) && todays.length && timerRemain() == null ? `<button class="btn sm" style="margin-left:auto" data-act="timer-start" data-s="${restFor(e.id)}">휴식 ${fmtSec(restFor(e.id))} 시작</button>` : ''}</div>
    <div class="preview" id="ss-prev">${nextPreview()}</div>
    ${(() => { const chips = [S.rows.length && !showTc ? '<button data-act="tc-open">▶ 페이스메이커 (숫자 세기)</button>' : '', !gsOn ? '<button data-act="gs-add">+ 슈퍼세트 (같이하기)</button>' : '', !side ? '<button data-act="side-tog">유니래터럴 (좌우 따로)</button>' : '', !showNote ? '<button data-act="note-open">메모</button>' : ''].filter(Boolean);
      if (!chips.length) return '';
      const nDay = trainedDays(), nEq = new Set(dayRO(state.date).sets.map(x => x.eq)).size;
      const hint = S.rows.length && !showTc && nDay >= 3 ? hintHtml('h_tc', '같은 템포로 숫자를 세줘요 — <b>▶ 페이스메이커 (숫자 세기)</b>') : !gsOn && nEq >= 4 ? hintHtml('h_gs', '쉬는 시간 줄이려면 두 운동을 번갈아 해보세요 — <b>+ 슈퍼세트 (같이하기)</b>') : '';
      return `${hint}<div class="tools"><span>도구</span>${chips.join('')}</div>`; })()}
    ${!S.rows.length && todays.length ? `<button class="btn primary block big" style="margin-top:10px" data-act="sheet-close">✓ ${todays.length}세트 완료 · 닫기</button>` : ''}
    <div class="ss-below">${gripHtml(e, type)}
    ${musclePeekHtml(e.name, type, e.m, false, gripOf(e))}</div>
    <details class="more" ${S.moreOpen ? 'open' : ''}>
      <summary>더 보기 · 최고 기록, 단위</summary>
      <div style="margin-top:10px">${more || '<div class="small muted">아직 비교할 기록이 없어요.</div>'}</div>
      <div class="note">단위는 기구에 적힌 대로(kg/lb) 고르면 돼요. 이 기구는 마지막 단위를 기억하고, 분석은 kg로 자동 환산해요.</div>
      ${e.custom ? `<button class="btn sm" style="margin-top:10px" data-act="custom-eq" data-id="${esc(e.id)}">기구 정보 수정</button>` : ''}
    </details>`;
}
function nextPreview() {
  const S = state.sheet; if (!S || S.kind !== 'set' || !S.rows.length) return '';
  const w = parseFloat(S.rows[0].w), r = parseInt(S.rows[0].r, 10);
  const plates = BARBELL.has(S.eq) && w > 0 ? plateText(w, S.u) : '';
  const kg = toKg(w || 0, S.u);
  return (r > 0 && kg > 0 ? `다음 세트 ${trimNum(w)}${S.u} × ${r}${S.u === 'lb' ? ` = ${r1(kg)}kg` : ''} · 추정 최대 ${r1(e1rm(kg, r))}kg` : '') + plates;
}
/* per-exercise rest and notes (Strong/Hevy-style): big lifts usually want longer rest than curls */
const restFor = id => (DB.eqRest || {})[id] || DB.settings.rest;
/* warm-up ramp before the first working set of a big lift (shown, not logged — it isn't training volume) */
function warmupTxt(id, w, u) {
  const e = eqById(id) || eqOrRecord(id); if (!e || !(w > 0)) return '';
  const kg = toKg(w, u), big = BARBELL.has(id) || COMPOUND.has(typeOfEq(e));
  if (!big || kg < 30) return '';
  const bar = BARBELL.has(id) ? (u === 'lb' ? 45 : 20) : 0, st = u === 'lb' ? 5 : 2.5, rd = v => Math.round(v / st) * st;
  const steps = []; if (bar) steps.push([bar, 10]);
  for (const [p, r] of kg >= 60 ? [[0.5, 8], [0.7, 5], [0.85, 2]] : [[0.5, 10], [0.75, 4]]) { const v = rd(w * p); if (v > (steps.length ? steps[steps.length - 1][0] : 0) && v < w) steps.push([v, r]); }
  return steps.length ? steps.map(([v, r]) => `${trimNum(v)}×${r}`).join(' → ') : '';
}
/* barbell plate math (per side) */
const BARBELL = new Set(['fw-bench', 'fw-incline-bb', 'fw-squat', 'fw-front', 'fw-deadlift', 'fw-sumo', 'fw-rdl', 'fw-hipthrust', 'fw-goodmorning', 'fw-ohp', 'fw-bbrow',
  'cf-powerclean', 'cf-squatclean', 'cf-hangclean', 'cf-powersnatch', 'cf-squatsnatch', 'cf-cnj', 'cf-thruster', 'cf-ohs', 'cf-frontsq', 'cf-pushpress', 'cf-pushjerk', 'cf-deadlift']);
function plateText(w, u) {
  const bar = u === 'lb' ? 45 : 20, sizes = u === 'lb' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
  if (w < bar) return `<div class="plates">빈 바(${bar}${u})보다 가벼워요</div>`;
  let side = (w - bar) / 2; const used = [];
  for (const p of sizes) while (side >= p - 1e-9) { used.push(p); side = Math.round((side - p) * 100) / 100; }
  const rest = side > 0.001 ? ` · ${trimNum(side * 2)}${u} 남음` : '';
  return `<div class="plates">한쪽 원판: <b>${used.length ? used.map(trimNum).join(' + ') : '없음'}</b> (바 ${bar}${u})${rest}</div>`;
}
/* double progression: same weight until every working set hits the same reps, then add a step */
/* bodyweight progression: when every set reaches the top reps, move to the harder variant (or add load) */
const BW_NEXT = {
  'bw-wallpush': ['bw-inclinepush', 15], 'bw-chairsquat': ['bw-squat', 15], 'bw-stepup': ['bw-bss', 15], 'bw-sidelunge': ['bw-bss', 12], 'bw-calf2': ['bw-calf', 25],
  'bw-squatreach': ['bw-squat', 15], 'bw-slrdl': [null, 12], 'bw-skater': [null, 12], 'bw-inchworm': [null, 10], 'bw-getup': [null, 4], 'bw-wgs': [null, 6],
  'bw-pronepull': [null, 15], 'bw-snowangel': [null, 15], 'bw-birddog': [null, 12], 'bw-shouldertap': [null, 24],
  'bw-inclinepush': ['fw-pushup', 15], 'bw-kneepush': ['fw-pushup', 15], 'fw-pushup': ['bw-declinepush', 20], 'bw-declinepush': [null, 20], 'bw-diamond': [null, 20],
  'bw-squat': ['bw-bss', 20], 'bw-jumpsquat': ['bw-bss', 15], 'bw-revlunge': ['bw-bss', 15], 'bw-bss': ['bw-pistol', 15], 'bw-pistol': [null, 10],
  'fw-glutebridge': ['fw-slbridge', 20], 'fw-slbridge': ['fw-slhipthrust', 15], 'fw-slhipthrust': [null, 20],
  'fw-invrow': ['bw-negpull', 15], 'bw-negpull': ['fw-pullup', 5], 'fw-pullup': [null, 12], 'fw-chinup': [null, 12],
  'bw-benchdip': ['fw-dips', 15], 'fw-dips': [null, 15], 'bw-pike': ['bw-wallhspu', 12], 'bw-wallhspu': [null, 10],
  'bw-sliderc': ['bw-nordic', 12], 'bw-nordic': [null, 8], 'bw-calf': [null, 25], 'bw-legraise': ['fw-hangleg', 15], 'fw-hangleg': [null, 15],
};
// "…으로/로": ㄹ받침과 받침 없음은 '로'
const ro = w => { const c = w.charCodeAt(w.length - 1), f = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0; return `"${w}"${f && f !== 8 ? '으로' : '로'}`; };
const isTimed = e => /회 = 초/.test(e.name || '');
function bwHint(e, ss) {
  const reps = ss.map(x => +x.r), minR = Math.min(...reps), maxR = Math.max(...reps);
  if (isTimed(e)) return { kind: minR >= 60 ? 'up' : 'reps', w: 0, r: minR + 10, why: `모든 세트 ${minR}초 이상 버텼어요. 10초씩 늘려가세요${minR >= 60 ? ' — 60초가 넘으면 더 어려운 자세(다리 들기, 팔 뻗기)로 바꾸는 게 나아요' : ''}.` };
  const [nx, top] = BW_NEXT[e.id] || [null, 15];
  if (minR >= top) {
    const ne = nx && eqById(nx);
    if (ne) return { kind: 'up', w: 0, r: Math.max(3, Math.round(top / 3)), next: nx, why: `모든 세트 ${minR}회 이상 — ${ro(ne.name)} 한 단계 올릴 때예요. 처음엔 몇 회 안 돼도 정상이고, 남은 세트는 지금 동작으로 채워도 돼요.` };
    return { kind: 'up', w: 0, r: maxR, why: `모든 세트 ${minR}회 이상이에요. 배낭·가중 조끼로 무게를 더하거나(무게 칸에 입력), 내려가는 속도를 3초로 늦춰서 강도를 올리세요.` };
  }
  if (maxR - minR >= 4) return { kind: 'hold', w: 0, r: maxR, why: `세트별 ${reps.join('·')}회로 떨어졌어요. 세트 사이를 조금 더 쉬고 모든 세트 ${Math.min(maxR, top)}회를 먼저 맞추세요.` };
  return { kind: 'reps', w: 0, r: Math.min(maxR + 1, top), why: `세트당 1–2회씩 늘려가세요 (지난번 ${reps.join('·')}회). ${top}회를 모든 세트에서 채우면 ${nx && eqById(nx) ? ro(eqById(nx).name) : '무게를 더해서'} 넘어가요.` };
}
const sgTxt = (sg, u, e) => sg.next ? `${eqById(sg.next).name} × ${sg.r}회` : sg.w > 0 ? `${trimNum(sg.w)}${u} × ${sg.r}회` : `맨몸 × ${sg.r}${e && isTimed(e) ? '초' : '회'}`;
/* ---------- my goal: the night before, look at last time and pick today's target in one tap per exercise ----------
   (a target someone sets for themselves gets followed far more than an auto hint shown mid-set) */
function setsLine(ss) { // 30kg 10 · 50kg 10×4 · 50kg 9
  const out = []; for (const x of ss) { const w = setKg(x) > 0 ? fmtSetW(x) : '맨몸', L = out[out.length - 1]; if (L && L.w === w && L.r === +x.r) L.n++; else out.push({ w, r: +x.r, n: 1 }); }
  return out.map(g => `${g.w} ${g.r}회${g.n > 1 ? ` ×${g.n}` : ''}`).join(', ');
}
function setsTxt(ss) { // 120lb × 10·10·10 → 130lb × 15·15
  const grp = []; for (const x of ss) { const g = grp[grp.length - 1]; if (g && Math.abs(setKg(g.s) - setKg(x)) < 0.01) g.r.push(x.r); else grp.push({ s: x, r: [x.r] }); }
  return grp.map(g => `${setKg(g.s) > 0 ? fmtSetW(g.s) : '맨몸'} × ${g.r.join('·')}`).join(' → ');
}
function goalOpts(id, T) {
  const e = eqById(id) || eqOrRecord(id), prev = prevSessionOfEq(id, T); if (!e || !prev) return null;
  const u = unitFor(id), ss = prev.sets.filter(x => !isCardioSet(x) && +x.r > 0); if (!ss.length) return null;
  const bwOnly = ss.every(x => !(setKg(x) > 0));
  const topKg = Math.max(...ss.map(setKg)), work = ss.filter(x => Math.abs(setKg(x) - topKg) < 0.01), reps = work.map(x => +x.r);
  const minR = Math.min(...reps), w = bwOnly ? 0 : r1(fromKg(topKg, u)), step = (DB.eqStep || {})[id + u] || (u === 'lb' ? 5 : /덤벨/.test(e.name) ? 2 : 2.5);
  const H = progressionHint(e, prev, u) || {};
  const o = [{ k: 'same', l: '그대로', w, r: minR }, { k: 'rep', l: H.kind === 'hold' ? '모든 세트' : '+1회', w, r: H.kind === 'hold' ? H.r : minR + 1, all: H.kind === 'hold' }];
  if (!bwOnly) o.push({ k: 'up', l: `+${trimNum(step)}${u}`, w: r1(w + step), r: Math.max(5, minR - 2) });
  const rec = H.kind === 'up' && !bwOnly ? 'up' : H.kind === 'hold' || H.kind === 'reps' ? 'rep' : 'rep';
  // last time, grouped by weight: 120lb × 10·10·10 → 130lb × 15·15
  return { e, u, prev, o, rec, last: `${shortDate(prev.date)} · ${setsTxt(ss)}` };
}
const goalTxt = (g, u) => `${g.w > 0 ? `${trimNum(g.w)}${g.u || u} × ` : ''}${g.r}회${g.all ? ' 모든 세트' : ''}`;
function goalOf(k, id) { const p = dayRO(k).plan; return p && p.goal && p.goal[id] || null; }
function goalMet(k, id) {
  const g = goalOf(k, id); if (!g) return false;
  const ss = (dayRO(k).sets || []).filter(s => s.eq === id), ok = s => +s.r >= g.r && (!(g.w > 0) || setKg(s) >= toKg(g.w, g.u) - 0.01);
  if (!g.all) return ss.some(ok);
  const heavy = ss.filter(s => !(g.w > 0) || setKg(s) >= toKg(g.w, g.u) - 0.01); return heavy.length >= 2 && heavy.every(ok); // "every set": two or more, none short
}
function goalSheetHtml(T) {
  const p = dayRO(T).plan, D = state.goalDraft || {};
  const rows = (p.eqs || []).map(id => {
    const G = goalOpts(id, T), e = eqById(id) || eqOrRecord(id); if (!e) return '';
    if (!G) return `<div class="goal-row"><div class="nm">${esc(e.name)}</div><div class="small muted">첫 기록 — 해보고 다음부터 목표를 잡아요</div></div>`;
    const cur = D[id];
    return `<div class="goal-row"><div class="nm">${esc(e.name)}</div><div class="small muted">지난번 ${esc(G.last)}</div>
      <div class="goal-chips">${G.o.map(o => { const on = cur && cur.w === o.w && cur.r === o.r && !!cur.all === !!o.all; return `<button class="${on ? 'on' : ''}" data-act="goal-pick" data-eq="${esc(id)}" data-w="${o.w}" data-r="${o.r}" data-u="${G.u}" data-all="${o.all ? 1 : ''}"><span class="small">${esc(o.l)}${o.k === G.rec ? ' ★' : ''}</span><b>${o.w > 0 ? `${trimNum(o.w)}×` : ''}${o.r}${o.all ? '씩' : ''}</b></button>`; }).join('')}
      <button class="${cur ? '' : 'on'} skip" data-act="goal-pick" data-eq="${esc(id)}" data-w="" data-r=""><span class="small">목표</span><b>없음</b></button></div></div>`;
  }).join('');
  const n = Object.keys(D).length;
  return `<div class="small muted" style="margin-bottom:8px">종목마다 하나만 고르세요. ★는 지난 기록 기준 추천이고 미리 골라뒀어요. 운동할 때 이 목표가 먼저 보이고, 달성하면 표시돼요.</div>${rows}
    <button class="btn primary block" style="margin-top:12px;padding:13px" data-act="goal-save" data-t="${T}">${n ? `목표 ${n}개 저장` : '목표 없이 저장'}</button>`;
}
function openGoalSheet(T) {
  const p = dayRO(T).plan; if (!p || !p.eqs || !p.eqs.length) return;
  state.goalDraft = Object.assign({}, p.goal || {});
  if (!p.goal) for (const id of p.eqs) { const G = goalOpts(id, T); if (G) { const o = G.o.find(x => x.k === G.rec); state.goalDraft[id] = Object.assign({ w: o.w, r: o.r, u: G.u }, o.all ? { all: true } : {}); } } // start from the suggestion
  openSheet('지난번 보고 하나씩', T === today() ? '오늘 목표' : `${shortDate(T)} 목표`, goalSheetHtml(T), { kind: 'goal', t: T });
}
function goalCountTxt(k) {
  const p = dayRO(k).plan, g = p && p.goal; if (!g) return '';
  const ids = Object.keys(g).filter(id => p.eqs.includes(id)); if (!ids.length) return '';
  return `목표 ${ids.filter(id => goalMet(k, id)).length}/${ids.length} 달성`;
}
/* back after 2+ weeks on this lift: no increase; redo the last weight and see how it goes (no automatic cut —
   strength mostly holds over a few weeks). Applied on top of whatever the rules below suggest. */
/* the day a hint is for: the open day, or the day a finish report is about (set around that call) */
let hintRef = null;
function progressionHint(e, prev, u) {
  const h = progressionCore(e, prev, u); if (!h || !prev || !prev.date) return h;
  const gap = Math.round((fromKey(hintRef || state.date || today()) - fromKey(prev.date)) / 864e5);
  if (gap < 14 || !(h.kind === 'up' || h.kind === 'reps')) return h;
  const ss = prev.sets.filter(x => !isCardioSet(x)), top = ss.reduce((a, x) => setKg(x) > setKg(a) ? x : a, ss[0]);
  const w = h.kind === 'up' && !isAssist(e) ? r1(h.w - eqStepOf(e, u)) : h.w;
  const rr = repRange(e, [+top.r || h.r]) || [1, 99], r = Math.max(rr[0], (+top.r || h.r) - 1); // a rep of room on the first day back
  return { kind: 'hold', w, r, gap, why: `이 운동은 ${gap}일 만이에요. 지난번 무게로 ${r}회 정도 다시 확인하고, 잘 되면 다음번에 올려요 (첫 세트는 2~3회 남기고 감 잡기).` };
}
/* one heavy top set and lighter back-off sets: progress the top set, leave the back-offs as they were */
function topSetHint(e, prev, u, ss, top) {
  if (!top || ss.length < 2 || !(+top.r > 0)) return null;
  const rr = repRange(e, [+top.r]); if (!rr) return null; const [lo, hi] = rr;
  const wNow = r1(fromKg(setKg(top), u)), step = eqStepOf(e, u), r = +top.r;
  const rir = top.rir != null ? +top.rir : null; // a grinder (RIR 0) at the top of the range waits a session; an easy one (2+) can go up early
  if (!isAssist(e) && ((r >= hi && (rir == null || rir >= 1)) || (rir != null && rir >= 2 && r >= lo))) return { kind: 'up', w: r1(wNow + step), r: lo, top: true, why: `가장 무거운 세트 ${trimNum(wNow)}${u}×${r}${rir != null ? ` (RIR ${rir})` : ''} — 한 단계 올려 ${lo}회부터. 나머지 세트는 지난번 그대로.` };
  return { kind: 'reps', w: wNow, r: Math.min(hi, r + 1), top: true, why: `가장 무거운 세트 ${trimNum(wNow)}${u}×${r} → ${Math.min(hi, r + 1)}회를 노려보세요. 나머지 세트는 지난번 그대로.` };
}
function progressionCore(e, prev, u) {
  if (!prev) return null;
  { const bw = prev.sets.filter(x => !isCardioSet(x) && !(setKg(x) > 0) && +x.r > 0); if (bw.length >= 2 && bw.length === prev.sets.filter(x => !isCardioSet(x)).length) return bwHint(e, bw); }
  const ss = prev.sets.filter(x => !isCardioSet(x) && setKg(x) > 0);
  if (ss.length < 2) return null;
  const topKg = Math.max(...ss.map(setKg));
  const work = ss.filter(x => Math.abs(setKg(x) - topKg) < 0.01);
  if (work.length < 2) return topSetHint(e, prev, u, ss, work[0]);
  const reps = work.map(x => +x.r), minR = Math.min(...reps), maxR = Math.max(...reps);
  const rirs = work.filter(x => x.rir != null).map(x => +x.rir);
  const rir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
  const wNow = r1(fromKg(topKg, u)) === Math.round(fromKg(topKg, u)) ? Math.round(fromKg(topKg, u)) : r1(fromKg(topKg, u));
  const step = eqStepOf(e, u);
  // double progression inside a rep range: add reps at the same weight up to the top, then add weight and drop to the bottom.
  // (the old rule raised the weight whenever every set had the same reps and took 2 reps off each time: 10 → 8 → 6 → 5 → 5…)
  const rr = repRange(e, reps); if (!rr) return null; const [lo, hi] = rr;
  const asst = isAssist(e);
  const jump = isAssist(e) ? 0 : step / Math.max(wNow, 0.1);
  const wantUp = (minR >= hi && (rir == null || rir >= 1)) || (rir != null && rir >= 2.5 && minR >= lo);
  if (wantUp && (jump <= 0.15 || minR >= hi + 2)) { // a big jump (light dumbbells: 8 → 10 kg is +25%) waits for two reps past the top
    if (asst) return { kind: 'up', w: Math.max(0, r1(wNow - step)), r: lo, why: `모든 세트 ${minR}회 — 보조를 ${trimNum(step)}${u} 줄여서(더 어렵게) ${lo}회부터 다시 쌓으세요.` };
    return { kind: 'up', w: r1(wNow + step), r: lo, why: rir != null && rir >= 2.5 && minR < hi ? `지난번 평균 RIR ${r1(rir)} — 여유가 있었어요. 한 단계 올리고 ${lo}회부터 다시 쌓으세요.` : `지난번 ${work.length}세트 모두 ${minR}회 — ${lo}–${hi}회 범위 꼭대기예요. 한 단계 올리고 ${lo}회부터 다시 쌓으세요.` };
  }
  if (wantUp) return { kind: 'reps', w: wNow, r: minR + 1, why: `다음 무게(+${trimNum(step)}${u})는 ${Math.round(jump * 100)}% 점프라 커요. 같은 무게로 ${hi + 2}회까지 쌓은 뒤 올리세요.` };
  if (maxR - minR >= 3 || (rir != null && rir < 0.5 && maxR > minR)) {
    // aim at the weak sets first: all sets to minR+2 (12·11·8·8 → 10 each), not straight to the best set's 12
    const tgt = Math.min(maxR, minR + 2);
    return { kind: 'hold', w: wNow, r: tgt, why: `지난번 세트별 ${reps.join('·')}회로 떨어졌어요. 같은 무게로 모든 세트 ${tgt}회 이상부터 맞추세요${tgt < maxR ? ` (그다음 ${maxR}회)` : ''}.` };
  }
  const tgt = Math.min(hi, minR + 1);
  return { kind: 'reps', w: wNow, r: tgt, why: `같은 무게로 모든 세트 ${tgt}회를 노려보세요 (지난번 ${reps.join('·')}회 · ${hi}회가 되면 무게를 올려요).` };
}
function eqStepOf(e, u) { return (DB.eqStep || {})[e.id + u] || (u === 'lb' ? 5 : (/덤벨/.test(e.name || '') ? 2 : 2.5)); }
/* rep range for double progression: compound lifts 8–12, single-joint 10–15; someone clearly training heavy (≤5 reps) keeps 3–5 */
function repRange(e, reps) {
  // 1) the plan's own range (3×6–10)
  const tg = ((dayRO(hintRef || state.date).plan || {}).tg || {})[e.id], m = tg && String(tg).match(/[×x]\s*(\d+)\s*[–-]\s*(\d+)/);
  if (m) return [+m[1], +m[2]];
  const t = String(typeOfEq(e) || e.type || ''), nm = (e.name || '') + ' ' + t;
  // 2) movement type (single-joint vs multi-joint, by name — TYPE_INFO.sec counts volume, it doesn't say how many joints move)
  const base = /레이즈|리어|델트/.test(nm) ? [12, 20]
    : /스윙|버피/.test(nm) ? [15, 20]
    : /컬|익스텐션|플라이|풀오버|암\s*풀다운|카프|크런치|어브덕|어덕|킥백|슈러그|펙덱|우드찹|트위스트|레그 레이즈/.test(nm) ? [10, 15]
    : /데드리프트/.test(nm) && !/루마니안|RDL/i.test(nm) ? [4, 8] : [8, 12];
  // 3) someone who trains this lift heavy keeps their scheme: median of the last sessions' reps
  const hist = allSets().filter(x => x.eq === e.id && setKg(x) > 0).slice(-18).map(x => +x.r).concat(reps || []).sort((a, b) => a - b);
  const med = hist.length ? hist[hist.length >> 1] : null;
  if (base[0] === 8 && med != null && med <= 5) return [med, med]; // 5×5-style: same reps, add weight each time it's done
  if (base[0] === 8 && med != null && med <= 7) return [5, 8];
  return base;
}
function cardioSheetHtml(e) {
  const todays = dayRO(state.date).sets.filter(s => s.eq === e.id);
  return `${state.sheet && state.sheet.fromPicker ? '<button class="linkbtn" data-act="picker-open">← 다른 운동 고르기</button>' : ''}${mtag('유산소')}
    <div class="grid2 field">
      <div><label class="flabel">시간 (분)</label><input id="cd-min" type="number" inputmode="decimal" min="1" placeholder="30"></div>
      <div><label class="flabel">거리 (km) · 선택</label><input id="cd-km" type="number" inputmode="decimal" step="0.1" placeholder="5"></div>
    </div>
    <div class="field"><label class="flabel">기계 표시 칼로리 · 선택</label><input id="cd-kcal" type="number" inputmode="numeric" placeholder="300"></div>
    <button class="btn primary block" style="margin-top:14px;padding:14px" data-act="cardio-add">기록 추가</button>
    ${todays.length ? `<div class="sec-h"><h2 style="font-size: 15px">이 날 기록</h2></div>${todays.map((s, i) => `<div class="setrow"><span class="n">${i + 1}</span><span class="w">${esc(fmtSetFull(s))}</span><span class="e"></span><button class="x" data-act="set-del" data-id="${esc(s.id)}">×</button></div>`).join('')}` : ''}`;
}
function refreshSetSheet() {
  const S = state.sheet; if (!S) return;
  const e = S.e || eqOrRecord(S.eq); if (!e) return;
  setSheetBody(S.kind === 'cardio' ? cardioSheetHtml(e) : setSheetHtml(e), true);
}

/* ---------- first-run tutorial ---------- */
const navIcon = t => { const b = document.querySelector(`nav button[data-tab="${t}"] svg`); return b ? b.outerHTML : ''; };
/* detailed help, shown in settings (the tutorial is the short version) */
const GUIDE = [
  ['새로 생긴 것', ['워치 알림(안드로이드 앱): 운동 모드를 켜면 알림이 떠요. 워치에서 알림의 세트 완료를 누르면 기록되고, 휴식이 끝나면 워치가 진동해요. 워치에 따로 설치할 건 없어요.', '앱 업데이트(안드로이드 앱): 새 버전이 나오면 오늘 화면 위에 업데이트 버튼이 떠요. 처음 한 번만 "이 출처 허용"을 켜면 그다음부턴 앱 안에서 받아요.', '눈바디 → Claude로 보내기: 이번·지난번 사진과 질문이 한 번에 Claude로 넘어가요. 사진은 정면·후면 두 장만 찍어요.', '잘못 친 숫자 막기: 무게 1000kg, 300회 같은 숫자는 저장하기 전에 다시 확인해요.', '내일 목표: 운동 끝나고 추천 카드에서 "내일 계획에 넣기" → 지난번 기록을 보고 종목마다 목표를 하나씩 골라요. 다음 날 운동 모드 맨 위에 그 목표가 먼저 보이고, 넘기면 달성 표시가 떠요.', '오늘만 바꾸기·슈퍼세트: 오늘 계획의 종목 옆 ⋯ → 다른 기구로 바꾸기(오늘만), 다음 종목과 슈퍼세트로 묶기, 계획에서 빼기.', '슈퍼세트는 운동 모드에서 A 끝나면 쉬지 않고 B로, B 끝나면 휴식 후 A로 돌아와요.', '몇 개 더?: 한 종목의 마지막 세트를 끝내면 "몇 개 더 할 수 있었어요?"를 한 번 물어봐요. 다음 목표와 분석이 정확해져요.', '종목 기록: 세트 기록의 "기록" 버튼, 분석 탭의 종목 줄을 누르면 그 종목의 무게 그래프와 지난 기록이 나와요.', '눈바디: 바디 탭에서 정면·후면 사진을 날짜별로 저장. 가이드 촬영은 지난 사진을 반투명하게 겹쳐 같은 자세로 찍게 해줘요. "Claude에게 평가받기"로 기록이 담긴 질문을 복사해 Claude에 붙여넣고, 받은 평가를 저장하면 다음에 이어서 봐줘요.', '운동 모드를 켜두면 화면이 꺼지지 않아요(안드로이드 크롬).', '설정 → 백업에서 엑셀로 내보내기, 내일 계획 카드에서 캘린더에 넣기.']],
  ['운동 기록', ['운동 탭 + 운동 추가 → 부위·이름으로 기구 찾기. 자주·최근에 쓴 기구와 직접 추가한 기구가 맨 위에 와요.', '세트 표: 세트 수(3–6)를 고르고, 한 세트 끝날 때마다 ✓. 무게·횟수는 앞 세트 값이 자동으로 채워지고, 다르게 했으면 숫자만 고쳐서 ✓.', '✓를 누르면 휴식 타이머가 돌아요(화면 오른쪽 위 시계). 마지막 세트를 체크하면 다음 운동 고르기 화면으로 넘어가요.', '지난번 기록과 "오늘 추천"(무게를 올릴 때인지)이 같이 보여요. kg/lb는 기구에 적힌 대로 고르면 분석은 kg로 환산돼요.', '등 운동·벤치·컬은 세트 표 위에서 그립(와이드·클로즈·V바·언더핸드 등)을 고를 수 있어요. 기구마다 마지막 그립을 기억하고, 그립에 따라 해부도·부위별 세트에 쓰는 부위가 다르게 들어가요.', '목록에 없는 기구는 "직접 추가" — 이름·브랜드를 보고 어느 부위를 쓰는지 앱이 판단해서 그림으로 보여주고 분석에 넣어요.', '운동이 끝나면 위쪽 "운동 마무리하기" — 오늘 쓴 부위를 해부도로 보여주고, 지난번 대비 기록·이번 주 볼륨·목표에 맞춘 피드백을 줘요. 더 하려면 "이어서 하기"로 취소하면 돼요.', '뒤로가기는 지금 열린 화면만 닫아요. 앱을 끄려면 첫 화면에서 두 번 누르세요.']],
  ['루틴', ['루틴: 맨 위 "추천"은 성별·목표에 맞춘 프로그램이에요. 아래에서 다른 프로그램도 전부 볼 수 있어요.', '프로그램을 시작하면 오늘 할 종목·세트가 계획으로 깔리고, 다음 날은 순서대로 다음 날짜 루틴이 나와요.', '"부위로 고르기"는 여러 프로그램에서 그 부위를 주로 하는 날만 모아서 보여줘요(예: 엉덩이).', '각 프로그램에 목표, 지킬 점, 참고 영상(유튜브 검색) 링크가 있어요. 오늘 한 운동은 이름을 붙여 내 루틴으로 저장할 수 있어요.']],
  ['기록을 넣으면 생기는 것 (분석 탭)', ['운동한 부위: 해부도에 이번 주(또는 4주) 많이 한 부위일수록 빨갛게. 주로 쓴 근육은 1세트, 같이 쓴 근육은 0.25–0.5세트로 계산해요.', '부위별 주간 세트: 최근 2주 평균. 연구가 효과적이라고 보는 근육당 주 10–20세트와 비교해요. 막대를 누르면 윗가슴·광배·햄스트링 같은 세부 부위가 나와요(세부는 참고용).', '목표에 맞춘 운동: 고른 목표(살 빼기·증량 등)에 따라 볼륨·무게 유지·유산소에 대한 조언이 달라져요.', '종목 구성 참고: 4주 기록에서 빠진 각도(인클라인, 레그 컬 등)를 짚어줘요. 강요가 아니라 참고예요.', '디로딩 판단: 8주 볼륨·컨디션 흐름을 보고 쉬어갈 때인지 알려줘요. 점진적 과부하: 기구별 추정 최대 무게가 오르는지 봐요.', '칼로리 소모: 운동 시간과 종류로 계산해요. 인바디가 있으면 제지방 기준, 없으면 키·나이·체중, 그것도 없으면 평균값을 써요.']],
  ['인바디', ['바디 탭에서 결과지 사진을 올리면 숫자를 읽어서 칸에 채워줘요. 잘못 읽힌 칸은 고치면 돼요(사진은 기기 안에서만 처리).', '체중·골격근량·체지방만 넣어도 되고, 내장지방·부위별 근육·위상각 등 추가 항목을 넣으면 그만큼 분석이 늘어요.', '체지방률·제지방지수·내장지방·복부지방률·근감소 지표 등을 논문 기준과 비교해서 풀어서 알려줘요. 성별·나이·키가 있어야 정확해요.', '목표를 고르면 하루 칼로리와 탄·단·지 목표가 계산돼요(살 빼기는 단백질을 더 높게). 2–3주 체중 추세를 보고 맞는 속도인지도 알려줘요.']],
  ['기록 탭 · 기타', ['기록 탭: 날짜별로 한 운동을 달력으로 보고, 지난 날짜를 눌러 수정할 수 있어요. 위쪽 ‹ › 로 날짜를 옮겨 지난 운동을 나중에 입력해도 돼요.', 'PR 보드(분석 탭 아래쪽): 같은 동작이면 브랜드가 달라도 같이 비교해요.', '기록은 이 기기(브라우저)에 저장돼요. 브라우저 데이터를 지우면 사라지니 주의하세요.']],
];
function guideHtml() {
  return GUIDE.map(([t, list]) => `<details class="guide"><summary>${t}</summary><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('');
}
/* tutorial steps: `at` = the real element to light up (everything else gets dimmed) */
function tutSteps() {
  const pf = DB.settings.profile || {}, gk = DB.settings.mode;
  return [
    { t: '오운완 시작 — 나에 맞추기', b: `<p style="margin-top:0">운동을 기록하면 부위, 무게 변화, 쉴 때까지 알아서 봐주는 앱이에요. <b>기록 1개면 시작돼요.</b> 나머지는 쓰다 보면 알려드릴게요.</p><p class="small muted">아래는 루틴 추천과 칼로리 계산에 쓰여요. 나중에 바디 탭에서 바꿀 수 있어요.</p>
      <div class="field"><label>성별</label><div class="seg">${[['f', '여성'], ['m', '남성']].map(([v, l]) => `<button class="${pf.sex === v ? 'on' : ''}" data-act="tut-sex" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field"><label>어디서 운동해요?</label><div class="seg">${PLACE_L.map(([v, l]) => `<button class="${pf.place === v ? 'on' : ''}" data-act="tut-place" data-v="${v}">${l}</button>`).join('')}</div>${pf.place === 'home' ? '<div class="note">기구 없이 하는 맨몸 루틴을 추천해요.</div>' : ''}</div>
      <div class="field"><label>운동 경력 — 스스로 판단해서 골라주세요</label><div class="seg">${EXP_OPTS.map(([, l], i) => `<button class="${pf.exp === i ? 'on' : ''}" data-act="tut-exp" data-v="${i}">${l}</button>`).join('')}</div>
        <div class="note">${pf.exp == null ? '꾸준히 운동한 기간 기준이에요. 쉬었다가 다시 시작하면 한 단계 낮게 고르세요.' : ['초급 루틴부터 추천해요. 동작을 익히면서 매번 조금씩 무게를 올리는 시기예요.', '초급 루틴부터 추천해요. 매번 조금씩 무게가 오른다면 아직 초급 루틴이 가장 효율적이에요.', '중급 루틴 위주로 추천해요. 주 단위로 증량·볼륨을 관리하는 시기예요.', '상급 루틴까지 추천해요. 고볼륨·강도 기법은 회복 관리가 같이 돼야 효과가 있어요.'][pf.exp]}</div></div>
      <div class="field"><label>일주일에 운동할 수 있는 횟수 (평균 또는 계획)</label><div class="seg">${Object.entries(FREQ_L).map(([v, l]) => `<button class="${pf.freq == v ? 'on' : ''}" data-act="tut-freq" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field"><label>목표</label><div class="chips goalchips">${GOAL_ORDER.map(v => `<button class="chip ${gk === v ? 'on' : ''}" data-act="tut-goal" data-v="${v}">${GOALS[v].l}</button>`).join('')}</div>
        ${GOALS[gk] ? `<div class="note">${esc(GOALS[gk].d)}</div>` : ''}</div>` },
    { at: 'main button[data-act="picker-open"]', tap: 1, t: '운동 추가', b: `<p><b>밝게 빛나는 "+ 운동 추가"를 직접 눌러보세요.</b></p><ul class="tut-ol"><li>실제로는 기구 목록이 열려요. 위에서 <b>부위</b>(가슴·등·하체…)를 고르거나 이름으로 검색하세요. 헬스장 기구의 브랜드(Hammer Strength, 뉴텍 등)로 찾아도 돼요.</li><li>한 번 쓴 기구는 다음부터 맨 위 "내가 쓴 기구"에 올라와요.</li><li>목록에 없으면 맨 아래 <b>직접 추가</b> — 이름만 넣으면 어느 부위를 쓰는지 앱이 판단해요.</li></ul>` },
    { t: '세트 기록 연습', practice: 1, b: `<p>기구를 고르면 이 표가 나와요. <b>세트를 했다고 치고 ✓를 차례로 눌러보세요.</b></p>
      <div class="tut-table">${[0, 1, 2].map(j => { const d = j < (state.tutCk || 0), nx = j === (state.tutCk || 0); return `<div class="r ${d ? 'done' : nx ? 'next' : ''}"><span>${j + 1}</span><span>40kg</span><span>${j === 2 ? 8 : 10}회</span><button class="ck ${d ? 'on' : ''}" ${nx ? 'data-act="tut-ck"' : 'disabled'} aria-label="${j + 1}세트 완료">✓</button></div>`; }).join('')}</div>
      ${(state.tutCk || 0) >= 3 ? `<div class="tut-ok">✓ 잘했어요! 실제로는 이 순간 다음 운동 고르기 화면이 열려요.</div>` : (state.tutCk || 0) ? `<div class="tut-ok soft">✓를 누르면 휴식 타이머가 돌아요(화면 위 시계). 다음 세트도 눌러보세요.</div>` : ''}
      <ul class="tut-ol"><li>무게·횟수는 앞 세트나 지난번 기록에서 미리 채워져요. 실제로 한 횟수가 다르면 숫자만 고치고 ✓.</li><li>운동 중에 바로 눌러도 되고, 끝나고 몰아서 기록해도 돼요.</li><li>무게를 올릴 때가 되면 "오늘 추천"으로 알려줘요.</li><li>다 끝나면 운동 탭 위쪽 <b>"✓ 오늘 운동 마무리하기"</b> — 오늘 쓴 부위 그림과 피드백이 나와요. 더 하고 싶으면 "이어서 하기".</li></ul>` },
  ];
}
function tutorialHtml(i) {
  const steps = tutSteps(), st = steps[i], last = i === steps.length - 1;
  return `<div class="tut"><div class="tut-prog"><div class="bar"><i style="width:${(i + 1) / steps.length * 100}%"></i></div><span class="tut-n">${i + 1}/${steps.length}</span></div>
    <h3>${st.t}</h3>${st.b}
    <div class="grid2" style="margin-top:14px">${i ? `<button class="btn" data-act="tut-go" data-i="${i - 1}">이전</button>` : `<button class="btn ghost" data-act="tut-end">건너뛰기</button>`}
      ${last ? `<button class="btn primary" data-act="tut-end" data-then="routines">루틴 고르러 가기</button>` : st.tap ? `<button class="btn ghost" data-act="tut-go" data-i="${i + 1}">눌렀다 치고 넘어가기</button>` : st.practice && (state.tutCk || 0) < 3 ? `<button class="btn" data-act="tut-go" data-i="${i + 1}">건너뛰고 다음</button>` : `<button class="btn primary" data-act="tut-go" data-i="${i + 1}">다음</button>`}</div>
    ${last ? `<button class="btn block ghost" style="margin-top:8px" data-act="tut-end">바로 기록 시작</button>` : ''}</div>`;
}
/* light up the real element; the card moves to the other half of the screen */
function tutSpot() {
  let sp = $('#tut-spot');
  if (!sp) { sp = document.createElement('div'); sp.id = 'tut-spot'; document.body.appendChild(sp); }
  const st = tutSteps()[state.tutI], el = st && st.at ? document.querySelector(st.at) : null, sh = $('#sheet');
  sp.dataset.act = '';
  if (!el) { sp.removeAttribute('style'); sp.className = 'none'; sh.classList.remove('top'); sh.style.maxHeight = '82vh'; return; }
  // things inside the page: scroll them near the top so the card fits underneath
  if (el.closest('main')) window.scrollBy(0, el.getBoundingClientRect().top - 72);
  const r = el.getBoundingClientRect(), pad = 6, H = innerHeight;
  const h = Math.min(r.height, H * 0.42); // a tall card only gets its top part lit
  Object.assign(sp.style, { top: `${r.top - pad}px`, left: `${r.left - pad}px`, width: `${r.width + pad * 2}px`, height: `${h + pad * 2}px` });
  sp.className = st.tap ? 'on tap' : 'on';
  sp.dataset.act = st.tap ? 'tut-tap' : '';
  const below = H - (r.top + h + pad) - 20, above = r.top - pad - 20;
  const top = above > below;
  sh.classList.toggle('top', top);
  sh.style.maxHeight = `${Math.max(240, top ? above : below)}px`;
}
function tutShow(i) { state.tutI = i; setSheetBody(tutorialHtml(i)); tutSpot(); }
function openTutorial(i = 0) {
  state.tutI = i; state.tutCk = 0; DB.settings.tutV = 2; save();
  if (state.tab !== 'workout' || state.date !== today()) { state.tab = 'workout'; state.date = today(); render(); }
  openSheet('사용법', '오운완 둘러보기', tutorialHtml(i), { kind: 'tutorial' });
  setTimeout(tutSpot, 30);
}

/* ---------- custom equipment sheet ---------- */
function openCustomEq(id) {
  const ex = id ? DB.customEq.find(e => e.id === id) : null;
  const m = ex ? ex.m : '다리';
  const name = ex ? ex.name : '';
  const auto = inferType(name, m);
  const defU = ex ? unitFor(ex.id) : DB.settings.unit;
  state.sheet = { kind: 'ceq', id: ex ? ex.id : null, typeTouched: !!ex, reg: ex && ex.reg ? Object.assign({}, ex.reg) : null };
  const typeOpts = TYPE_NAMES.map(t => `<option value="${esc(t)}" ${(ex ? ex.type : auto) === t ? 'selected' : ''}>${esc(t)}</option>`).join('');
  openSheet(ex ? '내 기구 수정' : '내 기구 추가', ex ? ex.name : '새 기구', `
    <div class="field"><label>기구 / 운동 이름</label><input id="ce-name" placeholder="예: 익스텐션, 스미스 인클라인" value="${esc(name)}" data-on="ce-infer"></div>
    <div class="field"><label>브랜드 · 선택</label><input id="ce-brand" data-on="ce-infer" placeholder="예: 뉴텍, Panatta" value="${esc(ex ? ex.brand : '')}"></div>
    <div class="grid2">
      <div class="field"><label>주 부위</label><select id="ce-m" data-on="ce-infer">${MUSCLES.map(x => `<option ${x === m ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label>기본 단위</label><select id="ce-u"><option value="kg" ${defU === 'kg' ? 'selected' : ''}>kg</option><option value="lb" ${defU === 'lb' ? 'selected' : ''}>lb</option></select></div>
    </div>
    <div class="field"><label>운동 패턴 (비교·분석 기준)</label><select id="ce-type" data-on="ce-type">${typeOpts}<option value="__self" ${ex && !TYPE_INFO[ex.type] ? 'selected' : ''}>독립 운동 (다른 기구와 비교 안 함)</option></select>
      <div class="note" id="ce-hint">${auto ? `이름과 부위로 <b>${esc(auto)}</b>(으)로 자동 분류했어요. ` : ''}같은 패턴의 기구끼리 PR·진행 상황을 함께 비교해요. 예) "뉴텍 익스텐션"(다리) ↔ Hammer Strength 레그 익스텐션.</div></div>
    <div class="field"><label>쓰는 부위 (이름·브랜드·패턴으로 자동 판단)</label>
      <button class="btn block" style="margin-bottom:8px" data-act="ce-photo">기구에 붙은 부위 스티커 찍어서 읽기</button>
      <input type="file" id="ce-file" accept="image/*" capture="environment" class="hidden" data-on="ce-file">
      <div class="small muted" id="ce-ocr" style="margin-bottom:6px"></div>
      <div id="ce-musc">${musclePeekHtml(name, ex ? ex.type : auto, m, false, null, ex && ex.reg) || '<div class="small muted">이름을 넣으면 어느 부위를 쓰는지 그림으로 보여드려요.</div>'}</div></div>
    <button class="btn primary block" style="margin-top:14px;padding:13px" data-act="ce-save">${ex ? '저장' : '추가하기'}</button>
    ${ex ? `<button class="btn block danger ghost" style="margin-top:8px" data-act="ce-del" data-id="${esc(ex.id)}">이 기구 삭제 (기록은 유지)</button>` : ''}`, state.sheet);
}

/* ===== tempo counter (페이스메이커), released 7.22.0: counts the reps out loud at a set tempo, up to the target and past it.
   It can't see the bar — it's a metronome you lift to. Tap anywhere to stop; the count you reached is recorded. ===== */
const TC_PRESETS = [['보통', [2, 0, 1]], ['느리게', [3, 1, 1]], ['빠르게', [1, 0, 1]], ['아주 느리게', [4, 0, 1]]];
const KO_NUM = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열하나', '열둘', '열셋', '열넷', '열다섯', '열여섯', '열일곱', '열여덟', '열아홉', '스물'];
const EN_NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
// recorded voices: ElevenLabs voice-library voices (credited in settings); the phone's speech voice is the fallback
const TC_VOICES = [
  { id: 'sko', l: 'Sekou · 한국어', pack: 'sko', lang: 'ko-KR', rate: 1.0, pitch: 0.7, go: '가자!', goal: '목표! 아직 안 끝났다!', more: '하나 더!', n: i => KO_NUM[i] || String(i) },
  { id: 'sen', l: 'Sekou · 영어', pack: 'sen', lang: 'en-US', rate: 0.95, pitch: 0.6, go: "Let's go!", goal: "That's the target!", more: 'One more!', n: i => EN_NUM[i] || String(i) },
  { id: 'mko', l: 'Frank · 한국어', pack: 'mko', lang: 'ko-KR', rate: 1.0, pitch: 0.8, go: '가자', goal: '목표 달성!', more: '하나 더!', n: i => KO_NUM[i] || String(i) },
  { id: 'en', l: 'Frank · 영어', pack: 'en', lang: 'en-US', rate: 0.95, pitch: 0.6, go: "Let's go!", goal: "That's the target! Keep pushing!", more: 'One more!', n: i => EN_NUM[i] || String(i) },
  { id: 'fko', l: 'Christina · 한국어', pack: 'fko', lang: 'ko-KR', rate: 1.0, pitch: 1.1, go: '시작', goal: '목표 달성!', more: '좋아요, 더 가요', n: i => KO_NUM[i] || String(i) },
  { id: 'fen', l: 'Christina · 영어', pack: 'fen', lang: 'en-US', rate: 1.0, pitch: 1.1, go: "Let's go", goal: "That's the target!", more: 'One more', n: i => EN_NUM[i] || String(i) },
  { id: 'jko', l: 'Jessica · 한국어', pack: 'jko', lang: 'ko-KR', rate: 1.0, pitch: 1.15, go: '시작!', goal: '목표 달성!', more: '좋아요, 더 가요!', n: i => KO_NUM[i] || String(i) },
  { id: 'jen', l: 'Jessica · 영어', pack: 'jen', lang: 'en-US', rate: 1.0, pitch: 1.15, go: "Let's go!", goal: "That's the target!", more: 'One more!', n: i => EN_NUM[i] || String(i) },
  { id: 'coach', l: '폰 기본 음성', lang: 'ko-KR', rate: 1.0, pitch: 1.0, go: '시작', goal: '목표 달성', more: '좋아요, 더 가요', n: i => KO_NUM[i] || String(i) },
  { id: 'beep', l: '삑 소리만 (메트로놈)', beep: true },
];
const tcVoice = () => TC_VOICES.find(v => v.id === DB.settings.tcVoice) || TC_VOICES[0];
const tcTempo = id => (DB.eqTempo || {})[id] || [2, 0, 1];
let tcAudio = null;
function tcBeep(f, ms, vol) {
  try { tcAudio = tcAudio || new (window.AudioContext || window.webkitAudioContext)(); const o = tcAudio.createOscillator(), g = tcAudio.createGain(), t = tcAudio.currentTime;
    o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(vol || 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (ms || 120) / 1000); o.connect(g); g.connect(tcAudio.destination); o.start(t); o.stop(t + (ms || 120) / 1000 + 0.02); } catch (e) {}
}
/* recorded voice packs (voice/<pack>/n1..n30, go, left, right, goal, more): real voice clips, the phone's speech voice only as a fallback */
const TC_KEYS = [...Array(30)].map((_, i) => 'n' + (i + 1)).concat(['go', 'left', 'right', 'goal', 'more']);
const tcPacks = {};
function tcPackLoad(v) {
  if (!v || !v.pack) return Promise.resolve();
  if (tcPacks[v.pack]) return tcPacks[v.pack].ready;
  const P = { buf: {} }; tcPacks[v.pack] = P;
  try { tcAudio = tcAudio || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return (P.ready = Promise.resolve()); }
  P.ready = Promise.all(TC_KEYS.map(k => fetch(`voice/${v.pack}/${k}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => new Promise((ok, no) => tcAudio.decodeAudioData(b, ok, no))).then(b => { P.buf[k] = b; }).catch(() => {})));
  return P.ready;
}
function tcKeyOf(v, text) {
  for (let i = 1; i <= 30; i++) if (v.n(i) === text) return 'n' + i;
  if (text === v.go) return 'go'; if (text === v.goal) return 'goal'; if (text === v.more) return 'more';
  if (/^(왼쪽|Left side)$/.test(text)) return 'left'; if (/^(오른쪽|Right side)$/.test(text)) return 'right';
  return null;
}
let tcSrc = null;
function tcClip(v, text) {
  const P = v.pack && tcPacks[v.pack], k = P && tcKeyOf(v, text), b = k && P.buf[k]; if (!b) return false;
  try { if (tcAudio.state === 'suspended') tcAudio.resume(); if (tcSrc) try { tcSrc.stop(); } catch (e) {}
    const s = tcAudio.createBufferSource(); s.buffer = b; s.connect(tcAudio.destination); s.start(); tcSrc = s; return true; } catch (e) { return false; }
}
function tcSaySeq(list, gap) { list.forEach((t, i) => setTimeout(() => tcSay(t), i * (gap || 750))); }
function tcSay(text) {
  const v = tcVoice(); if (v.beep || !text) return;
  if (v.pack) { if (tcClip(v, text)) return; tcPackLoad(v); }
  if (isNative && P.TextToSpeech) { P.TextToSpeech.speak({ text, lang: v.lang, rate: v.rate, pitch: v.pitch, volume: 1, queueStrategy: 0 }).catch(() => {}); return; }
  try { const u = new SpeechSynthesisUtterance(text); u.lang = v.lang; u.rate = v.rate; u.pitch = v.pitch; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}
function tcStart(i) {
  const S = state.sheet; if (!S || S.kind !== 'set') return; const row = S.rows[i]; if (!row) return;
  const target = parseInt(row.r, 10) || 10;
  state.tc = { i, eq: S.eq, target, count: 0, phase: 'prep', left: 3, paused: false, side: sideOn(S.eq) ? 'L' : null }; tcKeys(true); tcPackLoad(tcVoice()); if (!DB.settings.tcUsed) { DB.settings.tcUsed = 1; markSeen('h_tc'); save(); }
  try { tcAudio = tcAudio || new (window.AudioContext || window.webkitAudioContext)(); if (tcAudio.state === 'suspended') tcAudio.resume(); } catch (e) {}
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { state.tcLock = l; }).catch(() => {}); } catch (e) {}
  tcRender(); tcTick();
}
// one step = one second of prep, or one phase of a rep (down / hold / up)
function tcTick() {
  const T = state.tc; if (!T || T.paused) return; clearTimeout(T.h);
  const [d, h, u] = tcTempo(T.eq), v = tcVoice();
  if (T.phase === 'prep') {
    if (T.left > 0) { tcBeep(660, 90, 0.18); if (!v.beep) tcSay(v.n(T.left)); T.left--; tcRender(); T.h = setTimeout(tcTick, 1000); return; }
    tcSay(T.side ? (T.side === 'L' ? (v.lang === 'en-US' ? 'Left side' : '왼쪽') : (v.lang === 'en-US' ? 'Right side' : '오른쪽')) : v.go); T.phase = d ? 'down' : h ? 'hold' : 'up';
  } else if (T.phase === 'down') T.phase = h ? 'hold' : 'up';
  else if (T.phase === 'hold') T.phase = 'up';
  else if (T.phase === 'up') {
    T.count++;
    if (T.count === T.target) { tcSay(v.goal); tcBeep(990, 380, 0.3); haptic(400); }
    else if (T.count > T.target) { tcSay(v.beep ? '' : v.n(T.count)); tcBeep(880, 140, 0.25); }
    else { tcSay(v.n(T.count)); if (v.beep) tcBeep(880, 120, 0.25); else haptic(40); }
    T.phase = d ? 'down' : h ? 'hold' : 'up';
  }
  const dur = { down: d, hold: h, up: u }[T.phase] || 1;
  if (T.phase === 'down') tcBeep(440, 90, 0.12); else if (T.phase === 'up') tcBeep(620, 90, 0.12);
  T.until = Date.now() + dur * 1000; tcRender(); T.h = setTimeout(tcTick, dur * 1000);
}
function tcPreview() {
  clearTimeout(state.tcTry); if (state.tcTry) { state.tcTry = null; tcRender(); return; }
  const S = state.sheet; if (!S) return; const [d, h, u] = tcTempo(S.eq), v = tcVoice();
  try { tcAudio = tcAudio || new (window.AudioContext || window.webkitAudioContext)(); if (tcAudio.state === 'suspended') tcAudio.resume(); } catch (e) {}
  const steps = []; for (let n = 1; n <= 2; n++) { if (d) steps.push([d, () => tcBeep(440, 90, 0.14)]); if (h) steps.push([h, () => {}]); steps.push([u, () => tcBeep(620, 90, 0.14)]); steps.push([0, () => { tcSay(v.n(n)); if (v.beep) tcBeep(880, 120, 0.25); }]); }
  let k = 0; const go = () => { if (k >= steps.length) { state.tcTry = null; tcRender(); return; } const [sec, f] = steps[k++]; f(); state.tcTry = setTimeout(go, sec * 1000); };
  state.tcTry = 1; tcRender(); go();
}
function tcStop(record) {
  const T = state.tc; if (!T) return;
  if (record && T.side === 'L') { clearTimeout(T.h); T.cL = T.count; T.side = 'R'; T.count = 0; T.phase = 'prep'; T.left = 3; T.paused = false; tcRender(); tcTick(); return; } // left done → right side
 clearTimeout(T.h); state.tc = null; tcKeys(false);
  try { if (state.tcLock) state.tcLock.release(); } catch (e) {} state.tcLock = null;
  try { if (P.TextToSpeech) P.TextToSpeech.stop().catch(() => {}); else speechSynthesis.cancel(); } catch (e) {}
  const S = state.sheet;
  if (record && T.count > 0 && S && S.kind === 'set' && S.eq === T.eq && S.rows[T.i]) {
    if (T.side === 'R') { S.rows[T.i].r = T.cL; S.rows[T.i].r2 = T.count; } else S.rows[T.i].r = T.count; const [d, h, u] = tcTempo(T.eq);
    state.lastSetAt = 0; ACT['row-check']({ dataset: { i: String(T.i), zok: '1' } });
    toast(`${T.side === 'R' ? `왼${T.cL}/오${T.count}` : T.count}회 기록 · ${T.count >= T.target ? '목표 달성' : `목표 ${T.target}회`} · 긴장 시간 ${Math.round(T.count * (d + h + u))}초`);
  } else refreshSetSheet();
}
// only the card is redrawn each beat — the rest of the set table (and anything being typed) stays put
function tcRender() { const el = document.getElementById('tc-card'), S = state.sheet; if (!el || !S) return; const e = S.e || eqOrRecord(S.eq); if (e) el.innerHTML = tcCardHtml(e); }
function tcCardHtml(e) {
  const T = state.tc && state.tc.eq === e.id ? state.tc : null, tp = tcTempo(e.id), v = tcVoice(), per = tp[0] + tp[1] + tp[2];
  const S = state.sheet, target = T ? T.target : parseInt((S && S.rows[0] || {}).r, 10) || 10;
  const sub = `1회당 ${per}초 · 가기 ${tp[0]}초${tp[1] ? ` · 멈춤 ${tp[1]}초` : ''} · 돌아오기 ${tp[2]}초`;
  const presets = `<div class="tc-pre">${TC_PRESETS.map(([l, t]) => `<button class="${t.join() === tp.join() ? 'on' : ''}" data-act="tc-tempo" data-t="${t.join(',')}">${l}</button>`).join('')}<button class="${state.tcEdit ? 'on' : ''}" data-act="tc-edit">직접</button></div>`;
  const steps = state.tcEdit ? `<div class="tc-steps">${['가기', '멈춤', '돌아오기'].map((l, j) => `<div><span>${l}</span><button data-act="tc-step" data-j="${j}" data-d="-1">−</button><b class="num">${tp[j]}초</b><button data-act="tc-step" data-j="${j}" data-d="1">+</button></div>`).join('')}</div>` : '';
  const voice = `<div class="tc-foot"><button class="tc-try ${state.tcTry ? 'on' : ''}" data-act="tc-preview">${state.tcTry ? '■ 그만 듣기' : '▶ 템포 듣기'}</button><button class="linkbtn" data-act="tc-voice-go">목소리 ${esc(v.l)} · 바꾸기</button></div>`;
  tcPackLoad(tcVoice()); // decode the recorded voice ahead of the first count
  const rr = null, rest = rr != null ? `<div class="tc-rest" id="tc-rest"><div><span>${DB.timer.paused != null ? '휴식 멈춤' : '휴식 중'}</span><b class="num" id="tc-rest-t">${fmtSec(Math.ceil(rr))}</b></div><i><i id="tc-rest-p" style="width:${Math.min(100, (1 - rr / (DB.timer.dur || 1)) * 100)}%"></i></i><div class="tc-rest-b"><button data-act="tc-rest-add">+15초</button><button data-act="tc-rest-skip">바로 시작</button></div></div>` : '';
  if (!T) return `<div class="tc-card idle">${rest}<div class="tc-h"><b>페이스메이커</b><span>숫자 세기 · 목표 ${target}회</span><button class="linkbtn tc-fold" data-act="tc-fold">접기</button><button class="btn sm primary" data-act="tc-start">▶ 시작</button></div>
    <div class="tc-sub">${sub}</div>${presets}${steps}${voice}</div>`;
  const ph = T.phase === 'prep' ? `준비 ${T.left || ''}` : T.paused ? '일시정지' : T.phase === 'hold' ? '멈춤' : '', over = T.count >= T.target;
  return `<div class="tc-card run ${over ? 'over' : ''} ${T.phase}"><div class="tc-h"><b>${esc(e.name)}${T.side ? ` · ${T.side === 'L' ? '왼쪽' : '오른쪽'}` : ''}</b><span class="tc-badge">${over ? '목표 달성' : '운동 중'}</span></div>
    <div class="tc-big num">${String(T.count).padStart(2, '0')} <i>/ ${T.target}</i></div>
    <div class="tc-ph">${ph}</div>
    <div class="tc-bar"><i style="width:${Math.min(100, T.count / T.target * 100)}%"></i></div>
    <div class="tc-sub">${sub} · ${esc(v.l)}${over ? ' · 더 하면 계속 세어요' : ''}</div>
    ${T.paused ? `<div class="tc-num"><span>${T.side ? (T.side === 'L' ? '왼쪽' : '오른쪽') + ' ' : ''}몇 회 했어요?</span><input id="tc-num" type="number" inputmode="numeric" min="0" value="${T.count}" data-on="tc-num" aria-label="횟수 직접 입력"><button class="btn primary sm" data-act="tc-end">${T.side === 'L' ? '오른쪽으로' : '이 숫자로 기록'}</button></div>` : ''}
    <div class="tc-ctl"><button data-act="tc-pause">${T.paused ? '계속' : '일시정지'}</button><button data-act="tc-adj" data-d="-1">−1</button><button data-act="tc-adj" data-d="1">+1</button><button class="end" data-act="tc-end">${T.side === 'L' ? `왼쪽 끝 · 오른쪽으로 (${T.count}회)` : `종료 · ${T.side === 'R' ? `왼${T.cL}/오${T.count}` : `${T.count}회`} 기록`}</button></div>
    <button class="linkbtn tc-cancel" data-act="tc-cancel">기록 안 하고 취소</button></div>`;
}

/* earphone button (one press) pauses / resumes the counter — phone app only */
function tcKeys(on) { try { if (P.WearBridge && P.WearBridge.mediaKeys) P.WearBridge.mediaKeys({ on }).catch(() => {}); } catch (e) {} }

/* rest countdown in the set table: its own box, independent of the pacemaker */
function restBoxHtml() {
  const rr = timerRemain(); if (rr == null) return '';
  return `<div class="tc-rest" id="tc-rest"><div><span>${DB.timer.paused != null ? '휴식 멈춤' : '휴식 중'}</span><b class="num" id="tc-rest-t">${fmtSec(Math.ceil(rr))}</b></div><i><i id="tc-rest-p" style="width:${Math.min(100, (1 - rr / (DB.timer.dur || 1)) * 100)}%"></i></i><div class="tc-rest-b"><button data-act="tc-rest-add">+15초</button><button data-act="tc-rest-skip">바로 시작</button></div></div>`;
}
function restRender() { const b = document.getElementById('rest-box'); if (b) b.innerHTML = restBoxHtml(); }
