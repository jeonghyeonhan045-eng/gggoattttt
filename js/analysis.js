/* 오운완 — analysis engine: rotation, progression, volume, deload, habits. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   10. ANALYSIS ENGINE (rule-based, thresholds from the references in data.js)
   ===================================================================== */
function weekRange(w, end) { end = end || today(); return [addDays(end, -7 * w - 6), addDays(end, -7 * w)]; }

/* ONE way to count sets, used by every screen: working sets only (ramp-ups out), main mover 1, helper 0.5, minor 0 (Pelland 2026).
   Periods are "최근 7일" (rolling, weekRange(0)) or a per-week average, always labelled. */
const VOL_NOTE = '본세트만 세요 · 주로 쓰면 1, 도우면 0.5세트.';
/* warm-ups don't count as hard sets: a weighted set under 60% of that exercise's top set the same day is left out of volume */
/* working sets: drop only the ramp-up — lighter sets (under 70% of the day's top) done BEFORE the first heavy set of that
   exercise. Back-off and drop sets after it, and light high-rep work as its own exercise, stay (low load near failure
   still builds muscle). Warm-up rows are stored apart and never reach here. */
function workSets(sets) {
  const g = {}; for (const s of sets) if (!isCardioSet(s)) (g[s.date + '|' + s.eq] = g[s.date + '|' + s.eq] || []).push(s);
  const ramp = new Set();
  for (const list of Object.values(g)) {
    const top = Math.max(...list.map(setKg)); if (!(top > 0)) continue;
    const ord = list.slice().sort((a, b) => (a.t || 0) - (b.t || 0));
    for (const s of ord) { if (setKg(s) >= 0.9 * top) break; if (setKg(s) < 0.7 * top) ramp.add(s); }
  }
  return sets.filter(s => !ramp.has(s));
}
function muscleVolume(sets) {
  const vol = {}, direct = {}, days = {};
  for (const m of STRENGTH_MUSCLES) { vol[m] = 0; direct[m] = 0; days[m] = new Set(); }
  for (const s of workSets(sets)) {
    if (isCardioSet(s)) continue;
    const info = TYPE_INFO[s.type] || {};
    if (vol[s.m] != null) { vol[s.m] += 1; direct[s.m] += 1; days[s.m].add(s.date); }
    // Pelland 2024: indirect sets count as half; minor helpers (0.25) aren't counted
    for (const [m, v] of Object.entries(info.sec || {})) if (vol[m] != null && m !== s.m && v >= 0.5) vol[m] += 0.5;
  }
  return { vol, direct, days };
}

/* ---------- what to train next ----------
   A muscle counts as recovered 2+ days after it was last trained directly (48h is the usual guide for
   the same muscle). Among the classic splits whose muscles are all recovered, pick the one that is
   furthest below 10 sets for the last 7 days, then the one rested longest. */
const SPLITS = [
  { k: 'push', l: '가슴 · 어깨 · 삼두', ms: ['가슴', '어깨'], acc: '팔', accRe: /트라이|삼두|푸시다운|스컬|오버헤드.*익스텐션|딥/ },
  { k: 'pull', l: '등 · 이두', ms: ['등'], acc: '팔', accRe: /컬/ },
  { k: 'legs', l: '하체 · 코어', ms: ['다리'], acc: '코어' },
  // a shoulder day of its own (side/rear delts barely work in chest pressing — Campos 2020)
  { k: 'shoulder', l: '어깨 · 팔', ms: ['어깨'], acc: '팔' },
];
function lastTrained(m, before) {
  // a day counts only with 3+ real sets for that part: shrugs (upper traps) or a couple of finishing sets
  // after a shoulder day don't tire the back the way a back day does, so they don't push the back day out
  const n = {};
  for (const s of allSets()) if (s.m === m && !isCardioSet(s) && s.date < before && typeOfEq(eqOrRecord(s.eq) || { name: '' }) !== '슈러그') n[s.date] = (n[s.date] || 0) + 1;
  // …and it must be a real share of that day too: 3–4 sets of pullovers on a 25-set chest day don't make it a back day
  let last = null; for (const d in n) { const tot = (dayRO(d).sets || []).filter(x => !isCardioSet(x)).length; if (n[d] >= 3 && (n[d] >= 6 || n[d] / tot >= 0.25) && (!last || d > last)) last = d; }
  return last;
}
/* the person's own rotation: find the last time they trained what they trained most recently,
   and suggest what came after it then (back → chest → legs → shoulders·arms → …) */
