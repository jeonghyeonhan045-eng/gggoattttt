/* 오운완 — 분석 탭. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   11. VIEW — 분석
   ===================================================================== */
const ICON = { good: '✓', warn: '!', bad: '!!', info: 'i' };
const LV_LABEL = { good: '양호', warn: '주의', bad: '필요', info: '정보' };

/* training advice that follows the chosen goal; uses this week's logs, not generic rules */
const MAIN_REG = ['chestU', 'chestL', 'lats', 'latsL', 'midback', 'deltS', 'deltR', 'biceps', 'triceps', 'quads', 'hams', 'glutes', 'abs'];
// helpers that work with other muscles and rarely get their own exercise: shown on maps, never judged
const ASSIST_REG = new Set(['calves', 'forearm', 'serratus', 'gluteMed']);
function goalTrainHtml(R, RW, ES) {
  const key = goalKey(), base = goalBase(), G = GOALS[key], items = [];
  const prog = progression().filter(r => ['up', 'flat', 'down'].includes(r.status)), down = prog.filter(r => r.status === 'down'), up = prog.filter(r => r.status === 'up');
  const carMin = ES.per.reduce((a, x) => a + x.carMin, 0);
  // per week over the time actually logged (a 2-week-old log divided by 4 weeks read as half the real frequency)
  const ss28 = setsBetween(addDays(today(), -27), today()).filter(s => !isCardioSet(s)), first28 = (allSets().find(s => !isCardioSet(s)) || {}).date || today();
  const wk28 = Math.min(4, Math.max(1, (daysBetween(first28, today()) + 1) / 7));
  const days28 = new Set(ss28.map(s => s.date)).size / wk28;
  const ib = DB.inbody.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), vfl = (ib.filter(e => e.vfl != null).pop() || {}).vfl;
  const wkSets = STRENGTH_MUSCLES.reduce((a, m) => a + (R.mv14.dW[m] || 0), 0);
  if (!wkSets && !carMin) return '';
  // trained regions that sit under their range, biggest gap first
  const trainedG = Object.keys(REG_GROUP).filter(m => (R.mv14.dW[m] || 0) >= 0.5);
  // sub-regions: no set quotas (app estimates) — only regions worked indirectly, with nothing aimed at them
  const lowRegs = (typeof recentRegionFindings === 'function' ? recentRegionFindings().out : []).filter(f => ['indirect', 'none'].includes(f.kind)) // this card labels them as helper-only work.map(f => ({ k: f.k, v: RW[f.k] || 0 }));
  const regTxt = l => l.slice(0, 2).map(x => x.k === 'triceps' ? '삼두 장두(오버헤드 없음)' : `${REGIONS[x.k]} ${r1(x.v)}세트(간접)`).join(', ');
  const progItem = need => down.length >= 2
    ? ['warn', `추정 최대 무게가 떨어진 종목 ${down.length}개`, `${down.slice(0, 2).map(r => r.name).join(', ')}. ${need}`]
    : prog.length ? ['good', `무게 유지·상승 중 (${prog.length}종목 중 오름 ${up.length})`, '기록이 떨어지지 않고 있어요.'] : null;
  if (wkSets < 0.5) items.push(['info', '최근 2주 근력운동 기록이 없어요', base === 'cut' ? '감량 중 근육을 지키려면 주 2회 이상 근력운동이 권장돼요. 유산소만 하면 빠지는 체중 중 근육 비율이 커져요.' : key === 'strength' ? '힘을 키우려면 근력운동이 기본이에요. 주 2–3회, 스쿼트·벤치·데드 같은 큰 동작부터 시작해보세요.' : key === 'leanbulk' || key === 'bulk' ? '증량은 근력운동이 있어야 늘어난 체중이 근육으로 가요. 주 2회 이상, 근육별 주 10세트 정도부터 시작해보세요.' : '주 2회 이상 근력운동이 권장돼요.', 'WHO 2020']);
  if (key === 'strength') {
    const p = progItem('힘 목표에선 추정 최대 무게가 오르는 게 제일 중요한 지표예요. 떨어지면 잠도·회복부터 점검하세요.'); if (p) items.push(p);
    items.push(['info', `${wk28 < 4 ? `최근 ${Math.round(wk28 * 7)}일` : '최근 4주'} 주 ${r1(days28)}회`, '같은 볼륨이면 근육 크기는 빈도 영향이 작지만, 근력은 같은 동작을 주 2–3회 나눠 할수록 더 올랐어요. 메인 종목은 1–6회 무겁게, 보조 종목은 8–12회로.', 'Pelland 2024']);
  } else if (key === 'health') {
    items.push([carMin >= 150 ? 'good' : 'info', `유산소 최근 7일 ${carMin}분`, carMin >= 150 ? '권장량(주 150–300분) 안이에요.' : '권장량은 주 150–300분이에요. 빠르게 걷기, 자전거도 포함돼요.', 'WHO 2020']);
    items.push([days28 >= 2 ? 'good' : 'info', `근력운동 주 ${r1(days28)}회`, '큰 근육을 쓰는 근력운동 주 2회 이상이 권장돼요. 무겁지 않아도 돼요.', 'WHO 2020']);
  } else if (base === 'cut') {
    if (key === 'contest') items.push(['info', '컷팅 속도', '이미 마른 상태일수록 천천히 빼야 근육을 지켜요. 엘리트 선수 연구에서 주 0.7%씩 뺀 그룹은 근육이 늘었고, 1.4%씩 뺀 그룹은 그대로였어요. 바디 탭 체중 추세로 속도를 확인하세요.', 'Garthe 2011']);
    const p = progItem('감량 중엔 세트를 줄이더라도 무게(강도)를 지키는 게 근육 유지의 핵심이에요. 피곤하면 세트부터 줄이세요.'); if (p) items.push(p);
    if (wkSets >= 0.5) items.push(['info', `주 ${r1(wkSets)}세트 (직접)`, '감량 중엔 평소 볼륨의 1/3 정도로 줄여도 근육 크기는 유지됐어요. 세트를 늘리기보다 무거운 무게를 남겨두세요.', 'Bickel 2011']);
    const vh = vfl != null && vfl >= 10;
    items.push([carMin >= 150 ? 'good' : 'info', `유산소 최근 7일 ${carMin}분`, `${carMin >= 150 ? '건강 권장량(주 150–300분) 안이에요.' : `건강 권장량은 주 150–300분이에요(빠르게 걷기 포함).`}${vh ? ` 내장지방레벨이 ${trimNum(vfl)}이라 유산소 비중을 두는 게 좋아요. 체중이 그대로여도 유산소는 내장지방을 줄였어요.` : ''}`, vh ? 'WHO 2020 · Vissers 2013' : 'WHO 2020']);
  } else if (key === 'recomp') {
    if (days28 > 0) items.push([days28 >= 3 ? 'good' : 'info', `${wk28 < 4 ? `최근 ${Math.round(wk28 * 7)}일` : '최근 4주'} 주 ${r1(days28)}회 근력운동`, days28 >= 3 ? '체형 바꾸기는 꾸준함이 제일 중요해요. 잘 하고 있어요.' : '체형 바꾸기는 칼로리 차이가 작아서 운동 자극이 근육 쪽으로 가게 하는 게 핵심이에요. 주 3회 이상이 좋아요.', 'Barakat 2020']);
    const p = progItem('유지 칼로리 근처에서는 무게를 조금씩 올리는 게 근육이 늘고 있다는 신호예요. 단백질(몸 탭 목표)도 확인하세요.'); if (p) items.push(p);
    if (lowRegs.length) items.push(['info', `볼륨 여유: ${regTxt(lowRegs)}`, '다른 운동에서 돕는 정도로만 쓰인 부위예요. 이 부위는 직접 하는 운동이 있어야 잘 자라요. 체형을 바꾸고 싶은 부위라면 하나 넣어보세요.']);
  } else if (key === 'keep') {
    if (days28 > 0) items.push([days28 >= 2 ? 'good' : 'info', `${wk28 < 4 ? `최근 ${Math.round(wk28 * 7)}일` : '최근 4주'} 주 ${r1(days28)}회`, '유지만 할 땐 주 1–2회, 부위당 몇 세트라도 무게를 지키면 근육과 힘이 거의 그대로 유지돼요. 바쁜 주엔 횟수보다 무게를 지키세요.', 'Bickel 2011']);
    const p = progItem('유지 목표에선 무게가 떨어지지 않는 게 기준이에요.'); if (p) items.push(p);
  } else {
    const fast = key === 'bulk';
    if (lowRegs.length) items.push(['info', `더 키울 여지: ${regTxt(lowRegs)}`, `다른 운동에서 돕는 정도로만 쓰인 부위예요. 증량 중엔 늘린 칼로리를 근육으로 보내려면 볼륨이 받쳐줘야 해요. 키우고 싶은 부위부터 주 2–4세트씩 올려 범위(대략 주 10–20세트, 근육 단위)에 넣어보세요.`, 'Schoenfeld 2017 · Pelland 2024']);
    else if (wkSets) items.push(['good', `하던 부위 모두 범위 안 · 주 ${r1(wkSets)}세트`, '볼륨은 충분해요. 이제는 같은 세트에서 무게·횟수를 올리는 게 우선이에요.']);
    const flat = prog.filter(r => r.status === 'flat' || r.status === 'down');
    if (prog.length) items.push(flat.length > prog.length / 2 ? ['warn', `정체·하락 ${flat.length}/${prog.length}종목`, `${fast ? '빠르게' : '천천히'} 증량 중인데 기록이 안 오르면 칼로리가 부족하거나 회복이 안 되는 경우가 많아요. 체중 추세(몸 탭)를 같이 보세요.`] : ['good', `오른 종목 ${up.length}/${prog.length}`, '증량하면서 무게도 오르고 있어요. 늘린 체중이 근육으로 가고 있다는 신호예요.']);
  }
  if (!items.length) return '';
  return `<div class="sec-h"><h2>목표에 맞춘 운동</h2><span class="aside">목표: ${esc(G.l)} · 바디 → 체중·식단에서 변경</span></div><section class="card">
    ${items.map(([lv, t, d, src]) => `<div class="mixtip"><b><span class="status ${lv}">${ICON[lv]}</span> ${esc(t)}</b><div class="d">${esc(d)}</div>${src ? `<div class="src">근거: ${esc(src)}</div>` : ''}</div>`).join('')}
  </section>`;
}

/* ---------- training / rest cycle ----------
   Reads the last 6 weeks as runs of training days and rest days, finds the usual pattern (e.g. 4 on · 2 off),
   and checks whether one rest day fewer still leaves every body part 2+ days between sessions.
   One rest day fewer = the same routine more often, so weekly sets rise by cycle/(cycle−1). */