function dayLabelMs(k) {
  const ss = (dayRO(k).sets || []).filter(s => !isCardioSet(s) && s.m !== '코어'), n = {};
  for (const s of ss) n[s.m] = (n[s.m] || 0) + 1;
  const tot = ss.length; if (tot < 3) return null;
  const ms = STRENGTH_MUSCLES.filter(m => (n[m] || 0) / tot >= 0.25);
  ms.main = STRENGTH_MUSCLES.reduce((a, m) => (n[m] || 0) > (n[a] || 0) ? m : a, ms[0]); // the day's biggest part
  return ms;
}
function ownOrder(T) {
  let days = []; for (let k = addDays(T, -35); k < T; k = addDays(k, 1)) { const ms = dayLabelMs(k); if (ms && ms.length) days.push({ k, ms, sig: ms.main }); } // a day goes by its main part (등 vs 등·팔 is the same back day)
  // the parts this person rotates through: main parts seen at least twice (a one-off arm day isn't part of the order)
  const cnt = {}; for (const d of days) cnt[d.sig] = (cnt[d.sig] || 0) + 1;
  days = days.filter(d => cnt[d.sig] >= 2 || !SMALL_PART.has(d.sig)); // a big part counts from its first day (new users have one round)
  const P = [...new Set(days.map(d => d.sig))];
  if (P.length < 2 || days.length < P.length + 1) return null;
  // their order, from what usually follows what (one swapped week doesn't rewrite it)
  const tr = {}; for (let i = 1; i < days.length; i++) if (days[i].sig !== days[i - 1].sig) { const key = days[i - 1].sig + '>' + days[i].sig; tr[key] = (tr[key] || 0) + 1 + i / days.length; }
  const order = [days[0].sig];
  while (order.length < P.length) {
    const cur = order[order.length - 1], rest = P.filter(m => !order.includes(m));
    order.push(rest.reduce((a, m) => (tr[cur + '>' + m] || 0) > (tr[cur + '>' + a] || 0) ? m : a, rest[0]));
  }
  // only a real habit counts: most part-to-part steps must follow that order (a random mix has no order to follow)
  let fol = 0, stp = 0; for (let i = 1; i < days.length; i++) if (days[i].sig !== days[i - 1].sig) { stp++; if (order[(order.indexOf(days[i - 1].sig) + 1) % order.length] === days[i].sig) fol++; }
  // measured against chance: with 3 parts a random pick lands on 'the next one' half the time, so 45% proved nothing;
  // require 40% of the way from chance to a perfect rotation (3 parts → 70%, 4 → 60%, 5 → 55%)
  const chance = 1 / Math.max(1, P.length - 1);
  if (stp >= 4 && fol / stp < chance + (1 - chance) * 0.4) return null;
  // this round so far: the latest days, back to where a part repeats (at most one short of a full round)
  // a break of two or more days also ends the round (they start fresh after time off)
  // a day that did two of their parts (chest and legs together) covers both of them
  const cov = d => { const c = d.ms.filter(m => P.includes(m)); return c.length ? c : [d.sig]; };
  const done = []; for (let i = days.length - 1; i >= 0 && done.length < P.length - 1; i--) { const c = cov(days[i]); if (c.some(m => done.includes(m))) break; done.push(...c); if (i > 0 && daysBetween(days[i - 1].k, days[i].k) >= 3) break; }
  // where they are in the order: of the parts the last day covered, the one furthest along from the day before
  const lastD = days[days.length - 1], prevS = days.length > 1 ? days[days.length - 2].sig : lastD.sig, n0 = order.indexOf(prevS);
  const last = cov(lastD).reduce((a, m) => ((order.indexOf(m) - n0 + order.length) % order.length) > ((order.indexOf(a) - n0 + order.length) % order.length) ? m : a), at = order.indexOf(last);
  const next = [...order.slice(at + 1), ...order.slice(0, at)].filter(m => !done.includes(m));
  // the day is named by the part that's due plus what came with it last time, minus parts already done this round
  // (the last shoulder day was back + shoulders: right after a back day that reads "등·어깨" again)
  const cand = next.map(m => { const d = days.slice().reverse().find(x => x.sig === m), ms = d.ms.filter(x => x === m || !done.includes(x)); return { sig: m, src: d.k, ms, l: ms.map(mName).join('·') }; });
  if (!cand.length) return null;
  const from = order.indexOf(cand[0].sig);
  // mention the round only when it changed the pick (the plain next part needs no explaining)
  const rot = [...order.slice(at + 1), ...order.slice(0, at)], skip = rot.slice(0, rot.indexOf(cand[0].sig)).filter(m => done.includes(m));
  const lastBy = {}; for (const d of days) lastBy[d.sig] = { sig: d.sig, src: d.k, ms: d.ms, l: d.ms.map(mName).join('·') };
  // the part they usually open with after two or more days off
  const afterRest = {}; for (let i = 1; i < days.length; i++) if (daysBetween(days[i - 1].k, days[i].k) >= 3) afterRest[days[i].sig] = (afterRest[days[i].sig] || 0) + 1;
  // an upper day (chest and back together, no legs) reads as 상체, not by whichever part had the most sets
  const sigName = sg => { const lb = lastBy[sg]; return lb && lb.ms.includes('가슴') && lb.ms.includes('등') && !lb.ms.includes('다리') ? '상체' : mName(sg); };
  return { cand, order: [...order.slice(from), ...order.slice(0, from)].map(sigName), orderSig: [...order.slice(from), ...order.slice(0, from)], done: skip.map(sigName), last: lastBy, afterRest };
}
function recommendNext(T) {
  if (!allSets().some(s => !isCardioSet(s))) return { T, first: true };
  const mvT = muscleVolume(setsBetween(addDays(T, -7), addDays(T, -1))), vol = mvT.vol;
  const info = {};
  for (const m of STRENGTH_MUSCLES) { const l = lastTrained(m, T); info[m] = { last: l, days: l ? daysBetween(l, T) : 99, vol: vol[m], dir: mvT.direct[m] }; }
  // consecutive training days right before T
  let streak = 0; for (let k = addDays(T, -1); trainedDay(k) && streak < 14; k = addDays(k, -1)) streak++;
  const c = dayRO(addDays(T, -1)).check || {}, tired = (c.cond && c.cond <= 2) || (c.sore && c.sore >= 4);
  // shoulders: count only direct sets — chest pressing (indirect 0.5) works the front delt, barely the side/rear (Campos 2020)
  const have = m => m === '어깨' ? info[m].dir : info[m].vol;
  const opts = SPLITS.map(sp => {
    const ready = sp.ms.every(m => info[m].days >= 2); // ~48 h: most lifts back to baseline (Korak 2015)
    const need = sp.ms.reduce((a, m) => a + Math.max(0, 10 - have(m)), 0) / sp.ms.length;
    const rested = Math.min(...sp.ms.map(m => info[m].days));
    return Object.assign({}, sp, { ready, need, rested, score: need + Math.min(rested, 7) * 0.8 - (sp.k === 'shoulder' ? 3 : 0) });
  }).filter(o => o.ready).sort((a, b) => b.score - a.score);
  // full-body habit: most recent sessions hit chest, back and legs together → keep recommending full body
  const recent = []; for (let k = addDays(T, -28); k < T; k = addDays(k, 1)) if (trainedDay(k)) recent.push(k);
  const fullDay = k => { const n = {}; for (const x of dayRO(k).sets || []) if (!isCardioSet(x)) n[x.m] = (n[x.m] || 0) + 1; return ['가슴', '등', '다리'].every(m => (n[m] || 0) >= 2); };
  const fullHabit = recent.length >= 4 && recent.filter(fullDay).length / recent.length >= 0.6;
  if (fullHabit) { const ms = ['가슴', '등', '다리']; opts.length = 0; if (ms.every(m => info[m].days >= 2)) opts.push({ k: 'full', l: '전신', ms, ready: true, need: 0, rested: Math.min(...ms.map(m => info[m].days)), score: 0 }); }
  const rest = streak >= 3 || tired, best = opts[0] || null;
  // few direct shoulder sets this week → add two shoulder moves to whatever day comes next
  const addSh = !!best && !best.ms.includes('어깨') && info['어깨'].dir < 8 && info['어깨'].days >= 2;
  // the person's own order wins when those parts have had their two days
  // only the day's main part needs its two days (arms on a chest day don't hold up the back day)
  const O = fullHabit ? null : ownOrder(T), pick = O && O.cand.find(c => info[c.sig].days >= 2);
  const ownReady = pick ? Object.assign({}, pick, { order: O.order, orderSig: O.orderSig, done: O.done, skipped: O.cand[0] !== pick ? O.cand[0] : null }) : null;
  // after two or more days off, a new round opens with a big part; a small part still owed (shoulders, arms)
  // rides along as the pieces that fit that day — chest + front/side delts, back + rear delts
  let gap = 0; for (let k = addDays(T, -1); !trainedDay(k) && gap < 14; k = addDays(k, -1)) gap++;
  let own = ownReady;
  if (own && SMALL_PART.has(own.sig) && gap >= 2) {
    const bigs = O.orderSig.filter(m => !SMALL_PART.has(m) && O.last[m] && info[m].days >= 2);
    // the big part that has rested longest opens the round; their usual after-break part only breaks ties
    const big = bigs.sort((a, b) => (info[b].days - info[a].days) || ((O.afterRest[b] || 0) - (O.afterRest[a] || 0)))[0];
    if (big) { const att = attachFor(own.sig, big), lb = O.last[big]; own = Object.assign({}, lb, { l: lb.ms.filter(m => m !== own.sig).map(mName).join('·') || mName(big), order: O.order, orderSig: O.orderSig, done: [], skipped: null, newRound: gap, attach: att, owed: own.sig }); }
  }
  // later in that round: a chest or back day still carries the owed shoulders/arms, and their own day is skipped
  else if (own && gap < 2) {
    let start = null; // first day of this round = first training day after the last 2+ day break
    for (let k = addDays(T, -1), off = 0, i = 0; i < 21; i++, k = addDays(k, -1)) { if (trainedDay(k)) { if (off >= 2) break; start = k; off = 0; } else off++; }
    const startNext = start && (ownOrder(start) || { cand: [] }).cand[0]; // what was next when the round began
    const split = m => start && startNext && startNext.sig === m && O.last[m] && O.last[m].src < start && (dayRO(start).sets || []).filter(x => x.m === m && !isCardioSet(x)).length >= 2;
    if (SMALL_PART.has(own.sig) && split(own.sig)) {
      const owedNow = own.sig, nx = O.cand.find(c => !SMALL_PART.has(c.sig) && info[c.sig].days >= 2);
      if (nx) own = Object.assign({}, nx, { order: O.order, orderSig: O.orderSig, done: O.done, skipped: null, l: nx.ms.filter(m => m !== owedNow).map(mName).join('·') || mName(nx.sig), attach: nx.sig === '다리' ? null : attachFor(owedNow, nx.sig), owed: owedNow, newRound: 0 });
      else own = null; // the round is done (its shoulders went on the chest/back days): the next round opens below
    }
  }
  if (own && !own.attach && own.owed === undefined && !SMALL_PART.has(own.sig) && gap < 2) {
    let start = null;
    for (let k = addDays(T, -1), off = 0, i = 0; i < 21; i++, k = addDays(k, -1)) { if (trainedDay(k)) { if (off >= 2) break; start = k; off = 0; } else off++; }
    // owed = a small part with no day of its own this round that rode along on the round's first day
    const sn = start && (ownOrder(start) || { cand: [] }).cand[0];
    const owed = start && sn && SMALL_PART.has(sn.sig) && O.last[sn.sig] && O.last[sn.sig].src < start && (dayRO(start).sets || []).filter(x => x.m === sn.sig && !isCardioSet(x)).length >= 2 ? sn.sig : null;
    // the owed part is half done: its other half goes on the next chest/back day, which comes before legs
    const host = owed && [own, ...O.cand].find(c => (c.sig === '가슴' || c.sig === '등') && info[c.sig].days >= 2 && !(dayRO(start).sets || []).some(x => x.m === c.sig));
    if (host) own = Object.assign({}, O.last[host.sig] || host, { order: O.order, orderSig: O.orderSig, done: O.done, skipped: null, l: host.ms.filter(m => m !== owed).map(mName).join('·') || mName(host.sig), attach: attachFor(owed, host.sig), owed, newRound: 0 });
  }
  // nothing left this round is ready (the shoulders were split across chest/back days): open the next round
  if (!own && O) {
    const big = O.orderSig.filter(m => !SMALL_PART.has(m) && O.last[m] && info[m].days >= 2).sort((a, b) => info[b].days - info[a].days)[0];
    if (big) { const lb = O.last[big]; own = Object.assign({}, lb, { order: O.order, orderSig: O.orderSig, done: [], skipped: null, roundDone: true }); }
  }
  return { T, best, info, streak, tired, rest, addSh: own ? false : addSh, own };
}
const SMALL_PART = new Set(['어깨', '팔']);
/* what of the owed small part fits the big day: pressing already works the front delt and triceps, pulling the rear delt and biceps */
function attachFor(owed, big) {
  const T = t => e => t.includes(e.type), P = (types, pref) => pickEq(T(types), 1, pref);
  if (owed === '어깨') {
    if (big === '가슴') return { l: '앞·옆 어깨', ids: [...P(['숄더 프레스'], ['fw-db-ohp', 'fw-ohp']), ...P(['레터럴 레이즈'], ['fw-lateral', 'cb-lateral'])], why: '가슴 프레스로 앞어깨는 이미 일부 써서 숄더 프레스 1 + 레터럴 1이면 충분해요' };
    if (big === '등') return { l: '뒤 어깨', ids: pickEq(T(['리어 델트']), 2, ['cb-facepull', 'fw-reardelt']), why: '로우가 뒤어깨를 일부 써서 리어 델트 2종목만 붙여요' };
    return { l: '옆·뒤 어깨', ids: [...P(['레터럴 레이즈'], ['fw-lateral', 'cb-lateral']), ...P(['리어 델트'], ['cb-facepull', 'fw-reardelt'])], why: '하체날엔 상체가 쉬어서 옆·뒤 어깨 2종목을 붙여요' };
  }
  if (big === '가슴') return { l: '삼두', ids: P(['트라이셉 익스텐션'], ['cb-pushdown']), why: '가슴 프레스로 삼두를 이미 써서 1종목만' };
  if (big === '등') return { l: '이두', ids: P(['바이셉 컬'], ['fw-db-curl']), why: '당기기로 이두를 이미 써서 1종목만' };
  return { l: '이두·삼두', ids: [...P(['바이셉 컬'], ['fw-db-curl']), ...P(['트라이셉 익스텐션'], ['cb-pushdown'])], why: '하체날엔 팔이 쉬어서 1종목씩' };
}
/* a balanced session for each split: the user's own equipment first, then staples */
function pickEq(filter, n, prefer) {
  const U = eqUse(), out = [];
  const pool = allEq().filter(e => e.kind !== 'cardio' && e.kind !== 'crossfit' && filter(e));
  const rank = e => (U[e.id] ? -1000 - U[e.id].n : 0) + ((prefer || []).includes(e.id) ? -100 + prefer.indexOf(e.id) : 0) + (e.kind === 'free' ? 0 : 1);
  for (const e of pool.sort((a, b) => rank(a) - rank(b))) { if (out.length >= n) break; out.push(e.id); }
  return out;
}
function recExercises(sp) {
  const T = t => e => t.includes(e.type);
  const add = (ids, tg) => ids.map(id => [id, tg]);
  const shAdd = () => [...add(pickEq(T(['레터럴 레이즈']), 1, ['fw-lateral', 'cb-lateral']), '3×12–15'), ...add(pickEq(T(['리어 델트']), 1, ['cb-facepull', 'fw-reardelt']), '3×12–15')];
  if (sp.addSh) return [...recExercises(Object.assign({}, sp, { addSh: false })), ...shAdd()];
  if (sp.k === 'shoulder') return [
    ...add(pickEq(T(['숄더 프레스']), 1, ['fw-db-ohp', 'fw-ohp']), '3×8–12'),
    ...add(pickEq(T(['레터럴 레이즈']), 2, ['fw-lateral', 'cb-lateral']), '3×12–15'),
    ...add(pickEq(T(['리어 델트']), 1, ['cb-facepull', 'fw-reardelt']), '3×12–15'),
    ...add(pickEq(T(['바이셉 컬']), 1, ['fw-dbcurl', 'fw-bbcurl']), '3×10–12'),
    ...add(pickEq(T(['트라이셉 익스텐션']), 1, ['cb-pushdown', 'fw-ohext']), '3×10–12')];
  if (sp.k === 'push') return [
    ...add(pickEq(e => e.m === '가슴' && !/인클라인/.test(e.name) && T(['벤치프레스', '체스트 프레스'])(e), 1, ['fw-bench', 'fw-db-bench']), '3×6–10'),
    ...add(pickEq(e => e.m === '가슴' && /인클라인/.test(e.name), 1, ['fw-incline-db', 'fw-incline-bb']), '3×8–12'),
    ...add(pickEq(T(['숄더 프레스']), 1, ['fw-ohp', 'fw-db-ohp']), '3×8–12'),
    ...add(pickEq(T(['레터럴 레이즈']), 1, ['fw-lateral', 'cb-lateral']), '3×12–15'),
    ...add(pickEq(e => e.type === '트라이셉 익스텐션' && /오버헤드/.test(e.name), 1, ['fw-ohext']), '3×10–15')];
  if (sp.k === 'pull') return [
    ...add(pickEq(T(['랫 풀다운', '풀업']), 1, ['lf-pulldown', 'fw-pullup']), '3×8–12'),
    ...add(pickEq(T(['로우']), 2, ['fw-bbrow', 'cb-row', 'fw-dbrow']), '3×8–12'),
    ...add(pickEq(T(['리어 델트']), 1, ['cb-facepull', 'fw-reardelt']), '3×12–15'),
    ...add(pickEq(T(['바이셉 컬']), 1, ['fw-bbcurl', 'fw-dbcurl']), '3×10–12')];
  return [
    ...add(pickEq(T(['스쿼트', '레그 프레스']), 2, ['fw-squat', 'lf-legpress', 'hs-hack']), '3×6–10'),
    ...add(pickEq(T(['루마니안 데드리프트']), 1, ['fw-rdl']), '3×8–10'),
    ...add(pickEq(T(['레그 컬']), 1, ['tg-legcurl', 'lf-lyingcurl']), '3×10–12'),
    ...add(pickEq(T(['레그 익스텐션']), 1, ['hs-legext', 'cy-legext']), '3×12–15'),
    ...add(pickEq(e => e.m === '코어', 1, ['cy-abcrunch', 'fw-hangleg']), '3×12–15')];
}
/* "what if I rest": the pick for 1–3 days later, with no workouts in between */
function recShort(T) {
  const R = recommendNext(T); if (!R || R.first) return null;
  if (R.own && R.own.attach) { const o = R.own; return { l: `${o.l} + ${o.attach.l}`, why: !o.newRound ? `이번 바퀴는 ${jo(mName(o.owed), '을', '를')} 나눠서` : `${o.newRound}일 쉬어서 새 바퀴 · 남은 ${jo(mName(o.owed), '은', '는')} ${o.attach.l}만` }; }
  if (R.own) { const o = R.own, x = R.info[o.sig]; return { l: o.l, why: `${mName(o.sig)} ${x.days >= 99 ? '처음' : x.days + '일 쉰 상태'}${o.done.length ? ` · ${o.done.join('·')}은 이번 바퀴에 함` : ' · 내 순서상 다음'}` }; }
  if (R.best) return { l: R.best.l, why: R.best.ms.map(m => `${mName(m)} ${R.info[m].last ? R.info[m].days + '일 쉰 상태' : '안 한 부위'}`).join(' · ') };
  return { l: '쉬는 날', why: '주요 부위가 아직 회복 중' };
}
function restPeekHtml(T) {
  const rows = [1, 2, 3].map(n => { const k = addDays(T, n), r = recShort(k); return r && `<div class="rp-row"><span class="rp-k">${n}일 쉬면<br><span class="muted">${shortDate(k)}</span></span><span><b>${esc(r.l)}</b><br><span class="small muted">${esc(r.why)}</span></span></div>`; }).filter(Boolean);
  if (!rows.length) return '';
  const now = recShort(T), same = now && rows.every(r => r.match(/<b>(.*?)<\/b>/)[1] === esc(now.l));
  if (same) return '<div class="small muted" style="margin-top:6px">하루~사흘 쉬어도 추천은 같아요.</div>';
  return `<details class="restpeek"><summary>쉬면 뭐가 나올까</summary>${rows.join('')}</details>`;
}
/* the routine as the user is actually doing it. A routine only moves on when a day is started from its card, so
   workouts picked directly left it pointing at the same day for weeks ("하체" again the day after legs).
   stale: two or more lifting days since the last routine day were picked directly — the user's own order decides.
   One such day of the same kind as the routine's next day (legs when legs were next) counts as that day done. */
function dayKind(k) {
  const ws = workSets((dayRO(k).sets || []).filter(s => !isCardioSet(s) && s.m !== '코어')); if (!ws.length) return null;
  const leg = ws.filter(s => s.m === '다리').length;
  return leg * 2 > ws.length ? '하체' : leg * 4 < ws.length ? '상체' : null;
}
function progNow(k) {
  const P0 = DB.prog && PROGRAMS.find(p => p.id === DB.prog.id); if (!P0) return null;
  const lifted = Object.keys(DB.days).filter(d => d < k && liftedDay(d)).sort();
  const lastProg = lifted.filter(d => (dayRO(d).plan || {}).prog === P0.id).pop() || DB.prog.at || '';
  const free = lifted.filter(d => d > lastProg && (dayRO(d).plan || {}).prog !== P0.id);
  if (free.length >= 2) return { P0, stale: true, next: DB.prog.next, free: free.length };
  let next = DB.prog.next;
  if (free.length === 1) { const kind = dayKind(free[0]), nd = P0.days[progDay(P0, next)]; if (kind && nd && nd.t.startsWith(kind)) next = (next + 1) % progLen(P0); }
  return { P0, stale: false, next };
}
function recCardHtml(k) {
  const hasSets = liftedDay(k); // cardio alone (a walk, a run) leaves today's lifting suggestion in place
  const T = hasSets ? addDays(k, 1) : k;
  if (dayRO(T).plan && dayRO(T).plan.eqs && dayRO(T).plan.eqs.length && T !== k) return `<section class="card reccard"><div class="small muted">내일</div><b>${esc(dayRO(T).plan.label || '계획')}</b> <span class="small muted">· 계획에 넣어뒀어요</span>${(g => `<button class="btn sm block ${g ? '' : 'primary'}" style="margin-top:8px" data-act="goal-open" data-t="${T}">${g ? `목표 ${Object.keys(g).length}개 잡음 · 고치기` : '지난번 보고 목표 잡기'}</button>`)(dayRO(T).plan.goal)}<button class="linkbtn small" style="margin-top:6px" data-act="plan-ics" data-t="${T}">캘린더에 넣기</button></section>`;
  const PN = progNow(T); if (PN && !PN.stale && !hasSets) return ''; // the program card already says what's next
  const R = recommendNext(T); if (!R) return '';
  const when = T === k ? '오늘' : '내일';
  if (R.first) return `<section class="card reccard"><div class="small muted">${when} 추천 · 첫 운동</div><b style="font-size: 16px">전신 5종목</b>
    <div class="small muted" style="margin-top:2px">스쿼트 · 벤치프레스 · 로우 · 레터럴 레이즈 · 복근</div>
    <button class="btn sm block" style="margin-top:8px" data-act="rec-plan" data-t="${T}" data-k="full">${T === k ? '이걸로 시작' : '내일 계획에 넣기'}</button></section>`;
  const P0 = PN && !PN.stale ? PN.P0 : null;
  if (P0 && T !== k) {
    const nd = P0.days[progDay(P0, PN.next)];
    return `<section class="card reccard"><div class="small muted">${when} 추천</div><div class="row between" style="gap:8px"><b style="font-size: 16px">${esc(nd.t)}</b><span class="small muted">${esc(P0.name)} 다음 차례</span></div>
      ${R.rest ? `<div class="small" style="margin-top:4px">${R.streak >= 3 ? `${R.streak}일 연속 운동했어요.` : '컨디션이 떨어져 있어요.'} 하루 쉬고 해도 프로그램 순서는 그대로예요.</div>` : ''}</section>`;
  }
  if (R.own) {
    const o = R.own, why = `${mName(o.sig)} ${R.info[o.sig].days >= 99 ? '처음' : R.info[o.sig].days + '일 쉼'}`;
    const ordTxt = (i => i > 0 ? [...o.order.slice(i), ...o.order.slice(0, i)] : o.order)((o.orderSig || []).indexOf(o.sig)).join(' → ');
    return `<section class="card reccard"><div class="rk">${T === k ? '오늘은' : '내일은'}</div>
      <b>${esc(o.l)}${o.attach ? ` + ${esc(o.attach.l)}` : ''}</b>
      <div class="rmeta">${esc(why)}${R.rest ? ` · ${R.streak >= 3 ? `${R.streak}일 연속 했으니 쉬어도 돼요` : '쉬어도 돼요'}` : ''}</div>
      ${!deloadOn(T) && deloadAnalysis().level === 'bad' ? `<button class="btn sm block" style="margin-top:8px" data-act="dl-open">디로딩 루틴 보기</button>` : ''}
      ${deloadOn(T) ? `<div class="rmeta">디로딩 주간, ${shortDate(DB.settings.deload.to)}까지</div>` : ''}
      <button class="btn primary block" style="margin-top:12px" data-act="own-plan" data-t="${T}" data-k="${o.src}" data-add="${o.attach ? esc(o.attach.ids.join(',')) : ''}">${T === k ? `${shortDate(o.src)} ${esc(o.l)} 그대로 시작` : '내일 계획에 넣기'}</button>
      <details class="rwhy"><summary>왜 ${esc(o.l)}?</summary>
        <p>내 순서 ${esc(ordTxt)}${o.done.length ? `. ${esc(jo(o.done.join('·'), '은', '는'))} 이번 바퀴에 이미 했어요` : ''}.</p>
        ${o.roundDone ? '<p>이번 바퀴가 끝나서 제일 오래 쉰 부위부터 새로 시작해요.</p>' : ''}
        ${o.attach && !o.newRound ? `<p>${esc(jo(mName(o.owed), '은', '는'))} 나눠서 붙여요. ${esc(o.attach.why)}.</p>` : ''}
        ${o.newRound ? `<p>${o.newRound}일 쉬어서 ${esc(mName(o.sig))}부터 새 바퀴. ${esc(o.attach.why)}.</p>` : ''}
        ${o.skipped ? `<p>${esc(o.skipped.l)}은 아직 회복 중이라 뒤로 미뤘어요.</p>` : ''}
        ${restPeekHtml(T)}
      </details></section>`;
  }
  const b = R.best;
  if (!b) return `<section class="card reccard"><div class="small muted">${when} 추천</div><b style="font-size: 16px">쉬는 날</b><div class="small muted" style="margin-top:2px">주요 부위가 모두 최근 이틀 안에 운동했어요. 같은 부위는 48시간 정도 쉬는 게 일반적이에요.</div></section>`;
  const why = b.ms.map(m => { const x = R.info[m]; return `${mName(m)} ${x.last ? `${x.days}일 전` : '직접 한 적 없음'} · 최근 7일 ${r1(x.dir)}세트`; }).join(' / ');
  const sh = R.info['어깨'], shWhy = R.addSh ? `어깨 직접 최근 7일 ${r1(sh.dir)}세트 — 벤치 같은 가슴 운동은 옆·뒤 어깨를 거의 안 써요. 어깨를 쉰 지 이틀이 지나서 다른 날에 2종목 붙여도 돼요(주 2–3회 나눠 하기).`
    : b.k === 'shoulder' ? '가슴·등·하체는 아직 회복 중이에요. 어깨는 이틀 이상 쉬었으니 어깨·팔 날로 채워요.' : '';
  return `<section class="card reccard"><div class="small muted">${when} 추천</div>
    <div class="row between" style="gap:8px"><b style="font-size: 16px">${R.rest ? '쉬거나, 한다면 ' : ''}${esc(b.l)}${R.addSh ? ' + 옆·뒤 어깨' : ''}</b></div>
    <div class="small muted" style="margin-top:2px">${esc(why)}</div>${shWhy ? `<div class="small" style="margin-top:4px">${esc(shWhy)}</div>` : ''}
    ${R.rest ? `<div class="small" style="margin-top:4px">${R.streak >= 3 ? `${R.streak}일 연속 운동했어요.` : '어제 컨디션이 낮거나 근육통이 심했어요.'} 하루 쉬어도 손해 없어요.</div>` : ''}
    ${restPeekHtml(T)}
    <button class="btn sm block" style="margin-top:8px" data-act="rec-plan" data-t="${T}" data-k="${b.k}${R.addSh ? '+sh' : ''}">${T === k ? '추천 종목으로 시작' : '내일 계획에 넣기'}</button></section>`;
}