const CYCLE_MS = ['가슴', '등', '어깨', '다리', '팔'];
function restCycle(R, prog) {
  const t = today(), from = addDays(t, -41);
  const ss = setsBetween(from, t).filter(s => !isCardioSet(s));
  const dayN = {}; for (const s of ss) dayN[s.date] = (dayN[s.date] || 0) + 1;
  const days = Object.keys(dayN).filter(k => dayN[k] >= 3).sort();
  if (days.length < 3) return null;
  // runs from the first training day to today
  const runs = []; let k = days[0];
  while (k <= t) { const on = !!dayN[k] && dayN[k] >= 3, last = runs[runs.length - 1]; if (last && last.on === on) last.n++; else runs.push({ on, n: 1, start: k }); k = addDays(k, 1); }
  const onR = runs.filter(r => r.on), offR = runs.filter(r => !r.on);
  if (!onR.length || !offR.length) return null;
  const med = a => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor((b.length - 1) / 2)]; };
  // a rest run still going today counts only once it is as long as the usual one, or it's the only one
  const lastOpen = !runs[runs.length - 1].on;
  const closedOff = offR.slice(0, lastOpen ? -1 : undefined).map(r => r.n);
  // a training run still going (ends today or yesterday) isn't finished yet — leave it out of the usual length
  const lastRun = runs[runs.length - 1], openOn = lastRun.on && onR.length > 1;
  const on = med((openOn ? onR.slice(0, -1) : onR).map(r => r.n)), off = closedOff.length ? med(closedOff) : offR[offR.length - 1].n;
  if (on > 7 || off > 6) return { irregular: true, on, off };
  const cycle = on + off;
  // where each part sits inside the latest full training run
  const block = onR[onR.length - 1].n >= on ? onR[onR.length - 1] : onR.find(r => r.n >= on) || onR[onR.length - 1];
  const pos = {};
  for (let i = 0; i < block.n; i++) {
    const d = addDays(block.start, i), dd = ss.filter(s => s.date === d);
    // a part counts on a day only with real work (shrugs on a shoulder day aren't a back day)
    for (const m of CYCLE_MS) { const n = dd.filter(s => s.m === m && typeOfEq(eqOrRecord(s.eq) || { name: '' }) !== '슈러그').length; if (n >= 3 && (n >= 6 || n / dd.length >= 0.2)) (pos[m] = pos[m] || []).push(i); }
  }
  const gapOf = (m, offDays) => { const p = pos[m]; if (!p) return null; let g = (p[0] + block.n - p[p.length - 1]) + offDays; for (let i = 1; i < p.length; i++) g = Math.min(g, p[i] - p[i - 1]); return g; };
  const parts = CYCLE_MS.filter(m => pos[m]).map(m => ({ m, gap: gapOf(m, off), gapLess: off > 1 ? gapOf(m, off - 1) : null, perCycle: pos[m].length }));
  // shoulders split by head (front/side one day, rear the next) or biceps then triceps aren't the same muscle twice
  const heads = (d, m) => { const o = new Set(); for (const x of ss) if (x.date === d && x.m === m) for (const [r, v] of Object.entries(regionsOf(x.name, x.type || typeOfEq(eqOrRecord(x.eq) || {}), x.m))) if (v >= 1 && REG_GROUP[m === '다리' ? '다리' : m] && REG_GROUP[m === '다리' ? '다리' : m].includes(r)) o.add(r); return o; };
  const sameHeads = m => { const p = pos[m]; if (!p) return false; for (let i = 1; i < p.length; i++) if (p[i] - p[i - 1] < 2) { const a = heads(addDays(block.start, p[i - 1]), m), b = heads(addDays(block.start, p[i]), m); if (!a.size || !b.size || [...a].some(r => b.has(r))) return true; } return false; };
  // different heads on back-to-back days (front/side then rear, biceps then triceps): show it as one turn per cycle
  for (const p of parts) if (p.gap < 2 && (p.m === '어깨' || p.m === '팔') && !sameHeads(p.m)) { p.gap = cycle; p.gapLess = off > 1 ? cycle - 1 : null; p.split = true; }
  const tooClose = parts.filter(p => p.gap < 2 && p.m !== '팔'); // biceps one day, triceps the next is normal
  // weekly sets now and with one rest day fewer
  const scale = off > 1 ? cycle / (cycle - 1) : 1;
  const proj = STRENGTH_MUSCLES.filter(m => R.mv14.dW[m] >= 0.5).map(m => { const [lo, hi] = volRange(m); return { m, now: R.mv14.dW[m], next: R.mv14.dW[m] * scale, totNow: R.mv14.vol[m], hi }; });
  const c = st => prog.filter(p => p.status === st).length, dropping = c('down') > c('up'), slipping = dropping || R.dl.level === 'bad' || R.dl.level === 'warn';
  const offWhy = R.dl.reasons.some(r => r.startsWith('세트 사이')), tiredWhy = dropping ? '무게가 떨어지는 종목이 늘었어요' : offWhy ? '세트 사이 횟수가 평소보다 떨어져요' : '피로 신호가 있어요'; // say the real reason
  let verdict, lv;
  if (tooClose.length) { verdict = `${jo(tooClose.map(p => mName(p.m)).join('·'), '을', '를')} 하루 만에 다시 해요. 같은 부위는 이틀 이상 띄우세요`; lv = 'warn'; }
  else if (off >= 2 && slipping) { verdict = `${dropping ? '무게가 떨어지는 종목이 있어서' : offWhy ? '세트 사이 횟수가 평소보다 떨어져서' : '피로 신호가 있어서'} 지금처럼 ${off}일 쉬는 게 나아요`; lv = 'info'; }
  else if (off >= 2 && parts.every(p => p.gapLess == null || p.gapLess >= 2)) { verdict = `${off - 1 === 1 ? '하루' : off - 1 === 2 ? '이틀' : `${off - 1}일`}만 쉬어도 돼요 — 주간 세트 약 +${Math.round((scale - 1) * 100)}%`; lv = 'good'; }
  else if (off === 1 && slipping) { verdict = `${tiredWhy}. 피곤하면 하루 더 쉬어보세요`; lv = 'warn'; }
  else { verdict = '지금 주기가 적당해요'; lv = 'good'; }
  return { on, off, cycle, parts, proj, scale, verdict, lv, slipping, cycles: onR.length };
}
/* ---------- routine check: exercise order, load per session, and the split itself ---------- */
const COMPOUND = new Set(['벤치프레스', '인클라인 프레스', '디클라인 프레스', '체스트 프레스', '딥스', '숄더 프레스', '스쿼트', '레그 프레스', '데드리프트', '루마니안 데드리프트', '로우', '랫 풀다운', '풀업', '힙 쓰러스트', '런지']);
function routineCheck(R) {
  const t = today(), from = addDays(t, -13), out = { order: [], heavy: [], split: null, stall: null };
  // 1) an isolation move before a big move for the same part, on the same day
  const seen = new Set(), PG = progression(), pst = id => (PG.find(p => p.eq === id) || {}).status;
  const stallM = new Set(PG.filter(p => p.status === 'flat' || p.status === 'down').map(p => p.m)); out.stall = stallM;
  for (let k = from; k <= t; k = addDays(k, 1)) {
    const ss = (dayRO(k).sets || []).filter(s => !isCardioSet(s)); if (ss.length < 3) continue;
    const first = {}; ss.map((s, i) => [s, s.t || i]).sort((a, b) => a[1] - b[1]).forEach(([s], i) => { if (first[s.eq] == null) first[s.eq] = { i, s }; });
    const list = Object.values(first).sort((a, b) => a.i - b.i);
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const iso = list[a].s, big = list[b].s;
      const tg = x => (TYPE_INFO[x.type] || {}).tag;
      if (iso.m === big.m && (iso.m !== '다리' || tg(iso) === tg(big)) && !COMPOUND.has(iso.type) && COMPOUND.has(big.type) && (pst(big.eq) === 'flat' || pst(big.eq) === 'down')) { const key = iso.eq + big.eq; if (!seen.has(key)) { seen.add(key); out.order.push({ k, iso: iso.name, big: big.name, st: pst(big.eq) }); } }
    }
    // 2) lots of direct sets for one part in one go
    // per muscle group, helpers counted as half (Remmert 2026: hypertrophy per session levels off around ~11 such sets — a trend, not a cliff)
    const gs = {}; for (const s of workSets(ss)) { if (isCardioSet(s)) continue; gs[s.m] = (gs[s.m] || 0) + 1; for (const [g, w] of Object.entries((TYPE_INFO[s.type] || {}).sec || {})) if (g !== s.m && w >= 0.5) gs[g] = (gs[g] || 0) + 0.5; }
    for (const [m, c] of Object.entries(gs)) if (c > 11 && m !== '코어' && !MULTI_HEAD[m]) out.heavy.push({ k, m, c, stall: stallM.has(m) });
  }
  // 3) the split: same weekly sets spread over other splits, same training days
  const own = ownOrder(addDays(t, 1)), C = restCycle(R, progression());
  if (own && C && !C.irregular) {
    const perWeek = C.on * 7 / C.cycle, main = ['가슴', '등', '다리'];
    const freqNow = m => { const p = C.parts.find(x => x.m === m); return p ? p.perCycle * 7 / C.cycle : 0; };
    // now: what was actually done per session; the others: the same weekly sets spread over their frequency
    const ss14 = setsBetween(from, t).filter(x => !isCardioSet(x));
    const actual = m => { const per = {}; for (const x of ss14) if (x.m === m) per[x.date] = (per[x.date] || 0) + 1; const v = Object.values(per).filter(c => c >= 3); return v.length ? v.reduce((a, c) => a + c, 0) / v.length : null; };
    const weekly = m => { const a = actual(m), f = freqNow(m); return a != null && f ? a * f : R.mv14.dW[m]; };
    const opt = (l, f, now) => ({ l, f, per: main.map(m => ({ m, v: now ? actual(m) : f(m) ? weekly(m) / f(m) : null })) });
    out.split = { perWeek, own: own.order, rows: [opt(`지금 · ${own.order.length}분할`, freqNow, true), opt('3분할 (밀기·당기기·하체)', () => perWeek / 3), opt('상하체 2분할', () => perWeek / 2)] };
  }
  return out;
}
function routineCheckHtml(R) {
  const X = routineCheck(R), items = [];
  if (X.order.length) items.push(['info', '정체된 큰 종목 앞에 작은 종목을 했어요', `${X.order.slice(0, 3).map(o => `${shortDate(o.k)} ${o.iso} → ${o.big}`).join(' · ')}. ${X.order[0].big} 기록이 ${X.order[0].st === 'down' ? '내려가는' : '정체'} 중이에요. 선피로나 워밍업으로 일부러 한 거면 괜찮고, 그 종목 무게를 올리는 게 목표면 앞으로 옮겨보세요.`]);
  const hv = {}; for (const h of X.heavy) if (!hv[h.m] || hv[h.m].c < h.c) hv[h.m] = h;
  const hl = Object.values(hv).sort((a, b) => b.c - a.c).slice(0, 3);
  if (hl.length) { const st = hl.some(h => h.stall); items.push(['info', `한 번에 많이 한 부위: ${hl.map(h => `${mName(h.m)} ${r1(h.c)}세트`).join(' · ')}`, `돕는 운동은 0.5세트로 센 값이에요. 한 세션에 한 근육군 약 11세트부터는 더 해도 근비대 효과가 점점 덜 늘었어요(Remmert 2026 메타회귀 — 절벽이 아니라 완만한 경향이에요). ${st ? '이 부위 종목이 정체 중이라, 남는 세트를 다른 날로 나눠보세요.' : '기록이 오르고 있으면 그대로 가도 돼요.'}`]); }
  let tbl = '';
  if (X.split) {
    const S = X.split, cur = S.rows[0], over = cur.per.filter(p => p.v != null && p.v >= 13 && X.stall.has(p.m));
    tbl = `<div class="rp-k">분할 비교 · 주간 세트와 운동일(주 ${r1(S.perWeek)}일)은 그대로 둘 때</div>
      <div class="small muted" style="margin-bottom:4px">지금 순서: ${esc(S.own.join(' → '))}</div>
      <div class="split-t"><div class="sh"><span>분할</span>${cur.per.map(p => `<span>${esc(mName(p.m))}</span>`).join('')}</div>
      ${S.rows.map((r, i) => `<div class="${i ? '' : 'now'}"><span>${esc(r.l)}<em>부위당 주 ${r1(r.f(cur.per[0].m) || 0)}회</em></span>${r.per.map(p => `<b class="num">${p.v == null ? '–' : r1(p.v)}</b>`).join('')}</div>`).join('')}</div>
      <div class="small muted" style="margin-top:4px">숫자 = 한 번 운동할 때 그 부위 세트 수</div>
      <div class="verdict ${over.length ? 'info' : ''}" style="margin-top:8px"><div class="vt"><span class="status ${over.length ? 'info' : 'good'}">${ICON[over.length ? 'info' : 'good']} ${over.length ? `${esc(jo(over.map(p => mName(p.m)).join('·'), '을', '를'))} 한 번에 몰아서 해요` : '지금 분할 유지해도 돼요'}</span></div>
        <div class="small" style="margin-top:4px">${over.length ? '주간 세트가 같으면 분할 방식에 따른 근육 차이는 작아요. 이 부위는 한 번에 13세트 넘게 하면서 정체된 종목이 있어요. 뒤쪽 세트 무게·횟수가 많이 떨어진다면 3분할이나 상하체로 나눠 한 번 부담을 줄여보세요.' : '주간 세트가 같으면 분할 방식에 따른 근육 차이는 작아요. 일정과 운동 시간에 맞는 쪽을 고르면 돼요.'}</div>
        <div class="grid2" style="margin-top:8px"><button class="btn sm" data-act="prog-open" data-p="ul4">상하체 루틴 보기</button><button class="btn sm" data-act="prog-open" data-p="ppl">3분할(PPL) 보기</button></div></div>`;
  }
  if (!items.length && !tbl) return '';
  const body = `<section class="card">${items.map(([lv, t, d]) => `<div class="mixtip"><b><span class="status ${lv}">${ICON[lv]}</span> ${esc(t)}</b><div class="d">${esc(d)}</div></div>`).join('')}${tbl}</section>`;
  return fold('routine', '루틴 점검', items.length ? `짚을 곳 ${items.length}개` : '분할 비교', body, false);
}
function restCycleHtml(C) {
  if (!C) return '';
  if (C.irregular) return fold('cycle', '운동·휴식 주기', '불규칙', `<section class="card"><div class="small">운동한 날과 쉰 날이 일정하지 않아서 주기를 판단하기 어려워요.</div></section>`, false);
  const fewer = C.lv === 'good' && C.scale > 1;
  const high = C.proj.filter(p => p.totNow > p.hi); // already high-volume today
  const body = `<section class="card">
    <div class="cy-now"><b>${C.on}일 운동 · ${C.off}일 휴식</b><span class="small muted">${C.cycle}일 주기${C.cycles < 2 ? ' · 기록 한 바퀴' : ''}</span></div>
    <div class="cy-parts">${C.parts.map(p => `<span>${esc(mName(p.m))}${p.split ? ` <span class="muted">(${p.m === '어깨' ? '앞·옆 / 뒤' : '이두 / 삼두'} 나눠서)</span>` : ''} <b class="num">${p.gap}일</b>마다</span>`).join('')}</div>
    <div class="verdict ${C.lv === 'good' ? '' : C.lv}" style="margin-top:10px"><div class="vt"><span class="status ${C.lv}">${ICON[C.lv]} ${esc(C.verdict)}</span></div>
      ${fewer ? `<ul><li>같은 부위 사이가 지금 ${Math.min(...C.parts.map(p => p.gap))}일 이상이라, 하루 줄여도 모두 이틀 넘게 쉬어요.</li>
        <li>주간 세트(직접): ${C.proj.slice(0, 5).map(p => `${esc(mName(p.m))} ${Math.round(p.now)}→${Math.round(p.next)}`).join(' · ')}</li>
        ${high.length ? `<li>${esc(jo(high.map(p => mName(p.m)).join('·'), '은', '는'))} 이미 많은 편이라 그날 2–3세트 줄이세요.</li>` : ''}
        <li>2–3주 해보고 무게가 떨어지는 종목이 늘면 다시 ${C.off === 2 ? '이틀' : `${C.off}일`}로.</li></ul>` : ''}
    </div></section>`;
  return fold('cycle', '운동·휴식 주기', esc(C.verdict.split(' — ')[0]), body, C.lv !== 'good' || fewer);
}
/* ---------- period report (a month, or the last 4 weeks) ----------
   Puts body change (InBody, body weight) next to the training that produced it and says whether the
   two together point the way the chosen goal needs. Changes inside measurement noise are called that. */