function weekSummary(w) {
  const [a, b] = weekRange(w);
  const sets = workSets(setsBetween(a, b).filter(s => !isCardioSet(s)));
  const sessions = new Set(); let tonnage = 0;
  for (const s of sets) { sessions.add(s.date); tonnage += setKg(s) * (+s.r || 0); }
  for (let k = a; k <= b; k = addDays(k, 1)) if (trainedDay(k)) sessions.add(k);
  const conds = [], sores = [], sleeps = [], rirs = []; let joint = 0, maxN = 0;
  for (let k = a; k <= b; k = addDays(k, 1)) { const dd = DB.days[k] || {}, c = dd.check || {}; if (c.cond) conds.push(c.cond); if (c.sore) sores.push(c.sore); if (c.sleep) sleeps.push(+c.sleep); if (c.joint) joint++; maxN += Object.values(dd.effort || {}).filter(v => v === 'max').length; }
  for (const s of sets) if (s.rir != null) rirs.push(+s.rir);
  const avg = arr => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null);
  return { a, b, sets: sets.length, sessions: sessions.size, tonnage, cond: avg(conds), condN: conds.length, sore: avg(sores), sleep: avg(sleeps), sleepN: sleeps.length, rir: avg(rirs), rirN: rirs.length, joint, maxN };
}

/* progression per equipment (not mixed across machines — their loads aren't 1:1) */
function lightWeeks(volOnly) {
  return memo(volOnly ? 'lightWeeksV' : 'lightWeeks', () => {
    const ws = []; for (let w = 7; w >= 0; w--) ws.push(weekSummary(w));
    const peak = Math.max(0, ...ws.map(x => x.sets));
    // a light week = lighter sessions (or just one), not a week that happened to get one session fewer:
    // a 4-on-2-off or 3-on-2-off rhythm doesn't line up with Mon–Sun weeks
    const per = ws.filter(x => x.sessions).map(x => x.sets / x.sessions).sort((a, b) => a - b), perMed = per.length ? per[(per.length - 1) >> 1] : 0;
    // a week the user marked as a deload is light whatever its set count
    // a week with a marked deload day breaks the hard-training run (volOnly: the trend, which drops the deload sets themselves instead)
    const marked = x => !volOnly && workSets(setsBetween(x.a, x.b)).some(s => !isCardioSet(s) && deloadOn(s.date));
    return ws.map((x, i) => (marked(x) && x.sessions >= 1) || peak > 0 && x.sessions >= 1 && x.sets <= 0.65 * peak && i > 0 && ws.slice(0, i).some(y => y.sets >= 0.7 * peak) && (x.sessions <= 1 || x.sets / x.sessions <= 0.75 * perMed));
  });
}
/* where an exercise sat in that day's order (1 = first). Done later, the same lift reads lower from fatigue. */
function eqPos(k, eq) {
  const ss = (dayRO(k).sets || []).filter(s => !isCardioSet(s)).map((s, i) => [s, s.t || i]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const order = []; for (const s of ss) if (!order.includes(s.eq)) order.push(s.eq);
  const i = order.indexOf(eq); return i < 0 ? null : i + 1;
}
// a drop that comes with moving the lift 2+ places later in the session is read as order, not lost strength
const orderShift = (eq, kNow, kThen) => { const a = eqPos(kNow, eq), b = eqPos(kThen, eq); return a && b && a - b >= 2 ? { from: b, to: a } : null; };
/* a real fall: at a weight lifted before, the best set now has 2+ fewer reps — in the two latest sessions that used an
   earlier weight. Picking a lighter weight (and stopping at 10 without going to failure) never counts: there's nothing
   to compare it with. The estimated 1RM stays as the long-term trend only. */
function sameLoadDrop(list) {
  // the first set at each weight in a session (freshest, least likely to be a deliberately short or a fatigued later set)
  // a session they marked "가볍게" for this exercise isn't compared at all
  const light = s => ((DB.days[s.date] || {}).effort || {})[s.eq] === 'light';
  const by = {}; for (const s of list.slice().sort((a, b) => (a.t || 0) - (b.t || 0))) { if (light(s)) continue; const k = `${s.w}${s.u || 'kg'}`, day = by[k] = by[k] || {}; if (day[s.date] == null) day[s.date] = +s.r || 0; }
  const dates = [...new Set(list.filter(s => !light(s)).map(s => s.date))].sort(), hits = [];
  for (const d of dates.slice(-4)) {
    let cmp = null;
    for (const day of Object.values(by)) { if (day[d] == null) continue; const before = Object.entries(day).filter(([k]) => k < d).map(([, r]) => r); if (before.length) { const best = Math.max(...before); cmp = cmp == null ? day[d] - best : Math.max(cmp, day[d] - best); } }
    if (cmp != null) hits.push({ d, drop: cmp <= -2 });
  }
  const last2 = hits.slice(-2);
  return last2.length === 2 && last2.every(h => h.drop);
}
function progression(o) {
  const weeks = 8, from = weekRange(weeks - 1)[0];
  const light = lightWeeks(true);
  const recent = setsBetween(from, today()).filter(s => !isCardioSet(s) && setKg(s) > 0 && !deloadOn(s.date)); // deload sets are light on purpose, not a trend
  const byEq = {};
  for (const s of recent) (byEq[s.eq] = byEq[s.eq] || []).push(s);
  const rows = [];
  for (const [eq, list] of Object.entries(byEq)) {
    const sessions = new Set(list.map(s => s.date));
    if (sessions.size < 3) continue;
    const wk = [], wkDay = [];
    for (let w = weeks - 1; w >= 0; w--) {
      const [a, b] = weekRange(w);
      const ws = list.filter(s => s.date >= a && s.date <= b);
      // deload weeks are lighter on purpose — leave them out of the trend
      wk.push(ws.length && !light[weeks - 1 - w] ? Math.max(...ws.map(setE1)) : null);
      wkDay.push(ws.length ? ws.reduce((a, x) => setE1(x) > setE1(a) ? x : a).date : null);
    }
    // recent = best of the last 3 weeks, prior = best of the 5 weeks before (deload weeks excluded).
    // Two-week windows were too short: normal slow progress looked like a plateau.
    const idx = wk.map((v, i) => (v != null ? i : -1)).filter(i => i >= 0);
    const recIdx = idx.slice(-2), priorIdx = idx.slice(0, -2);
    const rec = recIdx.length && recIdx[recIdx.length - 1] >= weeks - 4 ? Math.max(...recIdx.map(i => wk[i])) : -1;
    const prior = priorIdx.length ? Math.max(...priorIdx.map(i => wk[i])) : null;
    let status = 'none', pct = null;
    if (rec > 0 && prior && recIdx.length === 2 && priorIdx.length >= 2) {
      pct = (rec - prior) / prior;
      status = pct >= 0.02 ? 'up' : pct <= -0.03 ? 'down' : 'flat';
    } else if (rec <= 0) status = 'idle';
    // a sharp fall this week (two or more sessions, 5%+ under the best of the 3 weeks before) shows before the 2-week window catches it
    if (status !== 'down' && wk[weeks - 1] != null) {
      const cwS = new Set(list.filter(s => s.date >= weekRange(0)[0]).map(s => s.date)).size, p3 = wk.slice(weeks - 4, weeks - 1).filter(v => v != null);
      if (cwS >= 2 && p3.length && wk[weeks - 1] <= Math.max(...p3) * 0.95) { status = 'down'; pct = wk[weeks - 1] / Math.max(...p3) - 1; }
    }
    // the estimate only hints; a fall needs the same weight going for fewer reps, twice in a row
    if (status === 'down' && !sameLoadDrop(list)) status = 'flat';
    let order = null;
    if (status === 'down') {
      const ri = recIdx.reduce((a, i) => wk[i] > wk[a] ? i : a, recIdx[0]), pi = priorIdx.reduce((a, i) => wk[i] > wk[a] ? i : a, priorIdx[0]);
      order = orderShift(eq, wkDay[ri], wkDay[pi]);
      if (order) status = 'flat';
    }
    const e = eqById(eq) || list[0];
    // the real top set of the latest session (what they actually lifted), shown above the estimate
    const lastD = list.reduce((a, s) => s.date > a ? s.date : a, ''), top = list.filter(s => s.date === lastD).sort((a, b) => setKg(b) - setKg(a) || (b.r || 0) - (a.r || 0))[0];
    rows.push({ eq, name: e.name, brand: e.brand, type: list[0].type, m: list[0].m, n: list.length, sessions: sessions.size, wk, rec, prior, pct, status, order, top });
  }
  rows.sort((x, y) => y.n - x.n);
  return o && o.all ? rows : rows.slice(0, 8); // the analysis shows the top 8; 내 운동 lists every exercise
}

/* deload routine from their own sessions: same exercises and order, about half the sets, their usual working
   weight with 2–3 reps left in the tank (rest mode: the comeback week — 70% of the sets at ~90% of the weight) */
/* deload weeks: the current one (settings.deload) and the earlier ones (settings.deloads), so the analysis still knows them later */
function deloadWins() { return (DB.settings.deloads || []).concat(DB.settings.deload ? [DB.settings.deload] : []).filter(D => D && D.from && D.to && D.to >= D.from); }
/* during a deload, the plan builds on the last normal session (before the deload began) */
function dlPrev(eqId, k) { const D = deloadWins().find(x => k >= x.from && k <= x.to); return D ? prevSessionOfEq(eqId, D.from) || prevSessionOfEq(eqId, k) : prevSessionOfEq(eqId, k); }
/* the deload hint without a deload plan: last normal session's working weight, 2 reps short */
function dlHint(prev, u) { const w = prev && workSetOf(prev.sets); if (!w) return null; return { kind: 'hold', w: !(+w.w > 0) ? w.w : w.u === u ? +w.w : r1(fromKg(setKg(w), u)), r: Math.max(1, (+w.r || 0) - 2), why: '디로딩: 평소 무게, 세트 절반, 2–3회 남기고 끝내기' }; }
/* the deload ends by itself on the first day back at the usual amount (80%+ of the average session of the 4 weeks
   before it): no need to remember 끝내기, and the analysis starts over from that day */
function dlAutoEnd() {
  const D = DB.settings.deload; if (!D || !D.from || D.to < D.from) return null;
  const n = k => workSets((dayRO(k).sets || []).filter(s => !isCardioSet(s) && s.m !== '코어' && !(k === D.from && D.at && (s.t || 0) < D.at))).length, pre = []; // the start day counts only sets after pressing 시작 // core left out: a deload day can still carry a lot of it
  for (let k = addDays(D.from, -28); k < D.from; k = addDays(k, 1)) if (n(k) >= 3) pre.push(n(k));
  if (pre.length < 3) return null;
  const avg = pre.reduce((a, b) => a + b, 0) / pre.length;
  for (let k = D.from; k <= D.to && k <= today(); k = addDays(k, 1)) if (n(k) >= Math.max(8, avg * 0.8)) { D.to = addDays(k, -1); D.autoEnd = k; save(); bump(); return k; }
  return null;
}
function deloadOn(k) { return deloadWins().some(D => k >= D.from && k <= D.to); }
function deloadSession(srcK, mode) {
  const ss = (dayRO(srcK).sets || []).filter(s => !isCardioSet(s)), by = {};
  for (const s of ss) (by[s.eq] = by[s.eq] || []).push(s);
  return Object.entries(by).map(([id, L]) => {
    const e = eqById(id) || eqOrRecord(id), u = L[0].u || unitFor(id), bw = !(setKg(L[0]) > 0);
    const top = Math.max(...L.map(setKg)), work = L.filter(x => Math.abs(setKg(x) - top) < 0.01);
    const reps = Math.round(work.reduce((a, x) => a + (+x.r || 0), 0) / work.length) || 10;
    const sets = Math.max(2, Math.round(L.length * (mode === 'rest' ? 0.7 : 0.5)));
    const st = u === 'lb' ? 5 : 2.5, wU = bw ? 0 : fromKg(top, u), w = bw ? 0 : mode === 'rest' ? Math.round(wU * 0.9 / st) * st : r1(wU);
    return { id, name: e ? e.name : (L[0].name || id), u, w, r: Math.max(5, reps - 2), sets, was: `${L.length}세트${bw ? '' : ` ${trimNum(r1(wU))}${u}`} × ${reps}회` };
  });
}
function deloadPlan(T, srcK, mode) {
  const L = deloadSession(srcK, mode), tg = {}, dl = {};
  for (const x of L) { tg[x.id] = `${x.sets}×${x.r}`; dl[x.id] = { w: x.w, r: x.r, u: x.u }; }
  day(T).plan = { from: srcK, eqs: L.map(x => x.id), tg, dl, label: `디로딩 · ${shortDate(srcK)} 운동 가볍게` }; save(); render();
}
function openDeloadRoutine() {
  const dl = deloadAnalysis(), mode = dl.mode || 'light', O = ownOrder(addDays(today(), 1));
  // one session per main part, from their latest day of it (in their order when they have one)
  const last = {}; for (const x of pastSessions(addDays(today(), 1), 42)) { const ms = dayLabelMs(x.k); if (ms && ms.main && !last[ms.main]) last[ms.main] = x.k; }
  const order = O ? O.orderSig.filter(m => last[m]) : Object.keys(last);
  for (const m of Object.keys(last)) if (!order.includes(m)) order.push(m);
  const T = liftedDay(today()) ? addDays(today(), 1) : today();
  // start the list at the part that's up next
  const nx = (() => { try { const R = recommendNext(T); return R.own ? R.own.sig : R.best ? R.best.ms[0] : null; } catch (e) { return null; } })(), at = order.indexOf(nx);
  if (at > 0) order.push(...order.splice(0, at));
  const on = DB.settings.deload && DB.settings.deload.to >= today();
  const body = `<div class="small" style="margin-bottom:10px">${mode === 'rest' ? '지금은 3–5일 완전히 쉬고, 아래는 <b>복귀 첫 주</b> 루틴이에요 — 세트 70%, 무게 약 90%.' : '평소 하던 종목·순서 그대로, <b>세트는 절반</b>, 무게는 평소대로 두고 <b>세트마다 2–3회 남기고</b> 끝내요. 5–7일 하고 다음 주 원래대로.'}</div>
    ${on ? `<div class="verdict good" style="margin-bottom:10px"><div class="status">디로딩 주간 중 · ${shortDate(DB.settings.deload.to)}까지 — 추천 카드의 계획도 가볍게 들어가요</div></div>` : `<button class="btn primary block" style="margin-bottom:12px" data-act="dl-start">이번 주를 디로딩 주간으로 (7일)</button>`}
    ${order.map(m => { const k = last[m], L = deloadSession(k, mode); return `<section class="card dlday"><div class="row between"><b>${esc(dayLabelMs(k).map(mName).join('·'))}</b><span class="small muted">${shortDate(k)} 기준</span></div>
      <table class="dltbl">${L.map(x => `<tr><td>${esc(x.name)}</td><td class="num"><b>${x.sets}세트${x.w ? ` × ${trimNum(x.w)}${x.u}` : ''} × ${x.r}회</b><div class="small muted">평소 ${esc(x.was)}</div></td></tr>`).join('')}</table>
      <button class="btn sm block" style="margin-top:8px" data-act="dl-plan" data-k="${k}" data-t="${T}">${T === today() ? '오늘' : '내일'} 계획에 넣기</button></section>`; }).join('') || '<div class="small muted">최근 6주 기록이 있으면 부위별 루틴을 만들어줘요.</div>'}
    ${on ? '<button class="btn block" style="margin-top:6px" data-act="dl-stop">디로딩 주간 끝내기</button>' : ''}`;
  openSheet('디로딩', '내 기록으로 만든 가벼운 주', body, { kind: 'deload' });
}
/* rep fall-off inside a session: same weight, first set vs last set (12·11·9 → −25%). Recent 2 weeks vs their own usual */
function setDropoff() {
  return memo('dropoff', () => {
    const t = today(), by = {};
    for (const s of setsBetween(addDays(t, -56), t)) { if (isCardioSet(s) || !(+s.r > 0)) continue; (by[s.date + '|' + s.eq] = by[s.date + '|' + s.eq] || []).push(s); }
    const recent = [], base = [];
    for (const [key, L] of Object.entries(by)) {
      const top = Math.max(...L.map(setKg)), w = L.filter(x => Math.abs(setKg(x) - top) < 0.01).sort((a, b) => (a.t || 0) - (b.t || 0));
      if (w.length < 3 || !(+w[0].r >= 5)) continue;
      const d = Math.max(0, (w[0].r - w[w.length - 1].r) / w[0].r), k = key.split('|')[0];
      (k >= addDays(t, -13) ? recent : k < addDays(t, -14) ? base : []).push(d);
    }
    if (recent.length < 4 || base.length < 6) return null;
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    return { recent: avg(recent), base: avg(base), n: recent.length };
  });
}
function deloadAnalysis() {
  const W = 8, weeks = [];
  for (let w = W - 1; w >= 0; w--) weeks.push(Object.assign({ w }, weekSummary(w)));
  const peak = Math.max(0, ...weeks.map(x => x.sets));
  const active = weeks.filter(x => x.sessions > 0).length;
  // a training week = two or more normal sessions; a week that only got one session fewer (rhythms like
  // 4-on-2-off don't fit Mon–Sun) still counts, only a light week (lighter sessions) or a near-empty one breaks the run
  const LW = lightWeeks().slice(-W);
  const loading = x => x.sessions >= 2 && peak > 0 && !LW[weeks.indexOf(x)];
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0; i--) { if (loading(weeks[i])) streak++; else break; }
  // training before the app: if the run reaches back to the first recorded week, add the weeks they say they'd
  // already been training without a break (the first app week counts even if logging was patchy)
  const firsts = allSets().filter(s => !isCardioSet(s)).map(s => s.date).sort(), first = firsts[0];
  const appWeeks = first ? Math.floor(daysBetween(first, today()) / 7) + 1 : 0;
  const pre = DB.settings.preWeeks, preSet = pre != null;
  let preAdd = 0;
  if (preSet && pre > 0 && appWeeks <= weeks.length && streak >= appWeeks - 1 && !lightWeeks().some(Boolean)) { preAdd = pre; streak = appWeeks + pre; }
  const prog = progression().filter(p => p.status === 'up' || p.status === 'flat' || p.status === 'down');
  const stalled = prog.filter(p => p.status === 'flat' || p.status === 'down');
  const down = prog.filter(p => p.status === 'down');
  const cur = weeks[weeks.length - 1];
  const reasons = [], okNotes = [];
  // deload only on fatigue that shows: weights clearly falling, or reps falling off between sets more than usual.
  // a long run or a plateau alone isn't a reason (training on through plateaus is fine; Coleman 2024: a week off
  // mid-programme cost strength, no size gained) — they're shown as notes
  let perf = 0, well = 0;
  const preTxt = preAdd ? ` (앱 쓰기 전 ${preAdd}주 포함)` : '';
  okNotes.push(`쉬지 않고 ${streak}주째${preTxt} — 피곤하지 않고 무게가 버티면 계속 가도 돼요.`);
  if (stalled.length) okNotes.push(`정체 중인 운동 ${stalled.length}개 — 정체만으로는 디로딩 이유가 아니에요.`);
  if (down.length >= 2 && (prog.length < 4 || down.length / prog.length >= 0.25)) { perf += 2; reasons.push(`같은 무게에서 횟수가 2번 연속 줄어든 운동 ${down.length}개 (${down.slice(0, 3).map(p => p.name).join(', ')}${down.length > 3 ? ' 등' : ''}).`); }
  else if (down.length === 1) { perf += 1; reasons.push(`${down[0].name}: 같은 무게에서 횟수가 2번 연속 줄었어요.`); }
  const DO = setDropoff();
  if (DO && DO.recent - DO.base >= 0.1 && DO.recent >= 0.15) { perf += 2; reasons.push(`세트 사이 횟수가 평소보다 많이 떨어져요 — 첫 세트 대비 마지막 세트 평소 −${Math.round(DO.base * 100)}% → 최근 2주 −${Math.round(DO.recent * 100)}%.`); }
  else if (DO && DO.recent - DO.base >= 0.06 && DO.recent >= 0.12) { perf += 1; reasons.push(`세트 사이 횟수가 평소보다 조금 더 떨어져요 (평소 −${Math.round(DO.base * 100)}% → 최근 −${Math.round(DO.recent * 100)}%).`); }
  if (cur.condN >= 3 && cur.cond <= 2.5) { well += 2; reasons.push(`최근 7일 평균 컨디션 ${r1(cur.cond)}/5로 낮아요.`); }
  else if (cur.condN >= 2 && cur.cond <= 2.5) { well += 1; reasons.push(`최근 컨디션 평균 ${r1(cur.cond)}/5로 낮은 편이에요.`); }
  if (cur.joint >= 2) { well += 1; reasons.push(`이번 주 관절 불편을 ${cur.joint}번 체크했어요 — 피로와 별개로 그 동작은 무게를 낮추거나 바꿔보세요.`); }
  if (cur.sore != null && cur.sore >= 3.5) { well += 1; reasons.push(`근육통 평균 ${r1(cur.sore)}/5 — 회복이 따라오지 못하고 있어요.`); }
  if (cur.sleepN >= 3 && cur.sleep < 6) { well += 1; reasons.push(`평균 수면 ${r1(cur.sleep)}시간 — 잠이 부족하면 회복 여유가 줄어요.`); }
  if (cur.rirN >= 6 && cur.rir <= 0.7) { well += 1; reasons.push(`최근 세트 평균 RIR ${r1(cur.rir)} — 거의 매 세트 실패 지점까지 가고 있어요.`); }

  const light = lightWeeks();
  // a marked deload that has ended still sits inside the last 7 days: it's over, not "in progress"
  const endedMarked = !deloadOn(today()) && deloadWins().some(D => D.to < today() && D.to >= weekRange(0)[0]);
  const inDeload = deloadOn(today()) || (light[light.length - 1] && !endedMarked);
  const justDeloaded = !inDeload && (light[light.length - 2] || endedMarked);
  const recovering = !inDeload && (light[light.length - 2] || light[light.length - 3] || endedMarked);
  if (recovering && perf) {
    // strength usually takes 1–2 weeks to come back after a light week
    for (let k = reasons.length - 1; k >= 0; k--) if (/떨어/.test(reasons[k])) reasons.splice(k, 1);
    perf = 0; okNotes.unshift('디로딩 후 1–2주는 기록이 회복되는 기간이라 하락 판정을 미뤘어요.');
  }
  // bad = performance is clearly slipping; warn = one weaker sign, or feeling run down without numbers falling
  // a full deload needs performance AND recovery signs together; one kind alone is something to watch
  const pts = perf >= 2 && well >= 1 ? 4 + well : perf >= 1 && well >= 2 ? 4 : perf || well >= 2 ? 2 : 0;
  if (perf >= 2 && !well) okNotes.push(cur.condN + (cur.sleepN || 0) < 3 ? '컨디션·잠 기록이 거의 없어서 회복 쪽은 판단하지 못했어요. 운동 끝에 컨디션을 한 번 찍어두면 "지켜보기"와 "디로딩"을 구분할 수 있어요.' : '기록은 떨어졌지만 컨디션·잠·근육통은 괜찮아서 디로딩까진 아니에요.');
  // one part piled up: this week's direct sets for a muscle vs the 3 weeks before (40%+ and 6+ sets more)
  const surge = [];
  // deload days are left out on both sides (light on purpose; a core-heavy deload day read as a core surge),
  // and core is left out: more core work doesn't pile up the whole-body fatigue a deload is for
  { const wkSets = w => { const [a, b] = weekRange(w); return muscleVolume(setsBetween(a, b).filter(s => !deloadOn(s.date))).vol; };
    // baseline = the 4 weeks before; 40% is the app's own rule (no study sets this number)
    const c0 = wkSets(0), prev = [1, 2, 3, 4].map(wkSets);
    for (const m of STRENGTH_MUSCLES.filter(m => m !== '코어')) { const avg = prev.reduce((t, n) => t + (n[m] || 0), 0) / 4, c = c0[m] || 0; if (avg >= 4 && c >= avg * 1.4 && c - avg >= 6) surge.push({ m, c: r1(c), avg: Math.round(avg) }); } }
  let level, title;
  const lowVol = peak < 15; // a few strength sets a week (e.g. mostly cardio): deload talk doesn't apply
  if (active < 3) { level = 'info'; title = '데이터 수집 중'; }
  else if (lowVol) { level = 'info'; title = '근력 볼륨이 낮아 해당 없음'; reasons.length = 0; okNotes.length = 0; okNotes.push(`최근 8주 중 가장 많은 주가 ${peak}세트예요. 디로딩은 주 15세트 이상 꾸준히 쌓일 때 의미가 있어요.`); }
  else if (inDeload) {
    level = 'good'; title = '디로딩 주간 진행 중';
    reasons.length = 0;
    reasons.push(deloadOn(today()) ? `디로딩 주간이에요 (${shortDate(DB.settings.deload.to)}까지) — 볼륨·정체 경고를 멈췄어요.` : `최근 7일 근력 세트가 ${cur.sets}세트로 고점(${peak}세트)의 ${Math.round(cur.sets / peak * 100)}% — 회복 주간으로 보고 볼륨·정체 경고를 멈췄어요.`);
    reasons.push('다음 주에 원래 볼륨으로 돌아가면 됩니다.');
  }
  else if (pts >= 4 && !(surge.length && surge.length <= 2 && down.every(p => surge.some(x => x.m === p.m)))) { level = 'bad'; title = '디로딩 권장'; }
  else if (surge.length && (pts >= 2 || down.some(p => surge.some(x => x.m === p.m)))) {
    level = 'warn'; title = `${surge.map(x => mName(x.m)).join('·')}만 줄이기`;
    reasons.unshift(`최근 7일 ${surge.map(x => `${mName(x.m)} ${x.c}세트 (직전 4주 평균 ${x.avg})`).join(', ')} — 한 부위에 몰렸어요. 전신 디로딩보다 이 부위만 평소 양으로 돌리는 게 먼저예요.`);
  }
  else if (pts >= 2) { level = 'warn'; title = '피로 신호 — 지켜보는 중'; }
  else if (surge.length) { level = 'warn'; title = `${surge.map(x => mName(x.m)).join('·')} 세트 급증 — 지켜보는 중`;
    reasons.unshift(`최근 7일 ${surge.map(x => `${mName(x.m)} ${x.c}세트 (직전 4주 평균 ${x.avg})`).join(', ')}. ${VOL_NOTE} 기록은 아직 버티고 있어요. 피곤하면 다음 주 이 부위만 평소 양으로 돌리세요 — 40%는 앱 자체 기준이에요.`); }
  else { level = 'good'; title = justDeloaded ? '디로딩 완료 — 다시 쌓아갈 때' : '계속 가도 돼요'; }
  if (justDeloaded && !inDeload) okNotes.unshift('지난주 디로딩을 했어요 — 고볼륨 연속 카운트를 새로 시작했어요.');

  const base = cur.sets || Math.round(weeks.slice(-4).reduce((a, x) => a + x.sets, 0) / 4) || 0;
  // how to deload: a lighter week by default; full rest when the body is asking for it (pain, very low condition,
  // poor sleep) — a lighter week keeps strength better, a full week off is fine when recovery itself is the problem
  const restWhy = [];
  if (cur.sore != null && cur.sore >= 4) restWhy.push('근육통이 심해요');
  if (cur.condN >= 3 && cur.cond <= 2) restWhy.push('컨디션이 계속 낮아요');
  if (cur.sleepN >= 3 && cur.sleep < 5.5) restWhy.push('잠이 많이 부족해요');
  if (down.length >= 3 && cur.sore != null && cur.sore >= 3.5) restWhy.push('여러 운동에서 무게가 떨어지고 있어요');
  const mode = restWhy.length >= 2 || (cur.sore != null && cur.sore >= 4.5) ? 'rest' : 'light';
  return { surge, mode, restWhy, preSet, preAdd, appWeeks, weeks, peak, streak, active, level, title, reasons, okNotes, pts, base, cur, prog, stalled, inDeload: inDeload && !lowVol, justDeloaded, recovering, lowVol };
}