function periodReport(a, b) {
  const t = today(); if (b > t) b = t;
  // weekly figures count from the first workout, not from an empty start of the window
  const first = (allSets().find(s => !isCardioSet(s)) || {}).date; if (first && first > a && first <= b) a = first;
  const days = Math.max(7, daysBetween(a, b) + 1), wk = days / 7;
  const all = setsBetween(a, b), str = all.filter(s => !isCardioSet(s));
  const perDay = {}; for (const s of str) perDay[s.date] = (perDay[s.date] || 0) + 1;
  const sess = Object.keys(perDay).filter(k => perDay[k] >= 3).sort();
  const perWeek = sess.length / wk;
  const carMin = all.filter(isCardioSet).reduce((x, s) => x + (+s.mins || 0), 0);
  const mv = muscleVolume(str);
  const parts = STRENGTH_MUSCLES.map(m => { const v = mv.direct[m] / wk, tot = mv.vol[m] / wk, [lo, hi] = volRange(m); return { m, v, tot, lo, hi, st: v < 0.5 ? 'none' : tot < lo ? 'low' : tot > hi ? 'high' : 'ok' }; });
  // strength: first vs last session of each exercise done 2+ times in the period
  // deload sessions and ones marked 가볍게 were light on purpose: comparing against them reads as a stall or a drop
  const byEq = {}; for (const s of str) { if (deloadOn(s.date) || (dayRO(s.date).effort || {})[s.eq] === 'light') continue; (byEq[s.eq] = byEq[s.eq] || []).push(s); }
  const lifts = Object.entries(byEq).map(([eq, list]) => {
    const ds = [...new Set(list.map(s => s.date))].sort(); if (ds.length < 2) return null;
    const bw = list.every(s => !(setKg(s) > 0)), score = s => bw ? +s.r || 0 : setE1(s);
    const f = Math.max(...list.filter(s => s.date === ds[0]).map(score)), l = Math.max(...list.filter(s => s.date === ds[ds.length - 1]).map(score));
    if (!f || !l) return null;
    const pct = (l - f) / f, e = eqById(eq) || list[0];
    const st = pct >= 0.02 ? 'up' : pct <= -0.03 ? 'down' : 'flat', order = st === 'down' ? orderShift(eq, ds[ds.length - 1], ds[0]) : null;
    return { name: e.name, m: list[0].m, n: list.length, bw, f, l, pct, st: order ? 'flat' : st, order };
  }).filter(Boolean).sort((x, y) => y.n - x.n).slice(0, 6);
  const up = lifts.filter(x => x.st === 'up').length, down = lifts.filter(x => x.st === 'down').length;
  // "a lot" only matters next to a stalling lift; shoulders and arms add up several muscles, so their sum isn't "a lot"
  for (const p of parts) if (p.st === 'high' && (MULTI_HEAD[p.m] || !lifts.some(l => l.m === p.m && l.st !== 'up'))) p.st = 'ok';
  // body: InBody pair inside (or just around) the period, and the body-weight slope
  const ibl = DB.inbody.slice().filter(e => e.date >= addDays(a, -14) && e.date <= b && e.muscle != null && e.fatKg != null).sort((x, y) => (x.date < y.date ? -1 : 1));
  const ibPair = ibl.length >= 2 && daysBetween(ibl[0].date, ibl[ibl.length - 1].date) >= 14 ? [ibl[0], ibl[ibl.length - 1]] : null;
  const ibv = ibPair ? inbodyGoalFeedback(ibPair) : null;
  const pts = weightSeries().filter(x => x.date >= a && x.date <= b);
  let wpct = null, wd = null;
  if (pts.length >= 4 && daysBetween(pts[0].date, pts[pts.length - 1].date) >= 10) {
    const xs = pts.map(x => daysBetween(pts[0].date, x.date)), ys = pts.map(x => x.w), n = pts.length;
    const mx = xs.reduce((p, q) => p + q, 0) / n, my = ys.reduce((p, q) => p + q, 0) / n;
    let num = 0, den = 0; for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
    wd = den ? num / den * 7 : 0; wpct = wd / my * 100;
  }
  const wv = wpct != null ? weightVerdict(wpct) : null;
  const RW = regionTotals(a, b); for (const k in RW) RW[k] /= wk;
  return { a, b, days, span: daysBetween(a, b) + 1, wk, sess, perWeek, carMin, parts, lifts, up, down, ibPair, ibv, wpct, wd, wv, nSets: str.length, RW, split: regionSplit(a, b) };
}
/* the exercise they already do that works a region hardest (most-used first), else a common one */
const REG_EX = { lowback: '백 익스텐션', hams: '레그 컬이나 루마니안 데드리프트', chestU: '인클라인 프레스', deltR: '리어 델트 플라이', deltS: '레터럴 레이즈',
  latsL: '언더그립 풀다운이나 원암 로우', midback: '시티드 로우', calves: '카프 레이즈', glutes: '힙 쓰러스트', biceps: '바이셉 컬', triceps: '트라이셉 익스텐션',
  abs: '크런치나 레그 레이즈', quads: '레그 익스텐션', lats: '랫 풀다운', chestL: '체스트 프레스', traps: '슈러그', oblique: '우드찹', adduct: '힙 어덕션' };
/* per region: sets where it's the main mover vs only helping (a press only helps the side delt: high EMG isn't proof of growth) */
function regionSplit(a, b) {
  const o = {};
  for (const s of workSets(setsBetween(a, b))) {
    if (isCardioSet(s)) continue; const e = eqById(s.eq) || s;
    if ((s.type || e.type) === '트라이셉 익스텐션' && OH_TRI.test(s.name || e.name)) o.ohTri = (o.ohTri || 0) + 1;
    for (const [k, w] of Object.entries(regionsOf(e.name || s.name, s.type || e.type, s.m || e.m, s.grip))) { const c = countW(w); if (!c) continue; const x = o[k] = o[k] || { d: 0, i: 0 }; if (c >= 1) x.d += 1; else x.i += 0.5; }
  }
  return o;
}
/* regions that grow mainly from their own exercise, not as a helper — why, and the study behind it */
const REG_DIRECT = {
  chestU: ['평평한 프레스는 가슴 중·하부를, 인클라인은 윗가슴을 더 써요. 인클라인을 한 그룹만 윗가슴 두께가 더 늘었어요.', 'Chaves 2020'],
  deltS: ['옆어깨는 벤치프레스에선 거의 안 쓰여요(근전도 5%). 숄더 프레스도 쓰이지만 실제로 키우는지는 근거가 약해서, 레터럴 레이즈를 직접 하는 게 확실해요.', 'Campos 2020 (근전도)'],
  deltR: ['뒤어깨는 프레스에선 거의 안 쓰이고, 로우는 돕는 정도예요. 리어 델트 플라이처럼 직접 하는 운동이 필요해요.', 'Campos 2020'],
  triceps: ['삼두 장두는 팔을 머리 위로 든 자세에서 늘어나요. 오버헤드 익스텐션이 푸시다운보다 장두가 1.5배 더 컸어요(+28.5% vs +19.6%).', 'Maeo 2023'],
  hams: ['스쿼트·레그 프레스로는 허벅지 뒤가 거의 자라지 않아요. 레그 컬(특히 앉아서 하는 것)이나 루마니안 데드리프트가 필요해요.', 'Maeo 2021'],
};
const OH_TRI = /오버헤드|overhead|프렌치|french/i;
function exForOverhead() { const n = {}; for (const s of allSets()) if (s.type === '트라이셉 익스텐션' && OH_TRI.test(s.name)) n[s.name] = (n[s.name] || 0) + 1; const b = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return b ? b[0] : ''; }
function exForRegion(k) {
  const n = {};
  for (const s of allSets()) { if (isCardioSet(s)) continue; const e = eqById(s.eq) || s; if ((regionsOf(e.name || s.name, s.type || e.type, s.m || e.m, s.grip)[k] || 0) >= 1) n[s.name] = (n[s.name] || 0) + 1; }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : REG_EX[k] || '';
}
/* what the detailed muscle map says about the period: regions under their range, lopsided pairs, and regions done a lot
   *while* their lifts stall — at most three, each a different kind, each with the exercise to fix it */