/* weekly set range per muscle: legs combine quads, hamstrings, glutes and calves, so their range is wider */
/* shoulders and arms are several muscles (three delt heads, biceps + triceps): the 10–20 sets/week guide is
   per muscle, so their summed sets can't be held against one muscle's range — each head is judged on its own */
const MULTI_HEAD = { 어깨: ['deltF', 'deltS', 'deltR'], 팔: ['biceps', 'triceps'] };
function regionWeekly(ratio) {
  const t = regionTotals(addDays(today(), -13), today()), first = (allSets()[0] || {}).date || today();
  const span = Math.min(14, Math.max(7, daysBetween(first, today()) + 1));
  for (const k in t) t[k] = t[k] * 7 / span;
  if (ratio) for (const [m, ks] of Object.entries(REG_GROUP)) for (const k of ks) if (t[k] != null && ratio[m]) t[k] *= ratio[m];
  return t;
}
function headStatus(m, RW) {
  const hs = (MULTI_HEAD[m] || []).map(k => { const v = RW[k] || 0, [lo, hi] = REG_RANGE[k]; return { k, v, lo, hi, t: (v - lo) / (hi - lo) }; });
  return { hs, high: hs.filter(h => h.v > h.hi), low: hs.filter(h => h.v < h.lo), t: hs.length ? hs.reduce((a, h) => a + Math.max(-0.5, Math.min(h.t, 2)), 0) / hs.length : 0 };
}
function volRange(m) { return m === '다리' ? [14, 30] : (m === '팔' || m === '코어') ? [6, 20] : [10, 20]; } // ACSM 2026: ≥10/wk, gains level off ~18–20
function nutritionAnalysis() {
  const t = today(), days = [];
  for (let i = 0; i < 7; i++) { const k = addDays(t, -i), d = dayRO(k); if ((d.meals || []).length) days.push(mealTotals(d.meals)); }
  const n = days.length, bw = latestBodyweight();
  if (!n) return { n: 0, bw };
  const avg = key => days.reduce((a, x) => a + x[key], 0) / n;
  return { n, bw, k: avg('k'), p: avg('p'), c: avg('c'), f: avg('f'), ppk: bw ? avg('p') / bw : null };
}

/* diet-based recommendations — only used when the diet tab is on */
function nutritionRecs(nu, add, totalAll) {
  if (nu.n >= 3) {
    if (nu.ppk != null) {
      const gp = goal().p, deficit = goal().kc < 1;
      if (nu.ppk < gp) add('warn', 6, `단백질 체중 1kg당 ${r1(nu.ppk)}g · ${goal().l} 기준 ${gp}g`, deficit ? `칼로리를 줄이는 동안엔 근육을 지키려면 단백질을 평소보다 높게(약 ${gp}g/kg) 잡는 게 권장돼요. 체중 ${nu.bw}kg 기준 하루 약 ${Math.round(gp * nu.bw)}g.` : `근성장 효과가 최대치에 가까워지는 기준은 하루 약 1.6g/kg이에요. 체중 ${nu.bw}kg 기준 하루 약 ${Math.round(gp * nu.bw)}g.`, `하루 +${Math.round(gp * nu.bw - nu.p)}g — 닭가슴살 100g(31g) 또는 그릭요거트+프로틴 1스쿱(약 34g)`, deficit ? 'Helms 2014 · Morton 2018' : 'Morton 2018');
      else add('good', 1, `단백질 충분 · ${r1(nu.ppk)}g/kg`, `${goal().l} 기준 ${gp}g/kg 이상을 지키고 있어요.`, '', deficit ? 'Helms 2014' : 'Morton 2018');
    } else add('info', 2, '체중을 입력하면 단백질 분석이 정확해져요', `최근 평균 단백질 ${Math.round(nu.p)}g. 체중 대비(g/kg)로 봐야 판단할 수 있어요.`, '바디 탭에 인바디나 체중을 기록하세요.', '');
    const G = DB.settings.goals;
    if (nu.k > G.kcal * 1.15) add('info', 2, `평균 섭취 ${fmtInt(nu.k)}kcal — 목표보다 ${Math.round((nu.k / G.kcal - 1) * 100)}% 많음`, `${goal().l} 목표(${fmtInt(G.kcal)}kcal)보다 많이 먹고 있어요. 체중 추세(바디 탭)와 같이 보세요.`, '', '');
    else if (nu.k < G.kcal * 0.8) add('info', 2, `평균 섭취 ${fmtInt(nu.k)}kcal — 목표보다 ${Math.round((1 - nu.k / G.kcal) * 100)}% 적음`, `${goal().l} 목표(${fmtInt(G.kcal)}kcal)보다 적어요. 회복에 에너지가 부족할 수 있어요. (기록 누락일 수도 있어요)`, '', '');
  } else if (totalAll >= 5) add('info', 1, '식단 기록이 부족해요', `최근 7일 중 ${nu.n}일만 기록됐어요. 3일 이상 기록되면 영양 분석이 시작돼요.`, '', '');

}

/* staple exercises per muscle, used when you have no history for it yet */
const CORE_EX = {
  가슴: ['fw-bench', 'fw-incline-db', 'cb-cross', 'fw-db-fly'], 등: ['lf-pulldown', 'fw-bbrow', 'cb-row', 'fw-pullup', 'fw-dbrow'],
  어깨: ['fw-ohp', 'fw-db-ohp', 'fw-lateral', 'fw-reardelt'], 다리: ['fw-squat', 'lf-legpress', 'fw-rdl', 'tg-legcurl', 'hs-legext'],
  팔: ['fw-bbcurl', 'cb-pushdown', 'fw-dbcurl', 'fw-skull'], 코어: ['cy-abcrunch', 'fw-hangleg', 'fw-rollout'],
};
function suggestEquipmentFor(m, n) {
  const counts = {};
  for (const s of allSets()) if (s.m === m && !isCardioSet(s)) counts[s.eq] = (counts[s.eq] || 0) + 1;
  const used = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id]) => eqById(id)).filter(Boolean);
  // the ones you already use first, then fill from the catalogue (free weights first: every gym has them)
  const core = (CORE_EX[m] || []).filter(id => !backSafe() || !BACK_LIFT.has(id)), rank = e => { const i = core.indexOf(e.id); return i >= 0 ? i : 100 + (e.kind === 'free' ? 0 : 1); };
  const cat = allEq().filter(e => e.m === m && e.kind !== 'cardio' && e.kind !== 'crossfit' && !used.includes(e)).sort((a, b) => rank(a) - rank(b));
  return used.concat(cat).slice(0, n || 2);
}

function habitChecks(b) {
  const from = addDays(b, -27), ss = setsBetween(from, b).filter(x => !isCardioSet(x)), out = {};
  // a) one movement on many machines: none of them gets enough sessions to show whether it's going up
  const byT = {};
  for (const x of ss) { const t = x.type || typeOfEq(eqOrRecord(x.eq) || {}); if (!t || t === x.name) continue; (byT[t] = byT[t] || {}); (byT[t][x.eq] = byT[t][x.eq] || new Set()).add(x.date); }
  const spread = Object.entries(byT).map(([t, m]) => { const n = Object.values(m).map(v => v.size), top = Object.entries(m).sort((p, q) => q[1].size - p[1].size)[0]; return { t, k: n.length, max: Math.max(...n), sess: n.reduce((p, q) => p + q, 0), top: eqOrRecord(top[0]) }; })
    .filter(x => x.k >= 4 && x.max <= 3 && x.sess >= 6).sort((p, q) => q.k - p.k);
  if (spread.length) {
    const L = spread.slice(0, 3);
    out.spread = { t: `기록이 여러 기구로 나뉨 · ${L.map(x => `${x.t} ${x.k}개`).join(' · ')}`,
      d: `4주 동안 ${L.map(x => `${x.t} ${x.sess}번을 기구 ${x.k}개로`).join(', ')} 나눠서 했어요. 여러 기구를 쓰는 것 자체는 문제가 아니에요. 다만 기구마다 무게를 서로 비교할 수 없어서, 어느 것도 3번 넘게 안 하면 늘고 있는지 정체인지 앱이 판단을 못 해요.`,
      act: `기록을 보고 싶은 패턴만 기준 기구 하나를 정해 꾸준히 하세요${L[0].top ? ` (예: ${L[0].t}는 ${[L[0].top.brand, L[0].top.name].filter(Boolean).join(" ")})` : ''}. 나머지는 보조로 돌려도 돼요.` };
  }
  // b) all sets at one weight ending on the same rep (10·10·10·10): near failure, reps usually drop 1–3 by the last set
  const g = {}; for (const x of ss) { const k = x.date + '|' + x.eq; (g[k] = g[k] || []).push(x); }
  let n = 0, flat = 0, rirN = 0;
  // following the app's own advice (2–3 reps in reserve, 90 s+ rest) gives 10·10·10, so one flat session means nothing;
  // only the same weight with the same flat reps three sessions running (no progress, no fatigue) is a signal
  const sig = arr => setKg(arr[0]) + '×' + arr.map(x => +x.r).join('·'), byEq = {};
  for (const [k, arr] of Object.entries(g)) (byEq[arr[0].eq] = byEq[arr[0].eq] || []).push([k.split('|')[0], arr]);
  const stuck = new Set();
  for (const L of Object.values(byEq)) { L.sort((a, b) => a[0] < b[0] ? -1 : 1); for (let i = 2; i < L.length; i++) if (sig(L[i][1]) === sig(L[i - 1][1]) && sig(L[i][1]) === sig(L[i - 2][1])) stuck.add(L[i][1]); }
  for (const arr of Object.values(g)) {
    if (arr.length < 3 || !(setKg(arr[0]) > 0) || arr.some(x => Math.abs(setKg(x) - setKg(arr[0])) > 0.01)) continue;
    n++; const r = arr.map(x => +x.r), lr = arr[arr.length - 1].rir;
    if (r[r.length - 1] >= r[0] && !(lr != null && +lr <= 2) && stuck.has(arr)) flat++; // last set as good as the first, unless they logged it as close to failure
  }
  for (const x of ss) if (x.rir != null) rirN++;
  const ten = ss.filter(x => +x.r === 10).length;
  if (n >= 6 && flat >= 2) out.flat = {
    t: `같은 무게·같은 횟수가 3번째 반복 · ${flat}번`,
    d: `같은 종목을 같은 무게·같은 횟수로 3번 연달아 한 경우가 ${flat}번 있었어요. 진전도 없고 지친 기색도 없다면 여유가 남았을 수 있어요.`,
    act: `여유가 3회 넘게 남았다면 한 단계 올려볼까요? 마지막 세트에 "몇 회 더 할 수 있었는지(RIR)"를 남기면 더 정확히 봐드려요.` };
  return out;
}
function buildReport() {
  const [a, b] = weekRange(0);
  const sets7 = setsBetween(a, b);
  const mv = muscleVolume(sets7);
  // weekly average over 14 days, used for deficit/excess calls (smoother than one rolling week)
  const mv14 = muscleVolume(setsBetween(addDays(b, -13), b));
  const span14 = Math.min(14, Math.max(7, daysBetween((allSets()[0] || { date: b }).date, b) + 1));
  mv14.dW = {}; mv14.ratio = {};
  /* under two weeks of history the window starts on a workout day, so a part done on day 1 and again
     on day 7 gets counted twice in "one week". Estimate its real spacing instead: n sessions spread over
     (last − first) days means one every (last − first)/(n − 1) days. */
  const short = span14 < 14, s14 = setsBetween(addDays(b, -13), b);
  for (const m of STRENGTH_MUSCLES) {
    let span = span14;
    if (short) { const ds = [...new Set(s14.filter(x => x.m === m && !isCardioSet(x)).map(x => x.date))].sort(); if (ds.length >= 3) span = Math.min(span14, Math.max(7, daysBetween(ds[0], ds[ds.length - 1]) * ds.length / (ds.length - 1))); } // two days aren't a rhythm yet, and a guess never makes one week hold more than was done
    mv14.ratio[m] = span14 / span;
    mv14.dW[m] = mv14.direct[m] * 7 / span;
  }
  // indirect sets follow the frequency of the exercise that produced them (rows → biceps at the back-day rate)
  if (short) {
    const raw = mv14.vol; mv14.vol = {}; for (const m of STRENGTH_MUSCLES) mv14.vol[m] = 0;
    for (const x of workSets(s14)) { // the same counting as everywhere else: ramp-up sets out, minor helpers 0
      if (isCardioSet(x) || mv14.vol[x.m] == null) continue;
      const f = 7 / span14 * (mv14.ratio[x.m] || 1);
      mv14.vol[x.m] += f;
      for (const [m2, v] of Object.entries((TYPE_INFO[x.type] || {}).sec || {})) if (mv14.vol[m2] != null && m2 !== x.m) mv14.vol[m2] += countW(v) * f;
    }
    void raw;
  } else for (const m of STRENGTH_MUSCLES) mv14.vol[m] = mv14.vol[m] * 7 / span14;
  const dl = deloadAnalysis();
  const nu = nutritionAnalysis();
  const recs = [];
  const add = (lv, prio, t, d, act, src) => recs.push({ lv, prio, t, d, act, src });
  const strengthSets = sets7.filter(s => !isCardioSet(s)).length;
  const totalAll = allSets().length;

  if (totalAll < 5) add('info', 0, '기록이 쌓이면 분석이 시작돼요', '세트를 일주일 정도 기록하면 부위별 볼륨, 정체, 디로딩 시점을 분석해 드려요.', '운동 탭에서 기구를 골라 세트를 기록하세요.', '');

  if (dl.level === 'warn' && dl.surge && dl.surge.length && /만 줄이기$/.test(dl.title)) add('warn', 8, `${dl.title} — 다음 주는 평소 양으로`, dl.reasons.join(' '), dl.surge.map(x => `${mName(x.m)} 주 ${x.avg}세트 안팎으로`).join(', ') + ', 나머지 부위는 그대로', 'Bell 2023 · Rogerson 2024');
  if (dl.level === 'bad') add('bad', 10, dl.mode === 'rest' ? '이번 주는 3–5일 쉬세요' : '이번 주는 가볍게', dl.reasons.join(' '), dl.mode === 'rest' ? `${dl.restWhy.join(' · ')} — 가볍게 하는 것보다 쉬는 게 나아요. 복귀 첫 주는 무게 90%, 세트 70%로.` : `세트를 절반 정도로(${dl.base}세트 → ${Math.round(dl.base * .5)}–${Math.round(dl.base * .6)}세트), 무게는 유지하고 세트마다 2–3회 남기기. 다음 주 원래대로.`, 'Bell 2022 · Coleman 2024');
  else if (dl.level === 'warn' && dl.surge && dl.surge.length && /지켜보는 중$/.test(dl.title)) add('warn', 7, `최근 7일 ${dl.surge.map(x => `${mName(x.m)} ${x.c}세트`).join(' · ')} — 직전 4주 평균(${dl.surge.map(x => x.avg).join('·')})보다 많아요`, dl.reasons.join(' '), `기록은 버티고 있어요. 피곤하면 다음 주 ${dl.surge.map(x => `${mName(x.m)}만 ${x.avg}세트 안팎으로`).join(', ')} 돌리고, 나머지는 평소대로.`, '앱 기준 · Bell 2023');
  else if (dl.level === 'warn') add('warn', 7, '피로 신호가 조금 보여요', dl.reasons.join(' '), '아직 디로딩까진 아니에요. 잠·식사를 챙기고, 이번 주 무게가 더 떨어지거나 세트 사이 횟수가 계속 빠지면 그때 가볍게 가요.', 'Bell 2023 · Coleman 2024');

  if (dl.inDeload) add('good', 9, '디로딩 주간 — 계획대로 가고 있어요', '이번 주는 일부러 가볍게 하는 주라 볼륨 부족·정체 경고를 띄우지 않아요.', '무게는 유지하고 세트만 줄인 상태로 마무리한 뒤, 다음 주 원래 루틴으로 복귀하세요.', 'Bell 2022');
  if (strengthSets >= 6 && !dl.inDeload) {
    const accessoryLow = [], low = [], high = [], once = [];
    let RWr = null;
    for (const m of STRENGTH_MUSCLES) {
      const v = mv14.vol[m], [lo, hi] = volRange(m);
      const accessory = m === '코어' || m === '팔';
      if (accessory && v < lo) { accessoryLow.push(`${m} 주 ${r1(v)}세트`); continue; }
      if (!accessory && v < lo - 2 && mv14.dW[m] > 0) low.push([m, v, lo]);
      else if (MULTI_HEAD[m]) {
        const H = headStatus(m, RWr || (RWr = regionWeekly(mv14.ratio)));
        for (const x of H.high) high.push(`${REGIONS[x.k]} ${r1(x.v)}`);
      } else if (v > hi) {
        high.push(`${m} ${r1(v)}`);
      }
      if (span14 >= 10 && mv14.direct[m] * 7 / span14 >= 8 && mv14.days[m].size <= Math.ceil(span14 / 7)) once.push(`${m} ${Math.round(mv14.direct[m] * 7 / span14)}`);
    }
    if (high.length) add('info', 2, `고볼륨 · ${high.join(' · ')}세트/주`, '20세트를 넘겨도 근성장은 조금씩 더 늘 수 있어요(주 30–45세트 그룹이 더 컸던 연구도 있어요). 다만 세트당 효율은 떨어지고 회복 부담이 커지는 구간이고, 이 구간 연구는 아직 적어요.', '근육통·컨디션이 괜찮고 무게가 늘고 있으면 유지해도 돼요. 정체되거나 피곤하면 이 부위부터 줄이세요.', 'Schoenfeld 2019 · Pelland 2024');
    // 4-week habits that hide progress: one movement spread over many machines, and sets that all end on the same rep
    const H = habitChecks(b); if (H.spread) add('info', 2, H.spread.t, H.spread.d, H.spread.act, ''); if (H.flat) add('warn', 4, H.flat.t, H.flat.d, H.flat.act, 'Robinson 2024 · Refalo 2023');
    if (once.length) add('info', 1, `주 1회에 몰아서 · ${once.join(' · ')}세트`, '볼륨이 같다면 빈도 자체의 근비대 효과는 작아서 분할 방식(브로 스플릿)도 괜찮아요. 다만 한 세션에 많이 몰면 뒤쪽 세트의 질이 떨어지기 쉽고, 근력 향상엔 빈도가 도움이 돼요.', '정체되면 부위당 세트를 주 2회로 나눠보세요.', 'Pelland 2024 · Schoenfeld 2016');
    if (low.length) {
      const [m0, v0, lo0] = low[0];
      const eqs = suggestEquipmentFor(m0, 2).map(e => e.name).join(', ');
      add('info', 5, low.map(([m, v]) => `${m} ${r1(v)}`).join(' · ') + `세트/주 · 조금 더 해볼 만해요`,
        `근비대 목적이면 부위당 주 ${lo0}세트 안팎부터 효과가 확실해져요. 최근 2주 평균이고, 간접 자극(예: 벤치프레스의 삼두)은 0.5세트로 계산했어요.`,
        low.map(([m, v, lo]) => `${m} +${Math.ceil(lo - v)}세트`).join(', ') + (eqs ? ` — ${m0} 추천: ${eqs}` : ''), 'Schoenfeld 2017 · Pelland 2024');
    }
    if (false && accessoryLow.length) add('info', 2, `보조 부위 · ${accessoryLow.join(', ')}`, '팔·코어는 큰 운동에서 간접 자극을 받지만, 따로 키우고 싶다면 주 6세트 정도가 출발점이에요.', '관심 있는 부위만 세션 끝에 2–3세트 추가하세요.', 'Pelland 2024');
    // balance
    // balance: compound presses vs compound pulls over 2 weeks (isolation work like laterals/curls left out)
    const PUSHC = new Set(['벤치프레스', '인클라인 프레스', '디클라인 프레스', '체스트 프레스', '딥스', '푸시업', '숄더 프레스', '핸드스탠드 푸시업']);
    const PULLC = new Set(['랫 풀다운', '풀업', '로우', '머슬업', '로프 클라임', '풀오버']);
    let push = 0, pull = 0, quad = 0, ham = 0;
    for (const s of setsBetween(addDays(b, -13), b)) { if (isCardioSet(s)) continue; if (PUSHC.has(s.type)) push++; if (PULLC.has(s.type)) pull++; const tg = (TYPE_INFO[s.type] || {}).tag; if (tg === 'quad') quad++; if (tg === 'ham') ham++; }
    if (push + pull >= 16 && push > pull * 1.5) add('info', 4, `2주간 미는 운동 ${push} : 당기는 운동 ${pull}세트`, '벤치·숄더프레스 같은 미는 운동에 비해 로우·풀다운이 적어요. 어깨 균형을 위해 비슷하게 맞추는 게 일반적인 권장이에요.', `로우·풀다운 주 +${Math.ceil((push - pull) / 2 / 1.2)}세트`, '');
    if (quad + ham >= 16 && quad > ham * 2.2) add('info', 2, `하체: 앞(대퇴사두) ${quad} : 뒤(햄스트링·둔근) ${ham}`, '레그 익스텐션·프레스 위주로 하체 뒤쪽 자극이 적어요.', '레그 컬·루마니안 데드리프트·힙 쓰러스트를 추가하세요.', '');
  }

  const flags = prFlags(), prs7 = sets7.filter(x => flags.has(x.id));
  if (prs7.length) {
    const names = [...new Set(prs7.map(x => x.name))];
    add('good', 6, `이번 주 PR ${prs7.length}개`, `${names.slice(0, 4).join(', ')}${names.length > 4 ? ` 외 ${names.length - 4}개` : ''}에서 기록을 넘었어요.`, '', '');
  }
  if (!dl.inDeload && !dl.recovering) for (const p of dl.prog.filter(x => x.status === 'flat').slice(0, 2)) add('info', 3, `${p.name} 정체`, `${p.brand ? p.brand + ' · ' : ''}최근 운동한 2주 최고 추정 최대 ${r1(p.rec)}kg, 그 전 최고 ${r1(p.prior)}kg.`, '반복 범위를 바꾸거나(예: 8–10 → 12–15회), 마지막 세트를 RIR 0–1까지 밀거나, 1.25–2.5kg 단위로 증량해보세요.', '');
  for (const p of dl.prog.filter(x => x.status === 'up').slice(0, 2)) add('good', 1, `${p.name} 상승 중 +${Math.round(p.pct * 100)}%`, `추정 최대 ${r1(p.prior)} → ${r1(p.rec)}kg.`, '지금 방식을 유지하세요.', '');

  if (SHOW_DIET) nutritionRecs(nu, add, totalAll);

  recs.sort((x, y) => y.prio - x.prio);
  return { mv, mv14, dl, nu, recs, strengthSets, range: [a, b] };
}