function regionFindings(P) {
  const RW = P.RW || {}, trained = m => (P.parts.find(p => p.m === m) || {}).v >= 0.5, out = [];
  const pool = MAIN_REG.concat(['lowback']).filter(k => trained(Object.keys(REG_GROUP).find(m => REG_GROUP[m].includes(k))));
  // sub-region set counts are app estimates (a muscle's 10–20 sets split up): they only show where the work went, never a quota
  const lows = [];
  const v = k => RW[k] || 0, SP = P.split || {};
  // a region that only ever gets helper work: these grow mainly from their own exercise
  // a region that grows mainly from its own exercise: none of it (or only helper work), or direct work but under the
  // range the 부위 tab uses — all of them are collected and the biggest gaps shown, not just the first one found
  const cand = [];
  for (const k of Object.keys(REG_DIRECT)) {
    if (lows.some(x => x.k === k) || !pool.includes(k)) continue;
    const x = SP[k] || { d: 0, i: 0 }, d = (k === 'triceps' ? (SP.ohTri || 0) : x.d) / P.wk, i = (k === 'triceps' ? x.d + x.i : x.i) / P.wk, lo = (REG_RANGE[k] || [0])[0];
    const ex = k === 'triceps' ? (exForOverhead() || '케이블 오버헤드 익스텐션') : (exForRegion(k) || REG_EX[k]), base = { k, d: REG_DIRECT[k][0], src: REG_DIRECT[k][1] };
    if (d < 1) cand.push(Object.assign(base, { kind: i >= 2 ? 'indirect' : 'none', gap: 100 + lo,
      t: k === 'triceps' ? (i >= 2 ? `삼두 주 ${r1(v(k))}세트 중 오버헤드 익스텐션이 거의 없어요` : '삼두 장두를 늘리는 오버헤드 익스텐션이 없어요') : i >= 2 ? `${REGIONS[k]} 주 ${r1(v(k))}세트가 거의 다 다른 운동에서 간접으로 나와요` : `${jo(REGIONS[k], '을', '를')} 직접 하는 운동이 없어요`,
      a: `${k === 'triceps' ? '삼두' : REGIONS[k]}: ${ex} 주 3세트 ${k === 'triceps' ? '넣기' : '직접 넣기'}` }));
    else if (k !== 'triceps' && v(k) < lo) cand.push(Object.assign(base, { kind: 'thin', gap: lo - v(k),
      t: `${REGIONS[k]} 주 ${r1(v(k))}세트로 적어요 (직접 ${r1(d)}세트)`, a: `${REGIONS[k]}: ${ex} 주 ${Math.ceil(lo - v(k))}세트 더 — 효과 범위는 주 ${lo}세트부터` }));
  }
  cand.sort((a, b) => b.gap - a.gap);
  for (const c of cand.slice(0, 2)) { delete c.gap; out.push(c); }
  // a lot of work on a muscle group (research range, Pelland-style counting) while its lifts stall — groups, not sub-regions
  // stalling = at least half of that group's tracked lifts flat or down (one stuck lift while another climbs isn't too much volume)
  const stallM = new Set(STRENGTH_MUSCLES.filter(m => { const L = P.lifts.filter(l => l.m === m); return L.length && L.filter(l => l.st === 'flat' || l.st === 'down').length * 2 >= L.length; }));
  const hiG = (P.parts || []).filter(p => !MULTI_HEAD[p.m] && p.tot != null && p.tot > p.hi && stallM.has(p.m)).sort((a, b) => b.tot / b.hi - a.tot / a.hi)[0];
  if (hiG && out.length < 3) { const l = P.lifts.find(x => x.m === hiG.m && x.st !== 'up');
    out.push({ kind: 'high', m: hiG.m, t: `${mName(hiG.m)} 주 ${r1(hiG.tot)}세트로 많은데 ${l ? l.name : ''} 기록은 ${l && l.st === 'down' ? '내려갔어요' : '그대로예요'}`, a: `${mName(hiG.m)}: 세트를 ${Math.ceil(hiG.tot - hiG.hi)}개 줄이고 무게를 지키기` }); }
  const balanced = !cand.length && pool.length >= 6;
  return { out, lows, balanced, sorted: pool.map(k => ({ k, v: v(k) })).sort((a, b) => a.v - b.v) };
}
function reportHtml(P) {
  const gk = goalKey(), key = goalBase(gk), G = GOALS[gk];
  const low = P.parts.filter(p => (p.st === 'low' || p.st === 'none') && ['가슴', '등', '어깨', '다리'].includes(p.m));
  const high = P.parts.filter(p => p.st === 'high');
  const minFreq = gk === 'health' ? 2 : 2.5;
  const trainOk = P.perWeek >= minFreq && low.length <= 1 && P.down <= P.up;
  const body = P.ibv ? P.ibv.lv : P.wv ? P.wv.lv : null; // good / warn / info / null
  // the verdict: body change and training read together
  let lv, head, why;
  if (P.sess.length < 4 || P.days < 14) { lv = 'info'; head = '아직 판단하기엔 기록이 적어요'; why = `기록 ${P.span}일치 · 운동한 날 ${P.sess.length}일. 아래 숫자는 참고로 보고, 2주 이상 쌓이면 방향을 판단해요.`; }
  else if (body === 'good' && trainOk) { lv = 'good'; head = `${G.l} 목표대로 가고 있어요`; why = '몸 변화와 운동량이 둘 다 목표 방향이에요.'; }
  else if (body === 'good') { lv = 'info'; head = '몸은 목표대로, 운동은 더 채울 곳이 있어요'; why = '지금 변화를 이어가려면 아래 "고칠 점"의 운동 쪽을 채우세요.'; }
  else if (body === 'warn' && trainOk) { lv = 'warn'; head = '운동은 충분한데 몸 변화가 목표와 달라요'; why = `운동량과 무게는 괜찮아서 원인은 식사(칼로리·단백질) 쪽일 가능성이 커요.`; }
  else if (body === 'warn') { lv = 'warn'; head = '몸 변화도 운동량도 목표와 어긋나요'; why = '운동 빈도와 세트부터 채우고, 그다음 식사를 조정하세요.'; }
  else if (trainOk) { lv = 'good'; head = '운동은 목표에 맞게 하고 있어요'; why = '몸 변화는 인바디를 4주 간격으로 재거나 아침 체중을 주 3회 이상 적으면 같이 판단해요.'; }
  else { lv = 'info'; head = '운동량을 조금 더 채우면 좋아요'; why = '몸 변화는 인바디나 아침 체중을 기록하면 같이 판단해요.'; }

  const good = [], fix = [], todo = [];
  if (P.perWeek >= minFreq) good.push(`주 ${r1(P.perWeek)}회 꾸준히 운동했어요`); else fix.push(`운동 빈도가 주 ${r1(P.perWeek)}회예요 — 주 ${Math.ceil(minFreq)}회 이상이 목표예요`);
  if (P.up) good.push(`${P.up}개 종목에서 힘이 늘었어요${key === 'cut' ? ' — 감량 중 근육이 유지되고 있다는 신호예요' : ''}`);
  if (P.down > P.up) fix.push(`힘이 떨어진 종목이 ${P.down}개예요 — ${key === 'cut' ? '감량 속도가 빠르거나 단백질이 부족할 수 있어요' : '잠·회복과 세트 수를 점검하세요'}`);
  for (const p of low) fix.push(p.st === 'none' ? `${jo(mName(p.m), '을', '를')} 직접 한 세트가 없어요` : `${mName(p.m)} 주 ${r1(p.tot)}세트 — 주 ${p.lo}세트 이상이 효과 범위예요`);
  const RF = regionFindings(P);
  for (const f of RF.out) fix.push(f.d ? `${f.t} — ${f.d} (${f.src})` : f.t);
  if (RF.balanced && P.sess.length >= 4) good.push('윗가슴·옆어깨·뒤어깨·허벅지 뒤·삼두 장두 모두 직접 하는 운동이 있어요');
  if ((gk === 'health' || key === 'cut') && P.carMin / P.wk < 150) fix.push(`유산소 주 ${Math.round(P.carMin / P.wk)}분 — 주 150분 이상 권장`);
  if (P.ibv) (P.ibv.lv === 'good' ? good : fix).push(`인바디: ${P.ibv.t}`);
  else if (P.wv) (P.wv.lv === 'good' ? good : fix).push(`체중: ${P.wv.t}`);
  // next month: at most three concrete things
  if (low.length) todo.push(`${low.slice(0, 2).map(p => mName(p.m)).join('·')} 주 ${Math.max(...low.slice(0, 2).map(p => Math.ceil(p.lo - p.tot)))}세트씩 더하기`);
  for (const f of RF.out.slice(0, 2)) todo.push(f.a);
  if (P.perWeek < minFreq) todo.push(`주 ${Math.ceil(minFreq)}회 운동 맞추기`);
  // InBody outranks the scale: weight can drop while muscle goes up
  if (P.ibv) { if (P.ibv.lv !== 'good') todo.push(P.ibv.a); }
  else if (P.wv && P.wv.lv !== 'good') todo.push(P.wv.a);
  if (!P.ibPair) todo.push('4주 뒤 같은 조건(아침 공복)으로 인바디 재기');
  if (P.down > P.up) todo.push('무게가 떨어진 종목은 세트를 1개 줄이고 무게를 지키기');
  if (!todo.length) todo.push('지금 루틴 그대로, 종목마다 범위 위쪽 횟수를 채우면 무게 올리기');

  const d = (x, u, inv) => { const v = r1(x); const c = Math.abs(x) < (u === 'kg' ? 0.5 : 0.5) ? 'muted' : (x > 0) !== !!inv ? 'up' : 'dn'; return `<b class="num ${c}">${v > 0 ? '+' : ''}${v}${u}</b>`; };
  let bodyH = '';
  if (P.ibPair) {
    const [x, y] = P.ibPair;
    bodyH = `<div class="rp-k">몸 변화 · 인바디 ${shortDate(x.date)} → ${shortDate(y.date)}</div><div class="rp-grid">
      ${x.weight && y.weight ? `<div><span>체중</span>${d(y.weight - x.weight, 'kg')}</div>` : ''}
      <div><span>골격근</span>${d(y.muscle - x.muscle, 'kg')}</div><div><span>체지방</span>${d(y.fatKg - x.fatKg, 'kg', true)}</div>
      ${x.fatPct && y.fatPct ? `<div><span>체지방률</span>${d(y.fatPct - x.fatPct, '%p', true)}</div>` : ''}</div>
      <div class="note">±0.5kg 안의 변화는 측정 오차일 수 있어요.</div>`;
  } else if (P.wd != null) bodyH = `<div class="rp-k">몸 변화 · 아침 체중</div><div class="rp-grid"><div><span>주당 변화</span>${d(P.wd, 'kg')}</div><div><span>목표 속도</span><b class="num">${pctTxt(G.rate[0])} ~ ${pctTxt(G.rate[1])}</b></div></div>`;
  else bodyH = `<div class="rp-k">몸 변화</div><div class="small muted">이 기간엔 인바디 2회(2주 이상 간격)나 아침 체중 기록이 없어서 몸 쪽은 판단하지 못했어요.</div>`;

  const liftH = P.lifts.length ? `<div class="rp-k">힘 변화 · 처음 → 마지막</div>${P.lifts.map(x => `<div class="rp-lift"><span>${esc(x.name)}${x.order ? ` <em class="was">순서 ${x.order.from}→${x.order.to}번째</em>` : ''}</span><span class="num">${x.bw ? `${x.f}회 → ${x.l}회` : `${r1(x.f)} → ${r1(x.l)}kg`}</span><b class="num ${x.st === 'up' ? 'up' : x.st === 'down' ? 'dn' : 'muted'}">${x.pct > 0 ? '+' : ''}${Math.round(x.pct * 100)}%</b></div>`).join('')}<div class="note">무게는 추정 최대 무게(무게·횟수로 계산한 최대 무게)이에요.</div>` : '';
  const regH = RF.sorted.length >= 6 ? `<div class="rp-k" style="margin-top:10px">세부 부위 · 적은 순</div><div class="rp-parts">${RF.sorted.slice(0, 4).map(x => `<span class="${x.v < REG_RANGE[x.k][0] ? 'low' : ''}">${esc(REGIONS[x.k])} <b class="num">${r1(x.v)}</b></span>`).join('')}</div><div class="rp-k" style="margin-top:6px">세부 부위 · 많은 순</div><div class="rp-parts">${RF.sorted.slice(-4).reverse().map(x => `<span class="${x.v > REG_RANGE[x.k][1] ? 'high' : ''}">${esc(REGIONS[x.k])} <b class="num">${r1(x.v)}</b></span>`).join('')}</div>` : '';
  const partH = `<div class="rp-k">부위별 세트 · 주 평균 <span class="small muted" style="font-weight:500">${VOL_NOTE}</span></div><div class="rp-parts">${P.parts.filter(p => p.st !== 'none' || ['가슴', '등', '어깨', '다리'].includes(p.m)).map(p => `<span class="${p.st}">${esc(mName(p.m))} <b class="num">${r1(p.tot)}</b></span>`).join('')}</div>`;
  const list = (k, arr, cls) => arr.length ? `<div class="rp-k">${k}</div><ul class="rp-list ${cls}">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  return `<div class="verdict ${lv === 'good' ? '' : lv}"><div class="vt"><span class="status ${lv}">${ICON[lv]} ${esc(head)}</span></div><div class="small" style="margin-top:4px">${esc(why)}</div></div>
    <div class="tiles fin-tiles" style="margin-top:10px">${[[`${P.sess.length}일`, '운동한 날'], [`${r1(P.perWeek)}회`, '주 평균'], [fmtInt(P.nSets), '근력 세트'], [`${fmtInt(P.carMin)}분`, '유산소']].map(([v, l]) => `<div class="tile"><div class="k">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
    ${bodyH}${partH}${regH}${liftH}
    ${list('잘한 점', good, 'good')}${list('고칠 점', fix, 'fix')}${list('다음 달 할 일', todo.slice(0, 3), 'todo')}`;
}
function openReport(a, b, title) {
  openSheet(title, `${shortDate(a)}–${shortDate(b > today() ? today() : b)} 리포트`, reportHtml(periodReport(a, b)), { kind: 'report' });
}
/* a section that folds: the title row shows the conclusion, the body opens on tap. Open state is kept per section. */
function fold(key, title, aside, body, defOpen) {
  const open = state.fold && key in state.fold ? state.fold[key] : !!defOpen;
  return `<details class="fold" data-fold="${key}" ${open ? 'open' : ''}><summary class="sec-h"><h2>${title}</h2><span class="aside">${aside}</span></summary>${body}</details>`;
}
/* the analysis tab's top: three answers before any chart */
function glanceHtml(R, prog) {
  const rows = [];
  if (allSets().filter(s => !isCardioSet(s)).length < 5) return '';
  // 1) muscles short of the effective range (last 2 weeks, weekly)
  if (R.dl.inDeload) rows.push(['부위', '디로딩 주간이라 볼륨은 낮은 게 정상', 'good']);
  else {
    const short = STRENGTH_MUSCLES.filter(m => m !== '코어' && m !== '팔').map(m => { const v = R.mv14.vol[m], [lo] = volRange(m); return { m, v, lo, gap: lo - v, none: R.mv14.dW[m] < 0.5 }; }).filter(x => x.gap >= 2).sort((a, b) => b.gap - a.gap);
    rows.push(['부위', short.length ? short.slice(0, 3).map(x => `${mName(x.m)} ${x.none ? '안 함' : `${Math.ceil(x.gap)}세트 부족`}`).join(' · ') : '부위별 세트 충분', short.length ? 'warn' : 'good']);
  }
  // 2) fatigue
  rows.push(['피로', R.dl.level === 'bad' ? '디로딩 필요' : R.dl.level === 'warn' ? '피로 신호 조금' : R.dl.level === 'info' ? '판단까지 기록이 더 필요' : '계속 가도 돼요', R.dl.level === 'bad' ? 'bad' : R.dl.level === 'warn' ? 'warn' : R.dl.level === 'info' ? 'info' : 'good']);
  // 3) weights
  const c = st => prog.filter(p => p.status === st).length, up = c('up'), flat = c('flat'), dn = c('down');
  if (up + flat + dn) rows.push(['무게', [up ? `상승 ${up}` : '', flat ? `정체 ${flat}` : '', dn ? `하락 ${dn}` : ''].filter(Boolean).join(' · ') + '종목', dn > up || flat > up ? 'warn' : 'good']);
  // 4) rest pattern
  const C = restCycle(R, prog);
  if (C && !C.irregular) rows.push(['휴식', C.verdict.split(' — ')[0], C.lv]);
  // 5) next session
  const N = recommendNext(liftedDay(today()) ? addDays(today(), 1) : today()); // trained today → it's about tomorrow, like the card
  if (N && !N.first) rows.push(['다음', N.own ? `${N.rest ? '쉬거나 ' : ''}${N.own.l} (내 순서)` : N.best ? `${N.rest ? '쉬거나 ' : ''}${N.best.l}${N.addSh ? ' + 옆·뒤 어깨' : ''}` : '쉬는 날', 'info']);
  return `<section class="card glance">${rows.map(([k, v, lv]) => `<div class="gl"><span class="k">${k}</span><span class="status ${lv}">${ICON[lv]}</span><b class="${lv}">${esc(v)}</b></div>`).join('')}</section>`;
}
/* strength balance: the big free-weight lifts against each other and against bodyweight. Machines differ by brand,
   so only barbell lifts are compared. Levels are rough bodyweight multiples for a 1-rep max (common strength standards). */
const BAL_LIFTS = [
  { id: 'fw-bench', l: '벤치프레스', m: [0.5, 0.75, 1.0, 1.5, 2.0], f: [0.25, 0.5, 0.75, 1.0, 1.5], fix: '덤벨 벤치프레스, 딥스' },
  { id: 'fw-squat', l: '스쿼트', m: [0.75, 1.25, 1.5, 2.25, 2.75], f: [0.5, 0.75, 1.25, 1.5, 2.0], fix: '레그 프레스, 불가리안 스플릿 스쿼트' },
  { id: 'fw-deadlift', l: '데드리프트', m: [1.0, 1.5, 2.0, 2.5, 3.0], f: [0.5, 1.0, 1.25, 1.75, 2.5], fix: '루마니안 데드리프트, 힙 쓰러스트' },
  { id: 'fw-ohp', l: '오버헤드 프레스', m: [0.35, 0.55, 0.75, 1.0, 1.4], f: [0.2, 0.35, 0.5, 0.75, 1.0], fix: '덤벨 숄더 프레스, 레터럴 레이즈' },
  { id: 'fw-bbrow', l: '바벨 로우', m: [0.5, 0.75, 1.0, 1.5, 1.75], f: [0.25, 0.4, 0.65, 0.9, 1.2], fix: '원암 덤벨 로우, 시티드 로우' },
];
const BAL_LV = ['입문', '초급', '중급', '상급', '엘리트'];
// usual ratios between lifts (low / high): below low → the second lift is the weak one, above high → the first is
const BAL_PAIRS = [
  ['fw-squat', 'fw-bench', 1.0, 1.8, '스쿼트는 보통 벤치의 1.2–1.4배'],
  ['fw-deadlift', 'fw-squat', 1.0, 1.6, '데드리프트는 보통 스쿼트의 1.1–1.3배'],
  ['fw-ohp', 'fw-bench', 0.55, 0.85, '오버헤드 프레스는 보통 벤치의 0.6–0.7배'],
  ['fw-bbrow', 'fw-bench', 0.65, 1.3, '바벨 로우는 보통 벤치의 0.7–1배'],
];
/* close cousins of the barbell lifts, converted roughly (rules of thumb, not studies):
   smith ≈ 10% more than free barbell; two dumbbells ≈ 80% of a barbell; RDL ≈ 75% of a deadlift; rack pull ≈ 115% */
const BAL_EQUIV = {
  'fw-squat': [[/스미스|smith/i, ['스쿼트'], 0.9, '스미스 스쿼트']],
  'fw-bench': [[/스미스|smith/i, ['벤치프레스', '인클라인 프레스'], 0.9, '스미스 벤치'], [/덤벨|dumbbell|db/i, ['벤치프레스'], 1.6, '덤벨 벤치']],
  'fw-ohp': [[/스미스|smith/i, ['숄더 프레스'], 0.9, '스미스 숄더 프레스'], [/덤벨|dumbbell|db|아놀드/i, ['숄더 프레스'], 1.6, '덤벨 숄더 프레스']],
  'fw-bbrow': [[/펜들레이|pendlay/i, ['로우'], 1, '펜들레이 로우'], [/덤벨|원암|dumbbell|one.?arm/i, ['로우'], 1.5, '덤벨 로우']],
  'fw-deadlift': [[/랙\s*풀|rack\s*pull/i, ['데드리프트'], 0.87, '랙 풀'], [/^(?!.*덤벨).*(루마니안|rdl|romanian)/i, ['루마니안 데드리프트'], 1.3, 'RDL'], [/덤벨.*(루마니안|rdl)/i, ['루마니안 데드리프트'], 2.1, '덤벨 RDL']],
};
function strengthBalance() {
  const from = addDays(today(), -84), bw = latestBodyweight(), sex = (DB.settings.profile || {}).sex === 'f' ? 'f' : 'm';
  const best = {}, sets4 = {};
  for (const s of allSets()) {
    if (s.date < from || isCardioSet(s) || !(s.r > 0) || s.r > 12) continue; // 12+ rep sets give a poor max estimate
    const e = setE1(s); if (e > (best[s.eq] || 0)) best[s.eq] = e;
    if (s.date >= addDays(today(), -28)) sets4[s.eq] = (sets4[s.eq] || 0) + 1;
  }
  // where in the session each lift usually comes: a lift always done after the others reads weaker than it is
  const LIFTS = backSafe() ? BAL_LIFTS.filter(L => !BACK_LIFT.has(L.id)) : BAL_LIFTS;
  const pos = {}; for (const L of LIFTS) { const ds = [...new Set(allSets().filter(s => s.eq === L.id && s.date >= from).map(s => s.date))]; const ps = ds.map(k => eqPos(k, L.id)).filter(Boolean); if (ps.length) pos[L.id] = { avg: ps.reduce((a, b) => a + b, 0) / ps.length, first: ps.some(p => p === 1) }; }
  // no barbell record → the best close cousin, converted (marked as an estimate)
  const conv = {};
  for (const L of LIFTS) if (!best[L.id]) for (const s of allSets()) {
    if (s.date < from || isCardioSet(s) || !(s.r > 0) || s.r > 12 || s.eq === L.id) continue;
    const t = s.type || typeOfEq(eqOrRecord(s.eq) || {}), nm = s.name || (eqOrRecord(s.eq) || {}).name || '';
    for (const [re, types, f, l] of BAL_EQUIV[L.id] || []) if (types.includes(t) && re.test(nm)) { const v = setE1(s) * f; if (v > ((conv[L.id] || {}).v || 0)) conv[L.id] = { v, from: l, name: nm, eq: s.eq }; break; }
  }
  const lifts = LIFTS.map(L => {
    const cv = !best[L.id] && conv[L.id], e1 = best[L.id] ? r1(best[L.id]) : cv ? r1(cv.v) : null, th = L[sex];
    let lv = null;
    if (e1 && bw) { const x = e1 / bw; if (x < th[0]) lv = x / th[0] - 1; else { let k = 0; while (k < 4 && x >= th[k + 1]) k++; lv = k + (k < 4 ? (x - th[k]) / (th[k + 1] - th[k]) : 0); } }
    return { ...L, e1, lv, x: e1 && bw ? e1 / bw : null, sets4: sets4[cv ? cv.eq : L.id] || 0, pos: pos[L.id], conv: cv || null };
  });
  const has = lifts.filter(x => x.e1), byId = Object.fromEntries(lifts.map(x => [x.id, x]));
  const weak = {};
  for (const [a, b, lo, hi, why] of BAL_PAIRS) {
    const A = byId[a], B = byId[b]; if (!A || !B || !A.e1 || !B.e1) continue;
    const r = A.e1 / B.e1;
    if (r < lo) (weak[a] = weak[a] || []).push(`${B.l}의 ${r.toFixed(2)}배 — ${why}`);
    else if (r > hi) (weak[b] = weak[b] || []).push(`${A.l}에 비해 낮아요 (${A.l}의 ${(1 / r).toFixed(2)}배) — ${why}`);
  }
  // against bodyweight: a lift a full level under the others
  const lvs = has.filter(x => x.lv != null);
  if (lvs.length >= 3) { const med = lvs.map(x => x.lv).sort((p, q) => p - q)[lvs.length >> 1]; for (const x of lvs) if (x.lv <= med - 1) (weak[x.id] = weak[x.id] || []).push(`체중 대비 다른 운동보다 한 단계 낮아요`); }
  // lower-back mode: the left-out lifts are replaced by the machine they actually use for that job, judged by its own trend
  // (machine weights have no bodyweight standard and can't be compared with a barbell)
  const subs = !backSafe() ? [] : BAL_LIFTS.filter(L => BACK_LIFT.has(L.id)).map(L => {
    const types = (BACK_TO[L.id] || [[]])[0], ses = {};
    for (const s of allSets()) {
      if (s.date < from || isCardioSet(s) || !(s.r > 0) || s.r > 15 || BACK_LIFT.has(s.eq)) continue;
      const t = s.type || typeOfEq(eqOrRecord(s.eq) || {}); if (!types.includes(t)) continue;
      const m = (ses[s.eq] = ses[s.eq] || {}); m[s.date] = Math.max(m[s.date] || 0, setE1(s));
    }
    const lastOf = m => Object.keys(m).sort().pop();
    const top = Object.entries(ses).sort((p, q) => (Object.keys(q[1]).length - Object.keys(p[1]).length) || (lastOf(q[1]) > lastOf(p[1]) ? 1 : -1))[0];
    if (!top) return { L, e: null };
    const e = eqOrRecord(top[0]) || {}, v = Object.keys(top[1]).sort().map(k => top[1][k]), best = Math.max(...v);
    const ch = v.length >= 3 ? (Math.max(...v.slice(-2)) / v[0] - 1) : null;
    return { L, e, n: v.length, e1: r1(best), x: bw ? best / bw : null, ch };
  });
  return { bw, sex, lifts, has, weak, subs, sexSet: !!(DB.settings.profile || {}).sex };
}
/* machine-friendly balance: how fast each movement group is growing (each machine against itself),
   and how the weekly sets split between pushing, pulling and legs */
const PAT = s => { const t = s.type || typeOfEq(eqOrRecord(s.eq) || {}); return s.m === '등' || t === '리어 델트' ? '당기기' : s.m === '가슴' || s.m === '어깨' ? '밀기' : s.m === '다리' ? '하체' : s.m === '팔' ? '팔' : null; };
function growthBalance() {
  const t = today(), A0 = addDays(t, -27), B0 = addDays(t, -55), a = {}, b = {}, grp = {};
  for (const s of allSets()) {
    if (s.date < B0 || isCardioSet(s) || !(s.r > 0) || s.r > 15) continue;
    const g = PAT(s); if (!g) continue; grp[s.eq] = g;
    const e = setE1(s), w = s.date >= A0 ? a : b; if (e > (w[s.eq] || 0)) w[s.eq] = e;
  }
  const by = {};
  for (const id of Object.keys(a)) if (b[id]) (by[grp[id]] = by[grp[id]] || []).push(a[id] / b[id] - 1);
  const med = L => { const x = L.slice().sort((p, q) => p - q); return x[(x.length - 1) >> 1]; };
  const rows = ['밀기', '당기기', '하체', '팔'].filter(g => by[g]).map(g => ({ g, pct: med(by[g]), n: by[g].length }));
  const top = Math.max(...rows.map(r => r.pct), 0);
  for (const r of rows) { r.few = r.n < 3; r.lag = !r.few && rows.filter(x => !x.few).length >= 2 && r.pct < 0.03 && top - r.pct >= 0.08; }
  // weekly sets, last 4 weeks
  const n = { 밀기: 0, 당기기: 0, 하체: 0, 팔: 0 };
  for (const s of setsBetween(addDays(t, -27), t)) { if (isCardioSet(s)) continue; const g = PAT(s); if (g) n[g] += 1; }
  for (const k in n) n[k] = r1(n[k] / 4);
  const vol = [];
  if (n.밀기 >= 6 && n.당기기 < n.밀기 * 0.75) vol.push(`당기는 운동이 주 ${n.당기기}세트로 미는 운동(${n.밀기}세트)의 ${Math.round(n.당기기 / n.밀기 * 100)}% — 비슷하게 맞추는 게 어깨 건강에 좋아요.`);
  if (n.밀기 + n.당기기 >= 12 && n.하체 < (n.밀기 + n.당기기) / 2 * 0.6) vol.push(`하체가 주 ${n.하체}세트로 상체(미는·당기는 평균 ${r1((n.밀기 + n.당기기) / 2)}세트)보다 많이 적어요.`);
  return { rows, vol, n };
}
function backCardHtml() {
  if (backSafe()) return `<div class="note" style="margin-top:6px">허리 보호 중 — 스쿼트·데드리프트·바벨 로우 자리에 실제로 쓰시는 머신을 넣었어요. 머신 무게는 바벨 기준과 비교할 수 없어서 약점 판정 대신 그 기구의 첫 기록 대비 변화로 보여줘요. 프로그램·추천 루틴에 나오면 쓰시던 머신(레그 프레스·스쿼트 머신, 힙 쓰러스트, 레그 컬, 머신·케이블 로우)으로 바꿔 넣어요. <button class="linkbtn" data-act="back-safe" data-v="0">다시 포함</button></div>`;
  if (backAvoidGuess()) return `<div class="card soft" style="margin-top:6px;padding:10px 12px"><div class="small"><b>스쿼트·데드리프트·바벨 로우를 한 번도 안 하셨어요.</b> 허리 때문이라면 이 운동들을 비교·추천에서 빼고, 프로그램에 나오면 쓰시던 머신으로 바꿔 드릴게요.</div>
    <div class="grid2" style="margin-top:8px"><button class="btn sm primary" data-act="back-safe" data-v="1">허리 부담 운동 빼기</button><button class="btn sm" data-act="back-safe" data-v="0">그냥 안 한 거예요</button></div></div>`;
  return `<div style="margin-top:4px"><button class="linkbtn small" data-act="back-safe" data-v="1">허리가 안 좋으면 — 스쿼트·데드·바벨 로우 빼기</button></div>`;
}
function balanceHtml() {
  const B = strengthBalance(), G = growthBalance();
  const wk = B.has.length >= 2 ? Object.keys(B.weak) : [];
  const rows = B.lifts.map(x => {
    const w = B.weak[x.id];
    const lvTxt = x.lv == null ? (x.e1 ? '' : '기록 없음') : x.lv < 0 ? '입문 아래' : BAL_LV[Math.min(4, Math.floor(x.lv))];
    return `<tr class="${w && wk.length ? 'weak' : ''}"><td>${esc(x.l)}${x.conv ? `<div class="small muted">≈ ${esc(x.conv.from)} 환산</div>` : ''}</td><td class="num">${x.e1 ? `${x.conv ? '≈' : ''}${trimNum(x.e1)}kg` : '–'}</td><td class="num">${x.x ? `${x.x.toFixed(2)}배` : ''}</td><td>${w && wk.length ? '<b class="bad">약점</b> ' : ''}${esc(lvTxt)}</td></tr>`;
  }).join('') + (B.subs || []).map(x => `<tr><td>${esc(x.L.l)} <span class="small muted">대신</span>${x.e ? `<div class="small muted">${esc([x.e.brand, x.e.name].filter(Boolean).join(' '))}</div>` : ''}</td><td class="num">${x.e1 ? `${trimNum(x.e1)}kg` : '–'}</td><td class="num small muted">머신</td><td>${!x.e ? '기록 없음' : x.ch == null ? `기록 쌓는 중 (${x.n}회)` : `<b class="${x.ch >= 0.01 ? 'good' : x.ch <= -0.03 ? 'bad' : ''}">${x.ch >= 0 ? '+' : ''}${Math.round(x.ch * 100)}%</b> <span class="small muted">${x.n}회</span>`}</td></tr>`).join('');
  const advice = wk.map(id => {
    const x = B.lifts.find(l => l.id === id);
    const late = x.pos && !x.pos.first && x.pos.avg >= 2.5 ? ` 보통 ${Math.round(x.pos.avg)}번째 종목으로 해서 실제보다 낮게 나왔을 수 있어요 — 한 번 첫 종목으로 해보고 비교해 보세요.` : '';
    return `<li><b>${esc(x.l)}</b> — ${esc(B.weak[id].join(' · '))}${late ? `<div class="small" style="margin-top:2px">${esc(late.trim())}</div>` : ''}<div class="small muted">최근 4주 ${x.sets4}세트. 주 2회로 늘리고 그날 첫 종목으로, 3–4세트 4–8회. 보조로 ${esc(x.fix)}.</div></li>`;
  }).join('');
  const lag = G.rows.filter(r => r.lag);
  const pctTxt = p => `${p >= 0 ? '+' : ''}${Math.round(p * 100)}%`;
  const body = `<section class="card">
    <div class="sec-sub"><b>부위별 기록 변화</b> <span class="small muted">추정 최대 무게 · 최근 4주 vs 그 전 4주 · 같은 기구끼리</span></div>
    ${G.rows.length ? `<table class="baltbl"><tr><th>부위</th><th>추정 최대 변화</th><th>종목</th><th></th></tr>${G.rows.map(r => `<tr class="${r.lag ? 'weak' : ''}"><td>${esc(r.g)}</td><td class="num">${pctTxt(r.pct)}</td><td class="num">${r.n}개</td><td>${r.lag ? '<b class="warn">변화 적음</b>' : r.few ? '<span class="small muted">비교 종목 적음</span>' : ''}</td></tr>`).join('')}</table>
      ${lag.length ? `<div class="small" style="margin-top:6px">${esc(jo(lag.map(r => r.g).join('·'), '이', '가'))} 다른 부위보다 기록 변화가 적어요. 근육이 덜 자란다는 뜻은 아니에요(무게 추정치 비교라서요). 그 부위 무게를 올리고 싶으면 그날 첫 종목으로 옮기거나 주당 2–4세트 더해보세요.</div>` : (G.rows.some(r => r.few) ? '<div class="small muted" style="margin-top:6px">비교할 종목이 3개 미만인 부위는 판정하지 않아요.</div>' : '<div class="small" style="margin-top:6px">부위끼리 기록이 비슷하게 변하고 있어요.</div>')}`
      : '<div class="small muted">같은 기구를 4주 넘게 쓰면 부위별로 얼마나 느는지 비교해 줘요. 머신만 써도 돼요.</div>'}
    <div class="sec-sub" style="margin-top:14px"><b>주간 세트 균형</b> <span class="small muted">최근 4주 평균</span></div>
    <div class="small">밀기 ${G.n.밀기} · 당기기 ${G.n.당기기} · 하체 ${G.n.하체} · 팔 ${G.n.팔}세트/주</div>
    ${G.vol.length ? `<ul class="ballist">${G.vol.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : '<div class="small muted" style="margin-top:2px">미는·당기는·하체 세트가 고르게 나뉘어 있어요.</div>'}
    <div class="sec-sub" style="margin-top:14px"><b>큰 운동끼리 비율</b> <span class="small muted">바벨 기준 · 비슷한 운동은 환산</span></div>${backCardHtml()}
    <table class="baltbl"><tr><th>종목</th><th>추정 최대</th><th>체중 대비</th><th>수준</th></tr>${rows}</table>
    ${B.has.length < 2 ? '<div class="small muted" style="margin-top:6px">바벨(또는 스미스·덤벨로 환산되는 운동) 2종목 이상이면 비율도 비교해요.</div>' : wk.length ? `<div class="sec-sub" style="margin-top:12px"><b>보완할 곳</b></div><ul class="ballist">${advice}</ul>` : `<div class="small" style="margin-top:10px">큰 운동끼리 비율이 맞아요.</div>`}
    <div class="note">기록 변화는 기구마다 자기 기록끼리만 비교해서 머신도 비교할 수 있어요. 추정 최대 무게 변화라 근육 크기 변화와는 달라요. 비율 비교의 ≈ 표시는 대략적인 환산이에요(스미스는 바벨보다 약 10% 더 들리고, 덤벨 두 개는 바벨의 약 80%, 덤벨 무게는 한 손 기준). 수준은 ${B.sexSet ? (B.sex === 'f' ? '여성' : '남성') : '남성'} 기준 대략값이에요.${B.bw ? ` 체중 ${trimNum(B.bw)}kg.` : ''}</div></section>`;
  const asideTxt = [lag.length ? `변화 적음 ${lag.map(r => r.g).join('·')}` : '', wk.length ? `상대적으로 낮음 ${wk.map(id => B.lifts.find(l => l.id === id).l).join('·')}` : '', G.vol.length ? '세트 불균형' : ''].filter(Boolean).join(' · ') || '고르게 맞아요';
  return fold('balance', '힘 밸런스', asideTxt, body, !!(wk.length || lag.length || G.vol.length));
}
/* weekly feedback: one card instead of a list — how the week went, one thing that went well,
   one thing to fix, and the single change for next week. The full list stays folded inside. */
/* the same detailed-region read as the report, over the last two weeks (for the weekly card, the picker and the Claude prompt) */
function recentRegionFindings() {
  return memo('recentReg', () => {
    const b = today(), first = (allSets().find(s => !isCardioSet(s)) || {}).date || b;
    let a = addDays(b, -13); if (first > a) a = first;
    const wk = Math.max(1, (daysBetween(a, b) + 1) / 7), str = setsBetween(a, b).filter(s => !isCardioSet(s));
    if (str.length < 10) return { out: [], lows: [], sorted: [] };
    const mv = muscleVolume(str), RW = regionTotals(a, b); for (const k in RW) RW[k] /= wk;
    const parts = STRENGTH_MUSCLES.map(m => { const [lo, hi] = volRange(m); return { m, v: mv.direct[m] / wk, tot: mv.vol[m] / wk, lo, hi }; });
    const lifts = progression().filter(p => ['up', 'flat', 'down'].includes(p.status)).map(p => ({ name: p.name, m: p.m, st: p.status }));
    return regionFindings({ RW, parts, lifts, wk, split: regionSplit(a, b) });
  });
}
function weeklyFeedback(R, prog) {
  const dl = R.dl, ws = dl.cur, pw = dl.weeks[dl.weeks.length - 2] || { sessions: 0, sets: 0 };
  const b = R.range[1], a = addDays(b, -6);
  const flags = prFlags(), prs = setsBetween(a, b).filter(s => !isCardioSet(s) && flags.has(s.id));
  const prNames = [...new Set(prs.map(s => s.name))];
  const ups = prog.filter(p => p.status === 'up');
  const good = [];
  if (dl.inDeload) good.push('디로딩 주간을 계획대로 보내고 있어요');
  if (prNames.length) good.push(`PR — ${prNames.slice(0, 2).join(', ')}${prNames.length > 2 ? ` 외 ${prNames.length - 2}개` : ''}`);
  if (ups.length) good.push(`${ups.slice(0, 2).map(p => `${p.name} +${Math.round(p.pct * 100)}%`).join(', ')} 무게가 오르는 중`);
  if (ws.sessions >= 3 && ws.sessions >= pw.sessions) good.push(`${ws.sessions}일 운동 — ${pw.sessions && ws.sessions > pw.sessions ? '지난주보다 자주 왔어요' : '꾸준해요'}`);
  if (!good.length && ws.sessions) good.push(`${ws.sessions}일 기록을 이어갔어요`);
  // the one thing to fix: the most urgent warning, else the most useful note that comes with an action
  let fix = R.recs.find(r => r.lv === 'bad') || R.recs.find(r => r.lv === 'warn') || null;
  // the detailed muscle map gets its own row; with nothing urgent, its top finding is this week's one change
  const RF = recentRegionFindings(), reg = RF.out.filter(x => x.kind !== 'high').slice(0, 2); // sub-muscles only; whole-group volume is in the report
  if (!fix && reg.length) { const f = reg[0]; fix = { lv: 'info', fromReg: true, t: f.t, act: f.a.replace(/^[^:]+: /, ''), d: f.d || '최근 2주 기록 기준이에요.', src: f.src || '' }; }
  if (!fix) fix = R.recs.find(r => r.lv === 'info' && r.act && r.prio >= 3) || null;
  let head, lv;
  if (!ws.sessions) { head = '최근 7일은 운동 기록이 없어요'; lv = 'info'; }
  else if (dl.level === 'bad') { head = fix ? fix.t : '이번 주는 쉬어가요'; lv = 'bad'; }
  else if (fix && fix.lv === 'warn') { head = '좋은데, 하나만 손보면 돼요'; lv = 'warn'; }
  else if (ws.sessions >= 3) { head = fix ? '잘 가고 있어요. 하나만 더' : '잘 가고 있어요'; lv = 'good'; }
  else { head = ws.sessions < pw.sessions ? '지난주보다 덜 왔어요' : '조금 더 자주 오면 좋아요'; lv = 'info'; }
  let next = null;
  if (!fix) {
    const N = recommendNext(liftedDay(today()) ? addDays(today(), 1) : today());
    if (N && !N.first) next = N.own ? `다음엔 ${N.rest ? '쉬거나 ' : ''}${N.own.l} (내 순서)` : N.best ? `다음엔 ${N.rest ? '쉬거나 ' : ''}${N.best.l}${N.addSh ? ' + 옆·뒤 어깨' : ''}` : null;
  }
  return { a, b, ws, pw, prs: prNames.length, good: good.slice(0, 2), fix, head, lv, next, reg, regOk: RF.balanced && RF.sorted.length >= 6 };
}
function deltaTxt(n, p) { return !p && !n ? '' : `<em class="${n > p ? 'up' : n < p ? 'dn' : ''}">지난주 ${fmtInt(p)}</em>`; }
function weeklyCardHtml(R, prog) {
  if (allSets().filter(s => !isCardioSet(s)).length < 5) return `<section class="card wkfb"><div class="wk-head">기록이 쌓이면 주간 피드백이 시작돼요</div><p class="small muted" style="margin:6px 0 0">세트를 일주일 정도 기록하면 잘한 것, 고칠 것, 다음 주에 바꿀 한 가지를 정리해 드려요.</p></section>`;
  const F = weeklyFeedback(R, prog), f = F.fix;
  const fixTxt = f ? f.t.split(' · ').filter(x => !/조금 더 해볼 만해요/.test(x)).join(' · ') : '';
  const more = R.recs.filter(r => r !== f);
  return `<section class="card wkfb lv-${F.lv}">
    <div class="wk-top"><span>주간 피드백</span><span class="num">${shortDate(F.a)}–${shortDate(F.b)}</span></div>
    <div class="wk-head">${esc(F.head)}</div>
    <div class="wk-nums">
      <div><b class="num">${F.ws.sessions}</b><span>운동한 날</span>${deltaTxt(F.ws.sessions, F.pw.sessions)}</div>
      <div><b class="num">${fmtInt(F.ws.sets)}</b><span>본세트</span>${deltaTxt(F.ws.sets, F.pw.sets)}</div>
      <div><b class="num">${F.prs}</b><span>PR</span></div>
    </div>
    <div class="wk-row good"><span class="k">잘한 것</span><p>${F.good.length ? F.good.map(x => `<span class="ln">${esc(x)}</span>`).join('') : '이번 주는 아직 없어요'}</p></div>
    ${F.reg.length || F.regOk ? `<div class="wk-reg"><div class="wk-reg-h"><span class="k">세부 근육</span><span class="small muted">최근 2주 · 직접 하는 운동과 양</span></div>
      ${F.reg.length ? F.reg.map(r => `<div class="wk-reg-i ${r.kind}"><b>${esc(r.t)}</b>${r.d ? `<p>${esc(r.d)}${r.src ? ` <span class="src">${esc(r.src)}</span>` : ''}</p>` : ''}<div class="wk-reg-a">→ ${esc(r.a.replace(/^[^:]+: /, ''))}</div></div>`).join('')
        : `<div class="wk-reg-i ok"><b>윗가슴 · 옆어깨 · 뒤어깨 · 허벅지 뒤 · 삼두 장두 모두 직접 하고 있어요</b></div>`}</div>` : ''}
    ${f && !f.fromReg ? `<div class="wk-row ${f.lv === 'info' ? 'warn' : f.lv}"><span class="k">${f.lv === 'bad' ? '꼭 챙길 것' : '아쉬운 것'}</span><p>${(([h0, ...r]) => `${esc(h0)}${r.length ? `<span class="sub">${esc(r.join(', '))}</span>` : ''}`)(fixTxt.split(' · '))}</p></div>` : ''}
    ${f && f.act && !f.fromReg ? `<div class="wk-do"><span class="k">이번 주 할 일</span><p>${esc(f.act)}</p><details class="rwhy"><summary>왜?</summary><p>${esc(f.d)}</p>${f.src ? `<div class="src">근거: ${esc(f.src)}</div>` : ''}</details></div>`
      : F.next ? `<div class="wk-do"><span class="k">다음 운동</span><p>${esc(F.next)}</p></div>` : ''}
    ${more.length ? `<details class="wk-all"><summary>나머지 피드백 ${more.length}개</summary>${more.map(r => `<div class="rec"><div class="ic ${r.lv}" aria-hidden="true">${ICON[r.lv]}</div><div><div class="t">${esc(r.t)}</div>${r.act ? `<div class="a">${esc(r.act)}</div>` : ''}<details class="rwhy"><summary>왜?</summary><p>${esc(r.d)}</p></details></div></div>`).join('')}</details>` : ''}
    <button class="btn block wk-ask" data-act="wk-ask">Claude한테 더 자세히 물어보기</button>
  </section>`;
}
/* the week in plain text, to paste into Claude for a longer read */
function weeklyPrompt() {
  const R = buildReport(), prog = progression(), F = weeklyFeedback(R, prog), L = [];
  L.push(`내 헬스 기록 주간 요약이야 (${F.a} ~ ${F.b}, 오운완 앱).`);
  L.push(`운동한 날 ${F.ws.sessions}일 (지난주 ${F.pw.sessions}일), 본세트(워밍업 제외) ${F.ws.sets} (지난주 ${F.pw.sets}), PR ${F.prs}개.`);
  L.push('부위별 주간 세트(최근 2주 평균): ' + STRENGTH_MUSCLES.map(m => `${mName(m)} ${r1(R.mv14.vol[m])}`).join(', '));
  const pg = prog.filter(p => p.status !== 'idle').slice(0, 10).map(p => `${p.name} ${{ up: '상승', flat: '정체', down: '하락' }[p.status] || '기록 중'}${p.top && +p.top.w > 0 ? ` (최근 ${trimNum(p.top.w)}${p.top.u || 'kg'}×${p.top.r})` : ''}`);
  if (pg.length) L.push('종목별 추이: ' + pg.join(', '));
  { const RF = recentRegionFindings(); if (RF.sorted.length) L.push('세부 부위 주간 세트(최근 2주, 돕는 운동은 비율로): ' + RF.sorted.slice().reverse().map(x => `${REGIONS[x.k]} ${r1(x.v)}`).join(', '));
    if (RF.out.length) L.push('앱이 본 세부 부위 문제: ' + RF.out.map(f => f.t).join(' / ')); }
  L.push(`피로 판단: ${R.dl.title}`);
  if (R.recs.length) L.push('앱이 짚은 것: ' + R.recs.slice(0, 6).map(r => r.t).join(' / '));
  if (GOALS[DB.settings.mode]) L.push(`목표: ${GOALS[goalKey()].l}`);
  L.push('');
  L.push('이 기록을 보고 1) 잘한 점 하나 2) 다음 주에 바꿀 것 1–2개를 구체적으로(종목·세트·무게) 짧게 알려줘. 모르는 건 추측하지 말고 물어봐.');
  return L.join('\n');
}
function analysisParts() {
  const R = buildReport(), dl = R.dl, ES = energySummary(7);
  const prog = progression();
  const B = {}; let cur = 'sum';
  let h = weeklyCardHtml(R, prog) + `
  ${allSets().some(s => !isCardioSet(s)) ? `<button class="btn block rp-open" data-act="report-open" data-a="${addDays(today(), -27)}" data-b="${today()}" data-t="최근 4주">최근 4주 리포트 — 목표대로 가고 있나요?</button>` : ''}`;

  B[cur] = (B[cur] || '') + h; h = ''; cur = 'parts';
  // body map: which regions got the work
  {
    // same counting as every other set number: working sets, main mover 1 / helper 0.5; 4 weeks shown per week
    const days = state.mapP === '28' ? 28 : 7, vals = regionTotals(addDays(today(), -(days - 1)), today());
    if (days === 28) for (const k in vals) vals[k] /= 4;
    const ranked = Object.entries(vals).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]);
    const max = ranked.length ? ranked[0][1] : 0;
    const none = Object.keys(REGIONS).filter(k => !(vals[k] >= 0.5) && !ASSIST_REG.has(k));
    h += `<div class="sec-h"><h2>운동한 부위</h2><div class="seg" style="width:150px">${[['7', '최근 7일'], ['28', '4주 평균']].map(([v, l]) => `<button class="${(state.mapP || '7') === v ? 'on' : ''}" data-act="map-p" data-v="${v}">${l}</button>`).join('')}</div></div>
    <section class="card">
      ${ranked.length ? `<div class="bodymaps">${bodySvg('front', vals, max, '앞')}${bodySvg('back', vals, max, '뒤')}</div>
        <div class="heatlegend"><span>적게</span><i style="background:${heatColor(0.15)}"></i><i style="background:${heatColor(0.5)}"></i><i style="background:${heatColor(0.8)}"></i><i style="background:${heatColor(1)}"></i><span>많이</span></div>
        <div class="maprank">${ranked.slice(0, 5).map(([k, v], i) => `<div><b>${i + 1}</b> ${REGIONS[k]} <span class="num">${r1(v)}세트</span></div>`).join('')}</div>
        ${none.length ? `<div class="small muted" style="margin-top:6px">거의 안 한 부위: ${none.map(k => REGIONS[k]).join(' · ')}</div>` : ''}
        <div class="note">${VOL_NOTE} ${days === 28 ? '4주를 주당으로 나눈 값이에요.' : '최근 7일 합계예요.'} 세부 부위는 한 세트가 여러 곳에 겹쳐 들어가서, 더하면 큰 근육군 숫자보다 커져요. 직접 추가한 기구도 이름(인클라인, 하이 로우, 해머 컬 등)과 동작 종류로 어느 부위인지 자동으로 나눠요. 부위를 누르면 세트 수가 보여요.</div>`
      : '<div class="small muted">근력 운동을 기록하면 어느 부위를 했는지 해부도에 색으로 보여줘요.</div>'}
    </section>`;
  }

  B[cur] = (B[cur] || '') + h; h = ''; cur = 'load';
  // energy expenditure
  {
    const E = ES.E, srcLbl = { inbody: '인바디 기반', formula: '체중·키·나이 기반', avg: '평균 수치 기반' }[E.src];
    const strK = ES.per.reduce((a, x) => a + x.strK, 0), carK = ES.per.reduce((a, x) => a + x.carK, 0);
    h += fold('energy', '칼로리 소모', `하루 평균 ${fmtInt(ES.tdee)}kcal`, `<div class="small muted" style="margin:-4px 0 8px">최근 7일 · ${srcLbl}</div><section class="card">
      <div class="grid3">
        <div><div class="small muted">하루 평균 총 소모</div><div class="num" style="font-weight:900;font-size: 18px">${fmtInt(ES.tdee)}</div><div class="small muted">kcal</div></div>
        <div><div class="small muted">기초대사량</div><div class="num" style="font-weight:800">${fmtInt(E.rmr)}</div><div class="small muted">kcal/일</div></div>
        <div><div class="small muted">운동 (하루 평균)</div><div class="num" style="font-weight:800">${fmtInt(ES.exAvg)}</div><div class="small muted">kcal/일</div></div>
      </div>
      <div style="margin-top:10px">${barChart(ES.per.map(x => ({ label: WD[fromKey(x.k).getDay()], v: x.total, hl: x.k === today(), tip: `${shortDate(x.k)} · 근력 ${fmtInt(x.strK)}kcal(${x.strMin}분)${x.carK ? ` · 유산소 ${fmtInt(x.carK)}kcal(${x.carMin}분)` : ''}` })), { aria: '요일별 운동 칼로리', h: 120 })}</div>
      <div class="small" style="margin-top:4px;color:var(--ink2)">이번 주 운동 ${fmtInt(ES.ex)}kcal = 근력 ${fmtInt(strK)} + 유산소 ${fmtInt(carK)}</div>
      <div class="note">${esc(E.how)}. 운동 소모는 운동 강도표(MET) × 체중 × 시간으로 계산해요: 근력운동 약 3.5 MET(쉬는 시간 포함 평균, 세트 기록 시간으로 운동 시간 추정 · 안정 시 소모는 빼고), 유산소는 기계에 표시된 칼로리가 있으면 그 값을, 없으면 속도·종류별 MET를 써요. 하루 총 소모 = 기초대사량 × 1.2(일상 생활·소화) + 운동. 측정이 아닌 추정치라 ±10–20% 오차가 있어요. 바디 탭의 섭취 목표도 이 값으로 계산해요.</div></section>`, false);
  }

  // muscle volume: six groups, each opening into its regions (weekly average of the last 2 weeks)
  const RW = regionWeekly(R.mv14.ratio);
  B[cur] = (B[cur] || '') + h; h = ''; cur = 'sum';
  h += goalTrainHtml(R, RW, ES);
  B[cur] = (B[cur] || '') + h; h = ''; cur = 'parts';
  h += `<div class="sec-h"><h2>부위별 주간 세트</h2><span class="aside">2주 평균 · 도우면 0.5세트 · 누르면 세부 부위</span></div><section class="card">
    ${bandHead(['적음', '효과 범위', '고볼륨'])}
    ${STRENGTH_MUSCLES.map(m => {
      const v = R.mv14.vol[m], dir = R.mv14.dW[m], ind = Math.max(0, v - dir);
      const [lo, hi] = volRange(m), onlyInd = dir < 0.5;
      const H = MULTI_HEAD[m] && !onlyInd ? headStatus(m, RW) : null;
      const lbl = onlyInd ? (ind > 0 ? '간접만' : '안 함') : H ? (H.high.length ? `${H.high.map(x => REGIONS[x.k]).join('·')} 많음` : H.low.length ? `${H.low.map(x => REGIONS[x.k]).join('·')} 적음` : '적정') : v < lo ? `${r1(lo - v)}세트 부족` : v > hi ? '고볼륨' : '적정';
      const regs = (REG_GROUP[m] || []).map(k => { const rv = RW[k] || 0, [rlo, rhi] = REG_RANGE[k];
        const tag = ASSIST_REG.has(k) ? (rv < 0.5 ? '' : '협응근') : rv < 0.5 ? '안 함' : '';
        return bandRow({ label: REGIONS[k], sub: tag, v: rv, lo: rlo, hi: rhi, max: rhi * 1.8, text: r1(rv), small: true }); }).join('');
      // multi-head parts: the bar shows how full the heads are on average (the number stays the real set count)
      const bv = H ? Math.max(0, lo + (hi - lo) * H.t) : dir;
      const row = bandRow({ label: mName(m), sub: lbl, v: bv, ghost: H ? null : v, lo, hi, max: hi * 1.8, text: `${r1(dir)}${ind >= 0.5 ? `<em>+${r1(ind)}</em>` : ''}` });
      return `<details class="mgrp" ${dir >= 0.5 ? 'open' : ''}><summary>${row}</summary><div class="regs">${regs}</div></details>`;
    }).join('')}
    <details class="more"><summary>읽는 법</summary><div class="note">진한 막대 = 그 부위를 직접 한 세트, 연한 연장 = 다른 운동에 딸려 쓰인 몫(+숫자). 가운데 칸이 연구에서 효과적인 범위(근육당 주 10–20세트, 하체는 14–30, 팔·코어는 6세트부터)예요. 어깨(앞·옆·뒤)와 팔(이두·삼두)은 여러 근육을 합친 숫자라, 막대와 판정은 머리별로 따로 봐요. 누르면 세부 부위가 열려요 — 세부는 어디에 몰렸는지 보는 참고용이고, 종아리·전완근은 협응근이라 판단하지 않아요.</div></details>${R.dl.inDeload ? '<div class="note">지금은 디로딩 주간이라 낮게 나오는 게 정상이에요.</div>' : ''}
  </section>`;

  B[cur] = (B[cur] || '') + h; h = ''; cur = 'load';
  h += restCycleHtml(restCycle(R, prog));
  h += routineCheckHtml(R);
  // exercise mix (optional notes)
  const tips = mixTips();
  h += fold('mix', '종목 구성 참고', tips.length ? `짚을 곳 ${tips.length}개` : '고르게 섞여 있어요', `<section class="card">
    ${tips.length ? tips.map((t, i) => `${i === 3 ? `<details class="more"><summary>${tips.length - 3}개 더 보기</summary>` : ''}<div class="mixtip"><div class="row between" style="gap:8px"><b>${mtag(t.m)} ${esc(t.t)}</b></div>
      <div class="d">${esc(t.d)}</div>
      <div class="exs">${(() => { const es = t.ex.map(id => eqById(id)).filter(Boolean), dup = n => es.filter(e => e.name === n).length > 1; return es.map(e => `<button class="chip" data-act="open-set" data-eq="${esc(e.id)}">${esc(dup(e.name) && e.brand ? `${e.brand} ${e.name}` : e.name)}</button>`).join(''); })()}</div>
      ${t.src ? `<div class="src">근거: ${esc(t.src)}</div>` : ''}</div>${i === tips.length - 1 && i >= 3 ? '</details>' : ''}`).join('')
    : '<div class="small muted">부위 안에서 종목이 고르게 섞여 있어요. 4주 기록이 쌓이면 윗가슴·측면 어깨·햄스트링처럼 빠지기 쉬운 부분을 짚어드려요.</div>'}
    <div class="note">경고가 아니라 참고예요. 목표나 체형에 따라 일부러 안 하는 종목이 있을 수 있어요. 종목을 누르면 바로 기록할 수 있어요.</div></section>`, false);

  // deload
  const vlv = dl.level;
  h += fold('deload', '디로딩 판단', esc(dl.title), `<section class="card">
    ${barChart(dl.weeks.map((x, i) => ({ label: x.w === 0 ? '최근 7일' : `${x.w}주전`, v: x.sets, hl: x.w === 0, tip: `${shortDate(x.a)}–${shortDate(x.b)} · ${x.sets}세트 · ${x.sessions}회${x.cond != null ? ` · 컨디션 ${r1(x.cond)}` : ''}` })), { aria: '주간 근력 세트 수', ref: dl.peak ? Math.round(dl.peak * .7) : null, refLabel: '고볼륨 기준(최고의 70%)' })}
    <div class="note" style="margin-top:4px">점선 = 고볼륨 기준(8주 중 최고 주의 70%). 막대를 누르면 주간 상세.</div>
    <div class="verdict ${vlv === 'info' ? '' : vlv}" style="margin-top:10px">
      <div class="vt"><span class="status ${vlv}">${ICON[vlv]} ${esc(dl.title)}</span></div>
      ${dl.lowVol && dl.active >= 3 ? `<ul>${dl.okNotes.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : dl.level === 'info' ? `<ul><li>운동한 주가 ${dl.active}주예요. 3주 이상 쌓이면 판단을 시작해요.</li><li>컨디션 체크(운동 탭)를 같이 기록하면 더 정확해져요.</li></ul>`
        : `<ul>${dl.reasons.length ? dl.reasons.map(r => `<li>${esc(r)}</li>`).join('') : '<li>누적 피로 신호가 뚜렷하지 않아요.</li>'}${dl.okNotes.map(r => `<li class="muted">${esc(r)}</li>`).join('')}</ul>`}
    </div>
    ${dl.surge && dl.surge.length && /만 줄이기$/.test(dl.title) ? `<div class="rx"><div class="k">추천: ${esc(dl.surge.map(x => mName(x.m)).join('·'))}만 평소 양으로 (1주)</div><table>${dl.surge.map(x => `<tr><td>${esc(mName(x.m))}</td><td>최근 7일 ${x.c}세트 → 다음 주 <b>${x.avg}세트 안팎</b></td></tr>`).join('')}<tr><td>나머지</td><td>평소대로. 실패 지점까지 가는 세트만 줄이기</td></tr></table><div class="note">1주 뒤에도 피곤하거나 관절·잠이 나빠지면 그때 전체 디로딩(세트 절반)을 하세요.</div></div>`
    : dl.level === 'bad' || dl.level === 'warn' ? `<div class="rx"><div class="k">${dl.mode === 'rest' ? '추천: 3–5일 완전히 쉬기' : '추천: 운동은 하되 가볍게 (5–7일)'}</div>
      ${dl.mode === 'rest' ? `<div class="small" style="margin:4px 0 6px">${esc(dl.restWhy.join(' · '))} — 이럴 땐 가볍게라도 계속하는 것보다 쉬는 게 회복이 빨라요. 걷기·스트레칭 정도는 괜찮아요.</div>
      <table><tr><td>쉬는 기간</td><td>3–5일, 근육통·컨디션이 돌아오면 끝</td></tr>
      <tr><td>복귀 첫 주</td><td>평소 무게의 약 90%, 세트는 평소의 70%로 시작해서 다음 주 원래대로</td></tr></table>`
      : `<table><tr><td>세트 수</td><td>절반 정도로 → 약 <b>${Math.round(dl.base * .5)}–${Math.round(dl.base * .6)}세트</b> (평소 ${dl.base}세트)</td></tr>
      <tr><td>무게</td><td>평소 무게 유지, 대신 세트마다 2–3회 남기고 끝내기. 관절이 불편하면 10% 낮추기</td></tr>
      <tr><td>요일</td><td>평소처럼 — 운동 습관과 근력 유지에 유리해요</td></tr>
      <tr><td>복귀</td><td>다음 주 원래 볼륨으로</td></tr></table>
      <div class="note">완전히 쉬는 게 나은 경우: 근육통이 심하고 컨디션·잠까지 나쁠 때. 컨디션 체크를 기록하면 앱이 둘 중 하나를 골라줘요.</div>`}</div>` : ''}
    <button class="btn ${dl.level === 'bad' ? 'primary' : ''} block" style="margin-top:10px" data-act="dl-open">${dl.level === 'bad' || deloadOn(today()) ? '내 기록으로 디로딩 루틴 보기' : '디로딩 루틴 미리 보기'}</button>
    <div class="rx" style="margin-top:10px"><div class="k">앱 쓰기 전에 쉬지 않고 운동한 기간</div>
      <div class="chips" style="margin-top:6px">${[[0, '없음·처음'], [4, '1달'], [8, '2달'], [12, '3달 이상']].map(([v, l]) => `<button class="chip ${dl.preSet && DB.settings.preWeeks === v ? 'on' : ''}" data-act="pre-wk" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="note">마지막으로 일주일 넘게 쉬거나 가볍게 한 뒤로 얼마나 됐는지예요. 앱 기록이 처음부터 쉬지 않고 이어질 때만 더해서 봐요.${dl.preAdd ? ` 지금 ${dl.preAdd}주를 더해서 판단했어요.` : ''}</div></div>
  </section>`, vlv === 'bad' || vlv === 'warn');

  B[cur] = (B[cur] || '') + h; h = ''; cur = 'lifts';
  // progression
  h += fold('prog', '점진적 과부하', prog.length ? ['up', 'flat', 'down'].map(st => [st, prog.filter(p => p.status === st).length]).filter(x => x[1]).map(([st, n]) => `${{ up: '상승', flat: '정체', down: '하락' }[st]} ${n}`).join(' · ') || '기록 쌓는 중' : '기록 쌓는 중', `<section class="card">
    ${prog.length ? prog.map(p => {
      const lv = p.status === 'up' ? 'good' : p.status === 'down' ? 'bad' : p.status === 'flat' ? 'warn' : 'info';
      const lbl = p.order ? `순서 영향 (${p.order.from}→${p.order.to}번째)` : p.status === 'up' ? `상승 +${Math.round(p.pct * 100)}%` : p.status === 'down' ? `하락 ${Math.round(p.pct * 100)}%` : p.status === 'flat' ? '정체' : p.status === 'idle' ? '최근 한 달 기록 없음' : '기록 쌓는 중';
      return `<div class="prog-row" data-act="eq-hist" data-eq="${esc(p.eq)}"><div><div class="nm">${esc(p.name)}</div><div class="sub">${esc([/^(프리웨이트|내 기구)$/.test(p.brand || '') ? '' : p.brand, `${p.sessions}회`].filter(Boolean).join(', '))}</div></div>
        <div>${sparkline(p.wk, { color: `var(--m-${MKEY[p.m] || 'full'})` })}</div>
        <div class="st"><span class="status ${lv}">${ICON[lv]} ${lbl}</span><div class="num pr-top">${p.top && +p.top.w > 0 ? esc(`${trimNum(p.top.w)}${p.top.u || 'kg'} × ${p.top.r}`) : ''}</div><div class="small muted num">${p.rec > 0 ? `추정 최대 ${r1(p.rec)}kg` : ''}</div></div></div>`;
    }).join('') : '<div class="small muted">같은 기구로 3회 이상 운동하면 여기에 진행 추이가 보여요.</div>'}
    <div class="note">위 숫자는 마지막으로 한 날의 가장 무거운 세트, 아래는 그걸로 계산한 1회 최대 추정치예요. 상승·정체는 추정치로 최근 운동한 2주의 최고 vs 그 전 최고를 비교해요(디로딩 주간은 빼고, 쉰 주는 건너뛰어요). 서로 다른 기구는 무게가 1:1로 같지 않아 기구별로 따로 추적해요.</div>
  </section>`, prog.some(p => p.status === 'flat' || p.status === 'down'));

  B[cur] = (B[cur] || '') + h; h = ''; cur = 'diet';
  // nutrition (hidden while the diet tab is off)
  const nu = R.nu;
  if (SHOW_DIET) {
  h += `<div class="sec-h"><h2>영양 (최근 7일 평균)</h2><span class="aside">${nu.n}일 기록</span></div><section class="card">
    ${nu.n ? `<div class="grid4">
      <div><div class="small muted">칼로리</div><div class="num" style="font-weight:800">${fmtInt(nu.k)}</div></div>
      <div><div class="small muted">단백질</div><div class="num" style="font-weight:800">${Math.round(nu.p)}g</div></div>
      <div><div class="small muted">탄수</div><div class="num" style="font-weight:800">${Math.round(nu.c)}g</div></div>
      <div><div class="small muted">지방</div><div class="num" style="font-weight:800">${Math.round(nu.f)}g</div></div></div>
      ${nu.ppk != null ? `<div class="infobox" style="margin-top:10px">단백질 <b>${r1(nu.ppk)}g/kg</b> (체중 ${nu.bw}kg) · 기준 1.6g/kg <span class="status ${nu.ppk >= 1.6 ? 'good' : 'warn'}">${nu.ppk >= 1.6 ? '✓ 충족' : '! 부족'}</span></div>` : ''}`
      : '<div class="small muted">식단을 기록하면 평균 섭취량이 보여요.</div>'}
  </section>`;
  }

  B[cur] = (B[cur] || '') + h; h = ''; cur = 'lifts';
  // stats with period
  const P = state.statP;
  const from = P === 'all' ? '0000-00-00' : addDays(today(), -(+P - 1));
  const ss = setsBetween(from, today()).filter(s => !isCardioSet(s));
  const dset = new Set(ss.map(s => s.date)); const ton = ss.reduce((a, s) => a + setKg(s) * (+s.r || 0), 0);
  const wdc = [0, 0, 0, 0, 0, 0, 0]; for (const d of dset) wdc[fromKey(d).getDay()]++;
  const cardioMin = setsBetween(from, today()).filter(isCardioSet).reduce((a, s) => a + (+s.mins || 0), 0);
  B[cur] = (B[cur] || '') + h; h = ''; cur = 'parts';
  h += balanceHtml();
  B[cur] = (B[cur] || '') + h; h = ''; cur = 'lifts';
  h += fold('stats', '통계', `${{ 7: '7일', 28: '4주', 90: '3개월', all: '전체' }[P]} · ${dset.size}일 운동`, `<div class="seg">${[['7', '7일'], ['28', '4주'], ['90', '3개월'], ['all', '전체']].map(([v, l]) => `<button class="${P === v ? 'on' : ''}" data-act="stat-p" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="tiles" style="margin-top:10px">
    <div class="tile"><div class="k">운동일</div><div class="v">${dset.size}<small>일</small></div></div>
    <div class="tile"><div class="k">근력 세트</div><div class="v">${fmtInt(ss.length)}</div></div>
    <div class="tile"><div class="k">총 볼륨</div><div class="v">${ton >= 100000 ? r1(ton / 1000) + '<small>t</small>' : fmtInt(ton) + '<small>kg</small>'}</div></div>
    <div class="tile"><div class="k">유산소</div><div class="v">${fmtInt(cardioMin)}<small>분</small></div></div>
  </div>
  <section class="card" style="margin-top:10px"><h3>요일별 운동 횟수</h3>
    ${barChart(WD.map((w, i) => ({ label: w, v: wdc[i], tip: `${w}요일 ${wdc[i]}회` })), { aria: '요일별 운동 횟수', h: 130 })}
  </section>`, false);

  // PR board by pattern
  const types = {};
  for (const s of allSets()) { if (isCardioSet(s) || !(setKg(s) > 0 || s.r)) continue; (types[s.type] = types[s.type] || new Set()).add(s.eq); }
  const prs = Object.keys(types).map(t => ({ t, best: prOfType(t), eqs: [...types[t]] })).filter(x => x.best).sort((a, b) => setE1(b.best) - setE1(a.best));
  h += fold('pr', 'PR 보드', prs.length ? `${prs.length}개 패턴` : '아직 없음', `<section class="card">
    ${prs.length ? prs.map(x => {
      const be = eqById(x.best.eq) || x.best;
      const others = x.eqs.filter(id => id !== x.best.eq).map(id => { const p = prOfEq(id), e = eqById(id) || p; return p ? `${e.brand && e.brand !== '프리웨이트' ? e.brand + ' ' : ''}${e.name} ${fmtSetFull(p)}` : ''; }).filter(Boolean);
      return `<div class="prrow" data-act="eq-hist" data-eq="${esc(x.best.eq)}"><div class="main"><div class="nm">${esc(x.t)}</div><div class="sub">최고: ${esc(be.brand && be.brand !== '프리웨이트' ? be.brand + ' ' : '')}${esc(be.name)} · ${shortDate(x.best.date)}</div>
        ${others.length ? `<div class="sub">같은 패턴: ${esc(others.join(' / '))}</div>` : ''}</div>
        <div class="v">${esc(fmtSetFull(x.best))}${setE1(x.best) ? `<small>최대 추정 ${r1(setE1(x.best))}kg</small>` : ''}</div></div>`;
    }).join('') : '<div class="small muted">세트를 기록하면 패턴별 최고 기록이 모여요.</div>'}
  </section>`, false);

  B[cur] = (B[cur] || '') + h;
  return B;
}
/* 분석: this week · body parts · recovery & routine. Per-exercise history lives in 기록 → 종목 */
function viewAnalysis() {
  const B = analysisParts(), AV = ['sum', 'parts', 'load'].includes(state.anView) ? state.anView : 'sum';
  const seg = `<div class="seg recseg">${[['sum', '이번 주'], ['parts', '부위'], ['load', '회복·루틴']].map(([v, l]) => `<button class="${AV === v ? 'on' : ''}" data-act="an-view" data-v="${v}">${l}</button>`).join('')}</div>`;
  let body = B[AV] || '';
  if (AV === 'parts') { const [y, m] = state.calM.split('-').map(Number); body += monthMusclesHtml(y, m, new Date(y, m, 0).getDate(), today(), true); }
  return seg + (body || '<section class="card"><div class="empty">아직 보여줄 게 없어요.</div></section>');
}