/* ---------- exercise mix within a muscle (last 4 weeks) ----------
   Not warnings: notes on which part of a muscle gets little direct work, for people who want to even it out. */
function mixTips() {
  const ss = setsBetween(addDays(today(), -27), today()).filter(s => !isCardioSet(s));
  const n = f => ss.filter(f).length;
  const nm = s => `${s.name || ''} ${s.type || ''}`;
  const tips = [];
  const chest = n(s => s.m === '가슴'), incline = n(s => s.m === '가슴' && /인클라인/.test(nm(s)));
  if (chest >= 8 && incline / chest < 0.2) tips.push({ m: '가슴', t: `윗가슴 · 인클라인 ${incline}/${chest}세트`, d: '가슴 운동이 대부분 평평한 각도예요. 인클라인 프레스는 윗가슴(쇄골 쪽) 두께를 더 키웠다는 연구가 있어요(초보자 대상 1건이라 참고 수준).', ex: ['fw-incline-db', 'fw-incline-bb', 'hs-incline'], src: 'Chaves 2020' });
  const vert = n(s => /랫 풀다운|풀업|풀오버|머슬업|친업/.test(nm(s))), horiz = n(s => s.type === '로우');
  if (vert + horiz >= 8 && (vert === 0 || horiz === 0 || Math.min(vert, horiz) / (vert + horiz) < 0.2)) {
    const lowV = vert < horiz;
    tips.push({ m: '등', t: `${lowV ? '수직 당기기(풀다운·풀업)' : '수평 당기기(로우)'} ${lowV ? vert : horiz}/${vert + horiz}세트`, d: lowV ? '로우 위주예요. 위에서 끌어내리는 운동은 광배근(등 넓이) 쪽을 더 쓰는 경향이 있어요.' : '풀다운 위주예요. 로우는 등 중앙(능형근·승모근 중하부) 두께에 더 관여해요.', ex: lowV ? ['lf-pulldown', 'fw-pullup', 'hs-pulldown'] : ['cb-row', 'fw-bbrow', 'hs-row'], src: '' });
  }
  const press = n(s => s.type === '숄더 프레스'), lat = n(s => s.type === '레터럴 레이즈'), rear = n(s => s.type === '리어 델트');
  if (press >= 6 && lat === 0) tips.push({ m: '어깨', t: `측면 어깨 · 레터럴 레이즈 0세트`, d: '프레스는 앞쪽 어깨를 주로 쓰고 옆쪽(어깨 넓이)은 상대적으로 덜 써요.', ex: ['fw-lateral', 'cb-lateral', 'tg-lateral'], src: '' });
  if (press + lat >= 10 && rear === 0) tips.push({ m: '어깨', t: `후면 어깨 · 0세트`, d: '앞·옆에 비해 뒤쪽 어깨 운동이 없어요. 로우·풀다운에서 간접 자극은 받지만 따로 하면 어깨 균형에 도움이 돼요.', ex: ['cb-facepull', 'fw-reardelt'], src: '' });
  const quad = n(s => /스쿼트|레그 프레스|런지/.test(s.type || '')), ext = n(s => s.type === '레그 익스텐션'), curl = n(s => s.type === '레그 컬');
  const lying = n(s => s.type === '레그 컬' && /라잉/.test(s.name || ''));
  if (quad >= 8 && curl === 0) tips.push({ m: '다리', t: `햄스트링 · 레그 컬 0세트`, d: '스쿼트 위주 훈련으로는 햄스트링이 거의 자라지 않았다는 연구가 있어요. 무릎을 굽히는 레그 컬이 직접 자극이에요.', ex: ['tg-legcurl', 'lf-lyingcurl'], src: 'Kubo 2019' });
  else if (curl >= 6 && lying / curl > 0.8) tips.push({ m: '다리', t: `햄스트링 · 라잉 컬 위주`, d: '같은 레그 컬이라도 앉아서 하는 시티드 컬이 햄스트링을 더 늘어난 자세에서 써서 근비대가 더 컸어요.', ex: ['tg-legcurl'], src: 'Maeo 2021' });
  if (quad >= 8 && ext === 0) tips.push({ m: '다리', t: `대퇴직근 · 레그 익스텐션 0세트`, d: '스쿼트는 허벅지 앞쪽 중 대퇴직근(가운데 긴 근육)을 잘 키우지 못했어요. 레그 익스텐션이 이 부분을 직접 써요.', ex: ['hs-legext', 'cy-legext'], src: 'Kubo 2019' });
  const tri = n(s => s.type === '트라이셉 익스텐션'), over = n(s => s.type === '트라이셉 익스텐션' && /오버헤드|머리 위/.test(s.name || ''));
  if (tri >= 6 && over === 0) tips.push({ m: '팔', t: `삼두 · 오버헤드 익스텐션 0세트`, d: '팔을 머리 위로 올린 익스텐션이 푸시다운보다 삼두(특히 긴 갈래)를 약 1.4배 더 키웠어요.', ex: ['fw-ohext'], src: 'Maeo 2023' });
  return tips;
}
