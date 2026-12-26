/* 오운완 — 바디 탭: InBody, 눈바디, strength balance. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   12. VIEW — 바디 (InBody)
   ===================================================================== */
/* body goals. rate = target weekly weight change, % of body weight (7-day averages).
   p = protein g/kg, kc = calories as a multiple of maintenance (body weight × 30). */
const GOALS = {
  cut:      { l: '살 빼기', d: '체지방은 줄이고 근육은 지키기', kc: 0.80, p: 1.8, rate: [-1.0, -0.5], src: 'Helms 2014' },
  recomp:   { l: '체형 바꾸기', d: '체중은 그대로 두고 지방은 줄이고 근육은 늘리기', kc: 0.95, p: 1.8, rate: [-0.25, 0.1], src: 'Barakat 2020' },
  keep:     { l: '지금 유지', d: '지금 몸 상태 그대로 유지하기', kc: 1.00, p: 1.6, rate: [-0.3, 0.3], src: 'Morton 2018' },
  leanbulk: { l: '천천히 증량', d: '살은 거의 안 찌게, 근육만 천천히 늘리기', kc: 1.07, p: 1.6, rate: [0.1, 0.25], src: 'Iraki 2019' },
  bulk:     { l: '빠르게 증량', d: '근육과 힘을 빠르게 늘리기 (살도 조금 같이 붙어요)', kc: 1.15, p: 1.6, rate: [0.25, 0.5], src: 'Iraki 2019' },
  // base = which of the five above it behaves like for weight/InBody/macro checks
  contest:  { l: '바프 컷팅', d: '이미 근육이 있는 몸에서 체지방을 바짝 낮추기 — 천천히, 근육 손실 최소로', kc: 0.80, p: 2.0, rate: [-0.7, -0.4], src: 'Helms 2014 · Garthe 2011', base: 'cut' },
  strength: { l: '힘 키우기', d: '드는 무게(1RM)를 늘리는 데 집중', kc: 1.05, p: 1.6, rate: [0, 0.25], src: 'Morton 2018', base: 'leanbulk' },
  health:   { l: '건강·체력', d: '근력운동과 유산소로 체력·건강 지표 챙기기', kc: 1.00, p: 1.6, rate: [-0.3, 0.3], src: 'WHO 2020', base: 'keep' },
};
const GOAL_ORDER = ['cut', 'contest', 'recomp', 'keep', 'health', 'strength', 'leanbulk', 'bulk'];
function goalBase(k = goalKey()) { return GOALS[k].base || k; }
function goalKey() { return GOALS[DB.settings.mode] ? DB.settings.mode : 'keep'; }
function goal() { return GOALS[goalKey()]; }
function goalMacros(key, bw) {
  const g = GOALS[key], kcal = Math.round(bw * 30 * g.kc / 10) * 10, p = Math.round(bw * g.p), f = Math.round(bw * 0.9);
  return { kcal, p, f, c: Math.max(50, Math.round((kcal - p * 4 - f * 9) / 4)) };
}
const pctTxt = v => `${v > 0 ? '+' : ''}${trimNum(v)}%`;
function weightVerdict(pct) {
  if (pct == null) return null;
  pct = r1(pct); // judge the number on screen: "+0.1%" shouldn't be called short of a +0.1% target
  const key = goalBase(), [lo, hi] = GOALS[goalKey()].rate;
  const range = `목표 속도 주 ${pctTxt(lo)} ~ ${pctTxt(hi)}`;
  if (pct >= lo && pct <= hi) return { lv: 'good', t: `목표 속도 안 · 주 ${pctTxt(r1(pct))}`, a: `${range}. 지금처럼 유지하세요.` };
  if (pct < lo) {
    const t = key === 'cut' ? '감량이 너무 빨라요' : hi > 0 ? '체중이 목표만큼 안 늘어요' : '체중이 빠지고 있어요';
    const a = key === 'cut' ? '근손실 위험이 커지는 속도예요. 하루 150–250kcal 더 드세요.' : '하루 150–250kcal 더 드세요.';
    return { lv: 'warn', t: `${t} · 주 ${pctTxt(r1(pct))}`, a: `${range}. ${a}` };
  }
  const t = key === 'cut' ? '감량이 더뎌요' : lo > 0 ? '증량이 빨라요' : '체중이 늘고 있어요';
  const a = key === 'cut' ? '2주 이상 이어지면 하루 150–250kcal 줄이거나 걷기를 늘리세요.' : lo > 0 ? '지방 위주로 늘 수 있는 속도예요. 하루 100–200kcal 줄이세요.' : '하루 100–200kcal 줄이세요.';
  return { lv: key === 'cut' || lo > 0 ? 'warn' : 'info', t: `${t} · 주 ${pctTxt(r1(pct))}`, a: `${range}. ${a}` };
}
/* InBody change judged against the chosen goal: latest vs a measurement ≥3 weeks earlier */
function inbodyGoalFeedback(list) {
  const last = list[list.length - 1];
  if (!last || last.muscle == null || last.fatKg == null) return null;
  const base = list.slice(0, -1).reverse().find(e => e.muscle != null && e.fatKg != null && daysBetween(e.date, last.date) >= 21)
    || list.slice(0, -1).reverse().find(e => e.muscle != null && e.fatKg != null);
  if (!base) return null;
  const dm = r1(last.muscle - base.muscle), df = r1(last.fatKg - base.fatKg), span = daysBetween(base.date, last.date);
  const key = goalBase(), g = GOALS[goalKey()];
  const up = x => x > 0.2, down = x => x < -0.2;
  let lv, t, a;
  if (key === 'cut') {
    if (down(df) && dm >= -0.3) { lv = 'good'; t = '지방 위주로 빠지고 있어요'; a = '근육은 지키면서 감량 중이에요. 지금 방식을 유지하세요.'; }
    else if (down(df)) { lv = 'warn'; t = '지방과 함께 근육도 빠지고 있어요'; a = `단백질을 체중 1kg당 ${g.p}g 이상으로, 근력운동 세트 수는 줄이지 말고, 감량 속도를 주 0.5% 쪽으로 늦추세요.`; }
    else { lv = 'warn'; t = '체지방이 줄지 않고 있어요'; a = '하루 150–250kcal 줄이거나 걷기 같은 활동량을 늘리세요. 식단 기록 누락도 확인해 보세요.'; }
  } else if (key === 'recomp') {
    if (up(dm) && down(df)) { lv = 'good'; t = '체형이 바뀌고 있어요'; a = '근육은 늘고 지방은 줄었어요. 지금 방식을 유지하세요.'; }
    else if (dm < -0.3) { lv = 'warn'; t = '근육이 줄고 있어요'; a = `단백질 ${g.p}g/kg과 부위당 주 10세트 이상을 지키고, 칼로리를 너무 낮추지 마세요.`; }
    else if (df > 0.5) { lv = 'warn'; t = '체지방이 늘고 있어요'; a = '체형 바꾸기는 평소 먹던 칼로리 근처가 기준이에요. 하루 100–200kcal 줄이세요.'; }
    else { lv = 'info'; t = '아직 뚜렷한 변화는 없어요'; a = '체형 바꾸기는 몇 달 단위로 천천히 보여요. 같은 조건(아침 공복)에서 3–4주 간격으로 재세요. 3개월 넘게 그대로면 "살 빼기"나 "천천히 증량"으로 방향을 정하는 게 빠를 수 있어요.'; }
  } else if (key === 'keep') {
    if (dm < -0.3) { lv = 'warn'; t = '근육이 줄고 있어요'; a = '운동 빈도·볼륨과 단백질(1.6g/kg 이상)을 점검하세요.'; }
    else if (df > 0.5) { lv = 'warn'; t = '체지방이 늘고 있어요'; a = '하루 100–200kcal 줄이세요.'; }
    else { lv = 'good'; t = '잘 유지하고 있어요'; a = up(dm) ? '근육은 조금 늘었어요.' : '큰 변화 없이 유지 중이에요.'; }
  } else { // leanbulk / bulk
    const ratio = key === 'leanbulk' ? 1 : 2; // fat gained per kg of muscle that still counts as on track
    if (up(dm) && df <= Math.max(dm * ratio, 0.3)) { lv = 'good'; t = key === 'leanbulk' ? '근육 위주로 늘고 있어요' : '근육이 잘 늘고 있어요'; a = '지금 방식을 유지하세요.'; }
    else if (up(dm)) { lv = 'warn'; t = '근육보다 지방이 더 빨리 늘어요'; a = `${key === 'leanbulk' ? '천천히 증량 기준으론 지방 증가가 커요. ' : ''}하루 100–200kcal 줄여 증량 속도를 낮추세요.`; }
    else if (up(df)) { lv = 'warn'; t = '근육 변화 없이 지방만 늘고 있어요'; a = '칼로리보다 운동 쪽을 먼저 보세요 — 부위당 주 10세트, 점진적 과부하, 단백질 1.6g/kg 이상. 그다음 하루 100kcal 줄이세요.'; }
    else { lv = 'info'; t = '아직 늘지 않았어요'; a = '하루 150–250kcal 더 드시고, 2–4주 뒤 다시 재보세요.'; }
  }
  return { lv, t, a, dm, df, span, base, last };
}
function weightCardHtml() {
  const ws = weightSeries(); if (!ws.length) return '';
  const wt = weightTrend(), v = wt && wt.pct != null ? weightVerdict(wt.pct) : null;
  const pts = ws.filter(x => x.date >= addDays(today(), -90)).map(x => ({ date: x.date, y: x.w, tip: `${shortDate(x.date)} · ${trimNum(x.w)}kg` }));
  return `<div class="sec-h"><h2>체중</h2><span class="aside">목표: ${goal().l}</span></div>
    <div class="tiles">
      <div class="tile"><div class="k">최근 체중</div><div class="v">${trimNum(ws[ws.length - 1].w)}<small>kg</small></div><div class="d muted">${shortDate(ws[ws.length - 1].date)}</div></div>
      <div class="tile"><div class="k">7일 평균 변화</div><div class="v">${wt && wt.d != null ? `${wt.d > 0 ? '+' : ''}${r1(wt.d)}` : '–'}<small>kg/주</small></div><div class="d muted">${wt && wt.pct != null ? `${wt.pct > 0 ? '+' : ''}${r1(wt.pct)}%` : '2주 기록 필요'}</div></div>
    </div>
    ${v ? `<section class="card" style="margin-top:10px"><span class="status ${v.lv}">${ICON[v.lv]} ${esc(v.t)}</span>${v.a ? `<div style="margin-top:4px;font-size: 14px">${esc(v.a)}</div>` : ''}
      <div class="note">하루 체중은 수분·식사로 1kg 넘게 흔들려서 7일 평균끼리 비교해요. 속도 기준: ${esc(goal().src)}${goalKey() === 'leanbulk' ? ' 권장 범위의 아래쪽(살이 덜 붙게 잡은 보수적 기준)' : ''}.</div></section>` : ''}
    ${pts.length >= 2 ? `<section class="card" style="margin-top:10px"><h3>체중 추이 <span class="small muted" style="font-weight:600">아침 체중·인바디</span></h3>${lineChart(pts, { color: 'var(--m-chest)', aria: '체중 추이' })}</section>` : `<div class="note">운동 탭 컨디션 체크에 아침 체중을 적으면 추이가 쌓여요.</div>`}`;
}

/* ---------- InBody: every number on the sheet (optional beyond the first four) ---------- */
const IB_EXTRA = [
  ['water', '체수분', 'L', 10, 80], ['protein', '단백질', 'kg', 3, 25], ['mineral', '무기질', 'kg', 1, 8],
  ['bmr', '기초대사량', 'kcal', 800, 3500], ['vfl', '내장지방레벨', '', 1, 25], ['whr', '복부지방률', '', 0.6, 1.2],
  ['ecw', '세포외수분비', '', 0.3, 0.45], ['pa', '위상각', '°', 2, 12], ['score', '인바디점수', '점', 30, 100],
];
const IB_SEG = [['segRA', '오른팔'], ['segLA', '왼팔'], ['segTR', '몸통'], ['segRL', '오른다리'], ['segLL', '왼다리']];

/* read the numbers off an InBody result-sheet photo (Korean or English), on the phone itself */
/* InBody result-sheet reader.
   OCR on phone photos garbles labels and drops decimal points, so every field collects several candidates
   and the sheet's own arithmetic picks the right ones:
     weight = body water + protein + minerals + body fat,  weight = fat-free mass + body fat,
     PBF = body fat / weight,  skeletal muscle ≈ 50–62% of fat-free mass.
   Fields that could not be cross-checked come back in r.unsure so the screen can ask the user to look. */
function parseInbody(text) {
  const T = text.replace(/[|]/g, ' ').replace(/(\d)\s*[.·,]\s*(\d)/g, '$1.$2');
  const lines = T.split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // numbers only — a long run of digits is chart noise, not a value
  const numsIn = l => (l.replace(/\([^)]*\)?/g, ' ').match(/(?<![\d.])\d{1,4}(?:\.\d{1,3})?(?![\d])/g) || []).map(x => ({ v: +x, dec: x.includes('.') }));
  // a number whose decimal point was lost (475 → 4.75, 824 → 82.4) is rescued by the field's range
  const fit = (n, lo, hi) => { for (const d of [1, 10, 100]) { const v = n.v / d; if (v >= lo && v <= hi && (d === 1 || !n.dec)) return Math.round(v * 100) / 100; } return null; };
  const cands = (re, lo, hi, avoid, first, src) => {
    const out = [];
    for (const l of src || lines) {
      if (!re.test(l) || (avoid && avoid.test(l))) continue;
      const after = l.split(re).slice(1).join(' ');
      for (const n of numsIn(after)) { const v = fit(n, lo, hi); if (v != null) { out.push({ v, dec: n.dec || v !== n.v }); if (first) break; } }
    }
    return out;
  };
  const vals = list => [...new Set(list.map(x => x.v))];
  const best = list => { if (!list.length) return null; const c = {}; for (const x of list) c[x.v] = (c[x.v] || 0) + (x.dec ? 2 : 1); return +Object.entries(c).sort((p, q) => q[1] - p[1])[0][0]; };
  const near = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= tol;

  const Wc = cands(/체\s*중(?!\s*조\s*절)|weight(?! control)/i, 30, 250, /적\s*정|조\s*절|target|control|표\s*준|소\s*비/i);
  const waterC = cands(/체\s*수\s*분|total body water/i, 15, 90, /세\s*포|ECW|비\b/i, true);
  const protC = cands(/단\s*백\s*질|protein/i, 3, 30, null, true).filter(x => x.dec);
  const minC = cands(/[무루]\s*기\s*질|mineral/i, 2, 8, null, true);
  const fatC = [...cands(/체\s*지\s*방\s*량|body fat mass/i, 1, 120), ...cands(/체\s*지\s*방(?!\s*[률율량])\s*\(?\s*k?g?/i, 1, 120, /분\s*석|레\s*벨|률|율/i)];
  const ffmC = cands(/제\s*지\s*방\s*량|fat free mass|lean body mass/i, 15, 150);
  // 골격근량 is often misread (글격근람, 끌격근량…) because it sits next to a bar chart
  const muRe = /[골글끌]\s*[격걱]\s*[근군]\s*[량람랑]|skeletal muscle mass|\bSMM\b/i;
  // the history block repeats the label with the oldest value first, so it is read separately below
  const hiIdx = lines.findIndex(l => /신\s*체\s*변\s*화|composition history/i.test(l));
  const muC = cands(muRe, 8, 80, null, false, hiIdx < 0 ? lines : lines.slice(0, hiIdx)).filter(x => x.dec);
  const pctC = cands(/체\s*지\s*방\s*률|percent body fat|\bPBF\b/i, 2, 65);
  // body-composition-history block at the bottom: latest weight / SMM / PBF are the last decimals on each row
  const hi = lines.findIndex(l => /신\s*체\s*변\s*화|composition history/i.test(l));
  const hist = hi < 0 ? [] : lines.slice(hi + 1, hi + 14).map(l => numsIn(l).filter(n => n.dec).map(n => n.v)).filter(a => a.length >= 2).map(a => a[a.length - 1]);
  const unsure = [];

  const water = best(waterC), prot = best(protC), mineral = best(minC);
  let W = null, Fk = null;
  const sum4 = f => water != null && prot != null && mineral != null ? water + prot + mineral + f : null;
  const Ws = vals(Wc.filter(x => x.dec)), Fs = vals(fatC.filter(x => x.dec)).filter(f => f < 100), FFs = vals(ffmC.filter(x => x.dec));
  const pctPrinted = [...vals(pctC.filter(x => x.dec)), ...hist];
  // 1) a weight and a fat value that satisfy the composition identity
  let bestErr = 9;
  for (const w of Ws) for (const f of Fs) {
    if (f >= w) continue;
    // printed weight + printed fat + printed % body fat agreeing is the strongest check (protein / water lines often lose a digit)
    // minerals unreadable: what's left after water + protein + fat must look like minerals (2.5–6.5 kg)
    const rest = mineral == null && water != null && prot != null ? w - water - prot - f : null;
    const errs = [pctPrinted.some(p => near(p, f / w * 100, 0.4)) ? 0 : null, sum4(f) != null ? Math.abs(w - sum4(f)) : null, rest != null && rest >= 2.5 && rest <= 6.5 ? 0.9 : null, ...FFs.map(ff => Math.abs(w - (ff + f)))].filter(x => x != null);
    if (!errs.length) continue;
    const e = Math.min(...errs);
    if (e < bestErr && e <= 1.0) { bestErr = e; W = w; Fk = f; }
  }
  const wPrinted = W != null;
  // 2) weight from the identity itself when no printed weight agrees
  if (W == null) {
    // try fat values that the fat-free mass also agrees with first
    // (fat-free mass + fat equals that same sum for ANY fat value, so it can't confirm the fat — only the printed % body fat can)
    for (const f of Fs) {
      const s4 = sum4(f) != null ? sum4(f) : FFs.length ? FFs[0] + f : null;
      if (s4 == null || s4 <= 30 || s4 >= 250) continue;
      if (pctPrinted.some(p => near(p, f / s4 * 100, 0.6))) { W = Math.round(s4 * 10) / 10; Fk = f; break; }
    }
  }
  if (W == null) { W = best(Wc.filter(x => x.dec)); if (W != null) unsure.push('weight'); }
  if (Fk == null && W != null) {
    // a printed fat value that matches the printed % body fat
    const fp = Fs.find(f => pctPrinted.some(p => near(p, f / W * 100, 0.4))); if (fp != null) { Fk = fp; var fpPrinted = true; }
  }
  if (Fk == null && W != null) {
    // fat from the printed % body fat of the main table (one number, no chain of other readings), else the identity
    const pp = best(pctC.filter(x => x.dec && x.v >= 3 && x.v <= 60));
    if (pp != null) { Fk = Math.round(W * pp / 100 * 10) / 10; unsure.push('fatKg'); }
    else if (water != null && prot != null && mineral != null) { const f = W - water - prot - mineral; if (f > 1 && f < W * 0.7) { Fk = Math.round(f * 10) / 10; unsure.push('fatKg'); } }
    if (Fk == null && FFs.length) { const f = W - FFs[0]; if (f > 1 && f < W * 0.7) Fk = Math.round(f * 10) / 10; }
    if (Fk == null) { const f = best(fatC.filter(x => x.dec && x.v < W * 0.7)); if (f != null) { Fk = f; unsure.push('fatKg'); } }
  }
  // % body fat: printed value if it agrees with fat/weight, otherwise the calculation
  let Fp = null;
  if (Fk != null && W) {
    const calc = Fk / W * 100, printed = pctPrinted.find(p => near(p, calc, 0.6));
    Fp = printed != null ? printed : Math.round(calc * 10) / 10;
    fpPrinted = fpPrinted || printed != null;
  } else { Fp = best(pctC); if (Fp != null) unsure.push('fatPct'); }
  // skeletal muscle: must sit inside 45–65% of fat-free mass
  let Mu = null;
  const ffm = W != null && Fk != null ? W - Fk : null;
  const okMu = m => ffm ? m >= ffm * 0.45 && m <= ffm * 0.66 : W ? m >= W * 0.25 && m <= W * 0.62 : true;
  const muAll = [...muC.filter(x => okMu(x.v)), ...hist.filter(okMu).map(v => ({ v, dec: true }))];
  Mu = best(muAll);
  // the first digit is often eaten by the bar next to it (40.8 → 10.8): try the other first digits and
  // keep the repair only when exactly one fits the fat-free-mass range
  if (Mu == null && ffm) {
    const fixes = new Set();
    for (const x of muC) { const t = x.v.toFixed(1); if (t.length < 4) continue; for (let d = 1; d <= 9; d++) { const v = +(d + t.slice(1)); if (okMu(v)) fixes.add(v); } }
    if (fixes.size === 1) { Mu = [...fixes][0]; unsure.push('muscle'); var muFixed = true; }
  }
  if (Mu == null) { const m = best(muC); if (m != null) { Mu = m; unsure.push('muscle'); } }
  if (Mu != null && !muC.some(x => x.v === Mu) && !ffm) unsure.push('muscle');

  const r = { weight: W, muscle: Mu, fatKg: Fk, fatPct: Fp, unsure, muFixed: typeof muFixed !== 'undefined', wPrinted, fpPrinted: typeof fpPrinted !== 'undefined' && fpPrinted };
  // a protein / water / mineral value that lost a digit (14.0 → 4) is put back from the confirmed sum
  let pr = prot;
  if (W != null && Fk != null && (wPrinted || r.fpPrinted) && water != null && mineral != null) { const p = Math.round((W - water - mineral - Fk) * 100) / 100; if (p >= 3 && p <= 30 && (pr == null || Math.abs(pr - p) > 0.3)) { const read = protC.find(x => Math.abs(x.v - p) <= 0.3); pr = read ? read.v : Math.round(p * 10) / 10; } }
  if (water != null) r.water = water; if (pr != null) r.protein = pr; if (mineral != null) r.mineral = mineral;
  const X = {
    bmr: [/기\s*초\s*대\s*사\s*량|basal metabolic/i], vfl: [/내\s*장\s*지\s*방\s*레\s*벨|visceral fat level/i], whr: [/복\s*부\s*지\s*방\s*률|허\s*리\s*엉\s*덩\s*이|waist.?hip/i],
    ecw: [/세\s*포\s*외\s*수\s*분\s*비|ECW\s*\/?\s*TBW|ECW ratio/i], pa: [/위\s*상\s*각|phase angle/i], score: [/인\s*바\s*디\s*점\s*수|inbody score/i],
  };
  // visceral fat level: the value sits under the label, next to a "낮음 10 높음" scale whose 10 is not the reading
  const vi = lines.findIndex(l => /내\s*장\s*지\s*방\s*레\s*벨|visceral fat level/i.test(l));
  if (vi >= 0) {
    const pool = lines.slice(vi, vi + 3).join(' ').replace(/\([^)]*\)/g, ' ').match(/(?<![\d.])\d{1,2}(?![\d.])/g) || [];
    const ints = pool.map(Number).filter(n => n >= 1 && n <= 30), other = ints.filter(n => n !== 10);
    if (other.length) r.vfl = other[0]; else if (ints.filter(n => n === 10).length >= 2) r.vfl = 10;
  }
  for (const [k, , , lo, hiV] of IB_EXTRA) { if (!X[k] || r[k] != null || k === 'vfl') continue; const v = best(cands(X[k][0], lo, hiV, X[k][1], true)); if (v != null) r[k] = v; }
  // inbody score sits on the line below its label on most sheets
  if (r.score == null) { const i = lines.findIndex(l => /인\s*바\s*디\s*점\s*수|inbody score/i.test(l)); if (i >= 0) for (const l of lines.slice(i, i + 3)) { const m = l.match(/\b(\d{2,3})\s*\/?\s*100/); if (m && +m[1] <= 100) { r.score = +m[1]; break; } } }
  // basal metabolic rate cross-check (Katch-McArdle-like: InBody uses 370 + 21.6 × FFM)
  if (r.bmr != null && ffm && Math.abs(r.bmr - (370 + 21.6 * ffm)) > 120) delete r.bmr;
  for (const dm of T.matchAll(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g)) {
    const y = +dm[1], mo = +dm[2], d = +dm[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2000) { r.date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; break; }
  }
  if (r.date && r.date > today()) delete r.date;
  return r;
}

/* ---------- InBody: read each field by its row, then choose numbers that agree ---------- */
const IB_FIELDS = {
  weight: { re: /체\s*중/, skip: /조절|변화|history/i, notAfter: /정$/ },
  water: { re: /체\s*수\s*분/, skip: /세포|비/ },
  protein: { re: /단\s*백\s*질/ },
  mineral: { re: /[무루]\s*기\s*질/ },
  fatT: { re: /체\s*지\s*방(?![량랑향률율를클레])/, skip: /분석|레벨|부위|조절|률|율/ },
  fatB: { re: /체\s*지\s*[방바]\s*[량랑향]/ },
  pbf: { re: /체\s*지\s*방\s*[률율를클]/, skip: /복부/ },
  smm: { re: /[골글끌]?\s*[격걱]\s*[근군]\s*[량람랑]/, skip: /분석/ },
  ffm: { re: /제\s*지\s*방\s*량/ },
};
async function readFields(worker, canvas, data) {
  const out = {};
  try {
    const lines = (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(p => p.lines || []));
    const hist = lines.find(l => /신체변화|history/i.test((l.text || '').replace(/\s/g, ''))), histY = hist ? hist.bbox.y0 : Infinity;
    await worker.setParameters({ tessedit_char_whitelist: '0123456789.', tessedit_pageseg_mode: '7' });
    for (const ln of lines) {
      if (ln.bbox.y0 >= histY) continue;
      const ws = (ln.words || []).slice().sort((a, b) => a.bbox.x0 - b.bbox.x0);
      // compact text with a map back to words (Korean comes back one syllable per word)
      let txt = '', at = []; ws.forEach((w, wi) => { const t = (w.text || '').replace(/\s/g, ''); for (const ch of t) { txt += ch; at.push(wi); } });
      for (const [key, F] of Object.entries(IB_FIELDS)) {
        if (F.skip && F.skip.test(txt)) continue;
        const re = new RegExp(F.re.source.replace(/\\s\*/g, ''), 'g'); let m;
        while ((m = re.exec(txt))) {
          if (F.notAfter && F.notAfter.test(txt.slice(0, m.index))) continue;
          const w0 = ws[at[m.index]], w1 = ws[at[m.index + m[0].length - 1]];
          const h = Math.max(...ws.slice(at[m.index], at[m.index + m[0].length - 1] + 1).map(w => w.bbox.y1 - w.bbox.y0)), y0 = Math.min(w0.bbox.y0, w1.bbox.y0);
          // the number the first reading saw after the label ("40." "5", "81.6") — crop just that, widened a little to the
          // left where a digit touching the bar gets lost; the bar itself confuses a digits-only read
          const li = at[m.index + m[0].length - 1];
          // the number must come before any other Korean word ("체수분, 단백질, 무기질 … 합하면 체중 81.6" is a sentence, not a row)
          let k0 = -1; for (let q = li + 1; q < ws.length && ws[q].bbox.x0 - w1.bbox.x1 < h * 30; q++) { if (/[가-힣]/.test(ws[q].text)) break; if (/\d/.test(ws[q].text) && !/^\(/.test(ws[q].text)) { k0 = q; break; } }
          let cx0, cx1, cy0, cy1;
          if (k0 >= 0) {
            let k1 = k0; while (k1 + 1 < ws.length && /^[\d.,]+$/.test(ws[k1 + 1].text) && ws[k1 + 1].bbox.x0 - ws[k1].bbox.x1 < h * 1.2) k1++;
            const b = ws.slice(k0, k1 + 1), nh = Math.max(...b.map(w => w.bbox.y1 - w.bbox.y0));
            var first = (b.map(w => w.text).join('').replace(/,/g, '.').match(key === 'mineral' ? /\d{1,2}\.\d{1,2}/ : /\d{1,3}\.\d/) || [])[0];
            if (first) (out[key] = out[key] || []).push(+first);
            cx0 = Math.max(0, b[0].bbox.x0 - nh * 0.9); cx1 = Math.min(canvas.width, b[b.length - 1].bbox.x1 + nh * 0.4);
            cy0 = Math.max(0, Math.min(...b.map(w => w.bbox.y0)) - nh * 0.35); cy1 = Math.min(canvas.height, Math.max(...b.map(w => w.bbox.y1)) + nh * 0.35);
          } else continue;
          const S = 3, c = document.createElement('canvas'); c.width = Math.round((cx1 - cx0) * S); c.height = Math.round((cy1 - cy0) * S);
          if (c.width < 30 || c.height < 12) continue;
          c.getContext('2d').drawImage(canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, 0, 0, c.width, c.height);
          for (const img of [c, binarize(c)]) {
            const { data: d } = await worker.recognize(img);
            // the value is the first decimal after the label (the range in brackets and the bar come after it)
            // minerals print two decimals (4.85), everything else one (81.6)
            const n = (d.text.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2').match(key === 'mineral' ? /\d{1,2}\.\d{1,2}(?!\d)/ : /\d{1,3}\.\d(?!\d)/) || [])[0];
            // a stray mark left of the number reads as an extra digit (181.6 for 81.6): trust the first reading's digits then
            if (n) (out[key] = out[key] || []).push(first && n !== first && n.endsWith(first) ? +first : +n);
          }
        }
      }
    }
    // skeletal muscle: the label reads as noise ("고 겨 그 량") and its number sits at the end of the black bar, so the first
    // reading never sees it. Find the bar's scale instead (70 80 90 100 110 120 …, only the muscle row counts by tens)
    // and read the strip under it, down to the next row's scale.
    const ints = l => (l.words || []).map(w => +w.text).filter(n => Number.isInteger(n) && n >= 40 && n <= 600);
    const mi = lines.findIndex(l => l.bbox.y0 < histY && [80, 90, 110, 120, 130, 140, 150, 160, 170].filter(n => ints(l).includes(n)).length >= 3 && !ints(l).some(n => [85, 115, 145, 220, 280, 340].includes(n)));
    if (mi >= 0) {
      // crop by the scale's own numbers, not the line box (that box often spans the weight and fat rows too):
      // the bar and its number sit just under the scale, between its first and last tick
      const tk = (lines[mi].words || []).filter(w => /^\d{2,3}$/.test(w.text) && +w.text >= 60 && +w.text <= 180), th = Math.max(...tk.map(w => w.bbox.y1 - w.bbox.y0));
      const ty = tk.map(w => w.bbox.y1).sort((x, y) => x - y)[tk.length >> 1];
      const cy0 = Math.max(0, ty - th * 0.2), cy1 = Math.min(canvas.height, ty + th * 3.2), cx0 = Math.max(0, Math.min(...tk.map(w => w.bbox.x0)) - th), cx1 = Math.min(canvas.width, Math.max(...tk.map(w => w.bbox.x1)) + th * 2);
      const S = Math.min(4, 2400 / (cx1 - cx0)), c = document.createElement('canvas'); c.width = Math.round((cx1 - cx0) * S); c.height = Math.round((cy1 - cy0) * S);
      c.getContext('2d').drawImage(canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, 0, 0, c.width, c.height);
      await worker.setParameters({ tessedit_char_whitelist: '0123456789.', tessedit_pageseg_mode: '7' });
      for (const img of [c, binarize(c)]) {
        const { data: d } = await worker.recognize(img);
        // the scale is whole numbers; the reading is the one number with a decimal
        for (const n of d.text.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2').match(/\d+\.\d(?!\d)/g) || []) { const v = +n.slice(-4); if (v >= 8 && v <= 80) (out.smm = out.smm || []).push(v); } // the bar reads as extra digits in front
      }
    }
    // still nothing: the muscle row is the one line between the weight row and the fat row of the muscle-fat chart;
    // its label and scale can both come back as noise ("Sn ose … 4]. 8"), so take the number-looking words in it,
    // fix the usual look-alikes (] | l I → 1, O → 0) and re-read that box digits-only
    if (!out.smm) {
      const ma = lines.findIndex(l => /muscle-?fat|근육.?지방|골격근.*분석/i.test((l.text || '').replace(/\s/g, '')));
      const rowOf = (re, from) => lines.findIndex((l, i) => i > from && re.test((l.text || '').replace(/\s/g, '')));
      const fi = ma >= 0 ? rowOf(/체지[방바][량랑향]/, ma) : -1;
      if (ma >= 0 && fi > ma + 1) {
        for (const ln of lines.slice(ma + 2, fi).reverse()) { // the line just above the fat row first
          const ws = (ln.words || []).slice().sort((x, y) => x.bbox.x0 - y.bbox.x0);
          const fix = t => t.replace(/[\]|lI!\[]/g, '1').replace(/[Oo]/g, '0');
          let hit = null;
          for (let i = 0; i < ws.length && !hit; i++) {
            if (!/^\d/.test(ws[i].text)) continue;
            let j = i, t = fix(ws[i].text); while (j + 1 < ws.length && /^[\d.,\]|lI!]+$/.test(ws[j + 1].text) && t.length < 6) t += fix(ws[++j].text);
            const m = t.replace(/,/g, '.').replace(/\.+/g, '.').match(/^(\d{2})\.?(\d)$/);
            if (m) hit = { v: +(m[1] + '.' + m[2]), b: ws.slice(i, j + 1) };
          }
          if (!hit || hit.v < 10 || hit.v > 70) continue;
          (out.smm = out.smm || []).push(hit.v);
          const nh = Math.max(...hit.b.map(w => w.bbox.y1 - w.bbox.y0));
          const cx0 = Math.max(0, hit.b[0].bbox.x0 - nh * 0.9), cx1 = Math.min(canvas.width, hit.b[hit.b.length - 1].bbox.x1 + nh * 0.4);
          const cy0 = Math.max(0, Math.min(...hit.b.map(w => w.bbox.y0)) - nh * 0.35), cy1 = Math.min(canvas.height, Math.max(...hit.b.map(w => w.bbox.y1)) + nh * 0.35);
          const c = document.createElement('canvas'); c.width = Math.round((cx1 - cx0) * 3); c.height = Math.round((cy1 - cy0) * 3);
          if (c.width >= 30 && c.height >= 12) {
            c.getContext('2d').drawImage(canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, 0, 0, c.width, c.height);
            await worker.setParameters({ tessedit_char_whitelist: '0123456789.', tessedit_pageseg_mode: '7' });
            for (const img of [c, binarize(c)]) { const { data: d } = await worker.recognize(img); const n = (d.text.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2').match(/\d{2}\.\d(?!\d)/) || [])[0]; if (n && +n >= 10 && +n <= 70) out.smm.push(+n); }
          }
          break;
        }
      }
    }
    await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });
  } catch (e) {}
  return out;
}
function solveInbody(Z, base) {
  const cnt = arr => { const c = new Map(); for (const v of arr || []) c.set(v, (c.get(v) || 0) + 1); return c; };
  const add = (arr, v) => v != null ? [...(arr || []), v] : arr || [];
  const W = cnt(add(Z.weight, base.wPrinted ? base.weight : null)), F = cnt([...(Z.fatT || []), ...(Z.fatB || []), ...(base.fatKg != null && !base.unsure.includes('fatKg') ? [base.fatKg] : [])]);
  const P = cnt(add(Z.pbf, base.fpPrinted ? base.fatPct : null)), Wa = cnt(add(Z.water, base.water)), Pr = cnt(add(Z.protein, base.protein)), Mi = cnt(add(Z.mineral, base.mineral)), FF = cnt(Z.ffm);
  const top = (m, lo, hi) => [...m.entries()].filter(([v]) => v >= lo && v <= hi).sort((a, b) => b[1] - a[1]).slice(0, 6);
  let best = { score: -1 };
  const ws = top(W, 25, 250), fs = top(F, 1, 120), ps = top(P, 2, 65), was = top(Wa, 10, 100), prs = top(Pr, 3, 30), mis = top(Mi, 2.3, 8), ffs = top(FF, 15, 150);
  // a fat reading under 10 may have lost its first digit (1.3 for 11.3): offer 11.3 / 21.3 as well
  for (const [v, c] of fs.slice()) if (v < 10) for (const add of [10, 20, 30]) if (!fs.some(([x]) => x === Math.round((v + add) * 10) / 10)) fs.push([Math.round((v + add) * 10) / 10, c]);
  const firm = was.length && prs.length && mis.length && was[0][1] >= 2 && prs[0][1] >= 2 && mis[0][1] >= 2;
  for (const [w, cw] of ws.length ? ws : [[null, 0]]) {
    const fl = fs.slice();
    // fat from the sum, only with a read weight and water / protein / minerals each read at least twice;
    // it counts as read if a fat reading is the same number missing its first digit (1.3 for 11.3)
    if (w != null && firm) { const fd = Math.round((w - was[0][0] - prs[0][0] - mis[0][0]) * 10) / 10; if (fd > 1 && fd < w * 0.6 && !fl.some(([v]) => v === fd)) fl.push([fd, fs.some(([v]) => String(fd).endsWith(String(v))) ? 1 : 0, true]); }
    for (const [f, cf, derived] of fl.length ? fl : [[null, 0]]) {
      if (w != null && f != null && (f >= w * 0.7 || f < w * 0.03)) continue; // body fat under 3% isn't a real reading
      let s = cw + cf, pct = null, sum = false, ffmOk = false;
      if (w != null && f != null) {
        const p = ps.find(([v]) => Math.abs(v - f / w * 100) <= 0.3); if (p) { s += 6 + p[1]; pct = p[0]; }
        let bs = -1; for (const [a, ca] of was) for (const [b, cb] of prs) for (const [c, cc] of mis) if (Math.abs(w - (a + b + c + f)) <= 0.25 && ca + cb + cc > bs) { bs = ca + cb + cc; sum = [a, b, c]; }
        if (sum) s += (derived ? 3 : 6) + bs;
        if (ffs.some(([v]) => Math.abs(w - f - v) <= 0.25)) { ffmOk = true; s += 3; }
      }
      if (s > best.score) best = { score: s, w, f, pct, sum, ffmOk, derived };
    }
  }
  const { w, f } = best, ok = w != null && f != null && (best.pct != null || best.ffmOk || (best.sum && !best.derived));
  const r = { weight: w, fatKg: f, unsure: [], ok, fit: best.score };
  r.fatPct = best.pct != null ? best.pct : w && f ? Math.round(f / w * 1000) / 10 : (ps[0] || [])[0] ?? null;
  if (best.sum) [r.water, r.protein, r.mineral] = best.sum;
  else {
    // without the sum, body water is ~73% of fat-free mass and protein ~20%: a number outside that is another row's (81.6 = weight)
    const lean = w != null && f != null ? w - f : ffs.length ? ffs[0][0] : null, fits = (v, lo, hi) => lean != null && v >= lean * lo && v <= lean * hi;
    r.water = (was.find(([v]) => fits(v, 0.66, 0.8)) || [])[0]; r.protein = lean == null ? (prs[0] || [])[0] : (prs.find(([v]) => fits(v, 0.15, 0.25)) || [])[0]; r.mineral = (mis[0] || [])[0];
  }
  // skeletal muscle: inside 45–66% of fat-free mass, the reading seen most often (history row as a tie-breaker)
  const ffm = w != null && f != null ? w - f : ffs.length ? ffs[0][0] : null;
  const inR = v => !ffm || (v >= ffm * 0.45 && v <= ffm * 0.66);
  // the muscle strip can run into the fat row below: a number that is a fat reading isn't the muscle
  const fatSeen = new Set([...F.keys(), f]), smm = (Z.smm || []).filter(v => !fatSeen.has(v));
  let mus = top(cnt([...smm, ...(base.muscle != null ? [base.muscle] : [])]), 8, 80).filter(([v]) => inR(v)), muGuess = false;
  // the first digit sits against the bar and gets lost (40.8 → 10.8): if exactly one first digit fits the fat-free mass, use it
  if (!mus.length && ffm) { const alt = new Set(); for (const v of smm) { const t = v.toFixed(1); for (let d = 1; d <= 9; d++) { const x = +(d + t.slice(1)); if (inR(x)) alt.add(x); } } if (alt.size === 1) { mus = [[[...alt][0], 1]]; muGuess = true; } }
  // nothing to check it against (weight and fat unread): leave it empty rather than guess
  r.muscle = mus.length && ffm ? mus[0][0] : null;
  if (!ok) { if (w != null) r.unsure.push('weight'); if (f != null) r.unsure.push('fatKg'); if (r.fatPct != null) r.unsure.push('fatPct'); }
  if (r.muscle != null && (mus[0][1] < 2 || !ok || muGuess)) r.unsure.push('muscle');
  for (const k of ['water', 'protein', 'mineral']) if (r[k] == null) delete r[k];
  return r;
}
/* an inbody field's value and look, kept across redraws */
function ibVal(id) { const v = (state.ibForm || {})[id]; if (v == null || v === '') return ''; return `value="${esc(String(v))}" class="ocrfill${(state.ibUnsure || {})[id] ? ' ocrunsure' : ''}"`; }
let tessLoading = null;
function loadTess() {
  if (window.Tesseract) return Promise.resolve();
  if (tessLoading) return tessLoading;
  return (tessLoading = new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'tess/tesseract.min.js'; s.onload = ok; s.onerror = () => { tessLoading = null; bad(new Error('load')); }; document.head.appendChild(s); }));
}
/* find a label word in the first reading, cut out its row to the right (where the bar chart ends in the number),
   enlarge it and read digits only */
async function zoomRow(worker, canvas, data, labelRe, inHistory) {
  try {
    // Korean comes back one syllable per "word", so match whole lines and take the label's own words
    const lines = (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(p => p.lines || []));
    const hist = lines.find(l => /신체변화|history/i.test((l.text || '').replace(/\s/g, '')));
    const histY = hist ? hist.bbox.y0 : Infinity;
    const out = [];
    for (const ln of lines) {
      const t = (ln.text || '').replace(/\s/g, '');
      if (!labelRe.test(t) || /분석|지방|analysis/i.test(t)) continue;
      // main table rows sit above the history block; the history row's latest value is its right-most number
      const isHist = ln.bbox.y0 >= histY || (histY === Infinity && ln === lines.filter(l => labelRe.test((l.text || '').replace(/\s/g, ''))).slice(-1)[0] && lines.indexOf(ln) > lines.length * 0.7);
      if (!!inHistory !== isHist) continue;
      const ws = (ln.words || []).slice().sort((a, b) => a.bbox.x0 - b.bbox.x0);
      let end = -1; for (let i = 0; i < ws.length; i++) if (/[근군량람랑]|muscle/i.test(ws[i].text)) end = i; else if (end >= 0 && /\d/.test(ws[i].text)) break;
      if (end < 0) continue;
      const lab = { x0: ws[0].bbox.x0, y0: Math.min(...ws.slice(0, end + 1).map(w => w.bbox.y0)), x1: ws[end].bbox.x1, y1: Math.max(...ws.slice(0, end + 1).map(w => w.bbox.y1)) };
      const h = lab.y1 - lab.y0, lw = Math.max(lab.x1 - lab.x0, h * 3);
      let cx0 = lab.x1, cx1 = inHistory ? canvas.width : Math.min(canvas.width, lab.x1 + lw * 5), cy0 = Math.max(0, lab.y0 - h * 0.5), cy1 = Math.min(canvas.height, lab.y1 + h * 0.5);
      // main row: the number the first reading found (e.g. "10.8") is boxed — re-read just that box, widened a little
      // to the left where a digit touching the bar gets lost
      const numW = !inHistory && ws.slice(end + 1).filter(w => /\d+\.\d/.test(w.text)).pop();
      if (numW) { const nh = numW.bbox.y1 - numW.bbox.y0; cx0 = Math.max(0, numW.bbox.x0 - nh * 0.9); cx1 = Math.min(canvas.width, numW.bbox.x1 + nh * 0.3); cy0 = Math.max(0, numW.bbox.y0 - nh * 0.35); cy1 = Math.min(canvas.height, numW.bbox.y1 + nh * 0.35); }
      const S = 3, c = document.createElement('canvas'); c.width = Math.round((cx1 - cx0) * S); c.height = Math.round((cy1 - cy0) * S);
      if (c.width < 20 || c.height < 10) continue;
      c.getContext('2d').drawImage(canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, 0, 0, c.width, c.height);
      await worker.setParameters({ tessedit_char_whitelist: '0123456789.', tessedit_pageseg_mode: '7' });
      for (const img of [c, binarize(c)]) {
        const { data: d } = await worker.recognize(img);
        const ns = (d.text.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2').match(/\d{1,3}\.\d/g) || []).map(Number);
        out.push(...(inHistory ? ns.slice(-1) : ns));
      }
      if (out.length) break;
    }
    return out;
  } catch (e) { return []; }
}
// black-and-white copy (Otsu threshold) for a second reading of hard photos
function binarize(src) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, hist = new Array(256).fill(0);
  for (let i = 0; i < p.length; i += 4) hist[p[i]]++;
  const n = c.width * c.height; let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  for (let i = 0; i < p.length; i += 4) { const v = p[i] > th ? 255 : 0; p[i] = p[i + 1] = p[i + 2] = v; }
  g.putImageData(d, 0, 0); return c;
}
// enlarge + grayscale + stretch contrast: Korean OCR on phone photos is much better after this
function ocrCanvas(img, target) {
  // phone cameras give 3000–4000px and very large text reads worse, so big photos are scaled down too
  const scale = Math.min(2.4, Math.max(0.3, (target || 2000) / img.width)), w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), p = d.data, hist = new Array(256).fill(0);
  for (let i = 0; i < p.length; i += 4) { const y = Math.round(p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114); p[i] = y; hist[y]++; }
  const n = w * h; let lo = 0, hi = 255, acc = 0;
  for (; lo < 255 && (acc += hist[lo]) < n * 0.01; lo++);
  acc = 0; for (; hi > 0 && (acc += hist[hi]) < n * 0.01; hi--);
  const k = 255 / Math.max(1, hi - lo);
  for (let i = 0; i < p.length; i += 4) { const v = Math.max(0, Math.min(255, (p[i] - lo) * k)); p[i] = p[i + 1] = p[i + 2] = v; }
  g.putImageData(d, 0, 0);
  return c;
}
async function ocrInbody(file) {
  // status and filled values live in state: coming back from the photo picker redraws the screen (syncs run on return),
  // and a status written into the old element would vanish — it looked frozen
  const t0 = Date.now();
  const myRun = state.ibRun = (state.ibRun || 0) + 1; // a newer photo, or saving, cancels this one
  const say = (t, cls) => { if (state.ibRun !== myRun) return; state.ibOcr = { msg: t, cls: cls || '' }; const st = $('#ib-ocr'); if (st) { st.className = 'ocrstat ' + (cls || ''); st.innerHTML = t; } };
  let ocrDone = false, zooming = false, worker = null;
  const tick = setInterval(() => { if (ocrDone) return clearInterval(tick);
    if (state.ibRun !== myRun || Date.now() - t0 > 180e3) { ocrDone = true; clearInterval(tick); try { worker && worker.terminate(); } catch (e) {} if (state.ibRun === myRun) say('3분 넘게 걸려서 멈췄어요. 결과지를 화면 가득 반듯하게 다시 찍거나, 숫자를 직접 입력해 주세요.', 'bad'); return; } const sec = Math.round((Date.now() - t0) / 1000), cur = (state.ibOcr || {}).msg || ''; if (/중…/.test(cur)) say(cur.replace(/ · \d+초.*$/, '') + ` · ${sec}초${sec > 90 ? ' — 오래 걸리면 직접 입력해도 돼요' : ''}`, 'busy'); }, 1000);
  // a new photo starts clean: numbers an earlier reading filled in would look like this one's
  const keepDate = (state.ibForm || {})['ib-date']; state.ibForm = keepDate ? { 'ib-date': keepDate } : {}; state.ibUnsure = {}; // the date typed before picking stays
  document.querySelectorAll('.ocrfill').forEach(el => { if (el.id !== 'ib-date') el.value = ''; el.classList.remove('ocrfill', 'ocrunsure'); });
  say('사진에서 숫자를 읽는 중… <span class="muted">처음 한 번은 글자 인식 데이터(약 8MB)를 받느라 30초쯤 걸려요</span>', 'busy');
  try {
    await loadTess();
    const url = URL.createObjectURL(file);
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    URL.revokeObjectURL(url);
    let canvas = ocrCanvas(img, 2000);
    // the engine itself should be ready within a minute; if not, say so instead of waiting the full limit
    const slow = setTimeout(() => { if (!ocrDone && state.ibRun === myRun && !zooming && !/%/.test((state.ibOcr || {}).msg || '')) { ocrDone = true; try { worker && worker.terminate(); } catch (e) {} say('글자 인식 엔진을 켜지 못했어요. 숫자는 직접 입력해 주세요.', 'bad'); } }, 60e3);
    worker = await Tesseract.createWorker(['kor', 'eng'], 1, {
      workerPath: 'tess/worker.min.js', corePath: 'tess/', langPath: 'tess',
      // the Android build unpacks *.traineddata.gz into plain *.traineddata, so the app asks for the plain file;
      // asking for .gz there finds nothing and the engine waits forever without an error
      gzip: !isNative,
      logger: m => { if (!ocrDone && !zooming && m.status === 'recognizing text') say(`사진에서 숫자를 읽는 중… ${Math.round(m.progress * 100)}%`, 'busy'); },
    });
    clearTimeout(slow);
    if (ocrDone) { try { await worker.terminate(); } catch (e) {} return; }
    // 1) read the whole sheet once to find where each label sits
    const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
    if (ocrDone) return;
    const text = data.text, base = parseInbody(text);
    // 2) for every number on the sheet, cut out its row next to the label and read digits only (much more accurate)
    zooming = true; say('숫자 줄을 하나씩 확대해서 읽는 중…', 'busy');
    let Z = await readFields(worker, canvas, data);
    // 3) pick the set of numbers that agrees with itself (weight = water + protein + minerals + fat, % fat = fat ÷ weight)
    let r = solveInbody(Z, base);
    if (!r.ok) {
      // phone photos read differently at another size — one more pass, keep whichever agrees better
      say('한 번 더 다른 크기로 읽는 중…', 'busy');
      const cv = ocrCanvas(img, img.width > 2000 ? 1600 : 2600), { data: d2 } = await worker.recognize(cv, {}, { text: true, blocks: true });
      const Z2 = await readFields(worker, cv, d2), merged = {}; for (const k of new Set([...Object.keys(Z), ...Object.keys(Z2)])) merged[k] = [...(Z[k] || []), ...(Z2[k] || [])];
      const r2 = solveInbody(merged, parseInbody(d2.text));
      if (r2.fit > r.fit) r = r2;
    }
    for (const k of ['bmr', 'vfl', 'date', 'whr', 'ecw', 'pa']) if (base[k] != null && r[k] == null) r[k] = base[k];
    window.__ocrZ = Z; window.__ocrLines = (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(p => p.lines || [])).map(l => (l.words || []).map(w => w.text).join('|'));
    window.__ocrText = text; // kept for troubleshooting a misread sheet
    if (ocrDone) return; // timed out or replaced meanwhile
    ocrDone = true;
    await worker.terminate();
    const fill = (id, v, unsure) => { if (v == null) return; state.ibForm[id.slice(1)] = v; state.ibUnsure[id.slice(1)] = !!unsure; const el = $(id); if (el) { el.value = v; el.classList.add('ocrfill'); el.classList.toggle('ocrunsure', !!unsure); } };
    fill('#ib-w', r.weight, r.unsure.includes('weight')); fill('#ib-m', r.muscle, r.unsure.includes('muscle')); fill('#ib-fk', r.fatKg, r.unsure.includes('fatKg')); fill('#ib-fp', r.fatPct, r.unsure.includes('fatPct'));
    if (r.date) fill('#ib-date', r.date);
    let extra = 0; for (const [k] of IB_EXTRA) if (r[k] != null) { fill('#ib-x-' + k, r[k]); extra++; }
    if (extra) { const dt = $('#ib-more'); if (dt) dt.open = true; }
    const got = ['weight', 'muscle', 'fatKg', 'fatPct'].filter(k => r[k] != null).length + extra;
    if (!got) say('숫자를 찾지 못했어요. 결과지 전체가 밝고 반듯하게 나오게 다시 찍거나, 직접 입력해 주세요.', 'bad');
    else {
      const NAME = { weight: '체중', muscle: '골격근량', fatKg: '체지방량', fatPct: '체지방률' }, un = r.unsure.filter(k => r[k] != null), miss = ['weight', 'muscle', 'fatKg', 'fatPct'].filter(k => r[k] == null);
      say(un.length || miss.length ? `읽었어요.${un.length ? ` <b class="warnc">${un.map(k => NAME[k]).join('·')}은 확실하지 않아요 — 결과지와 비교해 주세요.</b>` : ''}${miss.length ? ` ${miss.map(k => NAME[k]).join('·')}은 직접 넣어주세요.` : ''}` : '읽었어요. 숫자가 서로 맞아서 맞게 읽은 것 같아요.', un.length || miss.length ? 'warn' : 'ok');
    }
  } catch (e) {
    if (ocrDone || state.ibRun !== myRun) return;
    say('글자 인식을 불러오지 못했어요. 숫자는 직접 입력해 주세요.', 'bad');
  } finally { ocrDone = true; clearInterval(tick); }
}

/* ---------- InBody analysis (evidence-based) ---------- */
// body-fat % bands by sex and age (Gallagher 2000, derived from BMI 18.5 / 25 / 30)
const BF_BANDS = {
  m: [[20, 39, [8, 20, 25]], [40, 59, [11, 22, 28]], [60, 79, [13, 25, 30]]],
  f: [[20, 39, [21, 33, 39]], [40, 59, [23, 34, 40]], [60, 79, [24, 36, 42]]],
};
function bfBand(pct, sex, age) {
  const row = (BF_BANDS[sex] || []).find(([a, b]) => age >= a && age <= b) || (age < 20 && BF_BANDS[sex] ? BF_BANDS[sex][0] : null);
  if (!row) return null;
  const [lo, ow, ob] = row[2], healthy = `${lo}–${ow - 1}%`, ages = `${row[0]}–${row[1]}세`;
  if (pct < lo) return { t: '낮음', lv: 'warn', range: `${lo}% 미만`, healthy, ages };
  if (pct < ow) return { t: '건강 범위', lv: 'good', range: healthy, healthy, ages };
  if (pct < ob) return { t: '과체중 범위', lv: 'info', range: `${ow}–${ob - 1}%`, healthy, ages };
  return { t: '비만 범위', lv: 'warn', range: `${ob}% 이상`, healthy, ages };
}
function inbodyAnalysisHtml(list) {
  const last = list[list.length - 1]; if (!last) return '';
  const pf = DB.settings.profile || {}, items = [];
  const age = pf.birth ? new Date().getFullYear() - pf.birth : null, h = pf.height ? pf.height / 100 : null;
  const fatPct = last.fatPct != null ? last.fatPct : last.fatKg != null && last.weight ? last.fatKg / last.weight * 100 : null;
  // 0) numbers that cannot all be true (usually a misread photo) — say so before analysing them
  const off = [];
  if (fatPct != null && (fatPct < 3 || fatPct > 60)) off.push(`체지방률 ${r1(fatPct)}%는 사람에게서 거의 나오지 않는 값이에요`);
  if (last.fatKg != null && last.weight && last.fatPct != null && Math.abs(last.fatPct - last.fatKg / last.weight * 100) > 1.5) off.push(`체지방률(${last.fatPct}%)과 체지방량÷체중(${r1(last.fatKg / last.weight * 100)}%)이 달라요`);
  if (last.muscle != null && last.weight && last.fatKg != null && (last.muscle < (last.weight - last.fatKg) * 0.45 || last.muscle > (last.weight - last.fatKg) * 0.66)) off.push('골격근량이 제지방량과 맞지 않아요');
  if (off.length) items.push(['bad', '이 측정값은 서로 맞지 않아요', `${off.join('. ')}. 사진 인식이 틀렸을 가능성이 커요 — 아래 기록에서 이 날짜를 지우고 다시 입력해 주세요. 아래 분석도 틀릴 수 있어요.`, '']);
  // 1) body-fat % band
  if (fatPct != null && pf.sex && age) {
    const b = bfBand(fatPct, pf.sex, age);
    if (b) items.push([b.lv, `체지방률 ${r1(fatPct)}% · ${b.t}`, `${pf.sex === 'm' ? '남성' : '여성'} ${b.ages} 기준 건강 범위는 ${b.healthy}예요. BMI 기준선에서 거꾸로 계산한 참고 범위라 운동하는 사람은 체중 대비 근육이 많아 더 정확할 수 있어요.`, 'Gallagher 2000']);
  }
  // 2) FFMI
  if (h && last.weight != null && (last.fatKg != null || fatPct != null)) {
    const fat = last.fatKg != null ? last.fatKg : last.weight * fatPct / 100, ffm = last.weight - fat;
    const ffmi = ffm / (h * h), adj = ffmi + 6.1 * (1.8 - h);
    items.push(['info', `FFMI ${r1(adj)}`, `제지방량 ${r1(ffm)}kg ÷ 키². 약물 없이 운동한 남성 선수들은 대부분 25 이하였어요(${adj >= 25 ? '이미 상위 수준' : `상한 대비 ${Math.round(adj / 25 * 100)}%`}). 여성은 이 기준을 그대로 쓰기 어려워요.`, 'Kouri 1995']);
  }
  // 3) what the weight change was made of (needs two measurements ≥3 weeks apart)
  const base = list.slice(0, -1).reverse().find(e => e.weight != null && e.fatKg != null && daysBetween(e.date, last.date) >= 21);
  if (base && last.weight != null && last.fatKg != null) {
    const dw = last.weight - base.weight, df = last.fatKg - base.fatKg, dl = dw - df, wk = daysBetween(base.date, last.date) / 7;
    const rate = dw / base.weight * 100 / wk;
    if (Math.abs(dw) >= 1) {
      if (dw < 0) {
        const fatShare = Math.max(0, Math.min(150, df / dw * 100));
        const lv = fatShare >= 75 ? 'good' : fatShare >= 50 ? 'info' : 'warn';
        items.push([lv, `감량 ${r1(-dw)}kg 중 지방 ${Math.round(fatShare)}%`, `주 ${r1(-rate)}%씩 빠졌어요. 주 0.7% 감량 그룹은 제지방이 오히려 늘었지만 주 1% 이상 그룹은 늘지 않았던 연구가 있어요.${lv === 'warn' ? ' 근육 손실 비중이 커요. 속도를 주 0.5–0.7%로 늦추고 근력운동 볼륨을 유지하세요.' : ''}`, 'Garthe 2011 · Helms 2014']);
      } else {
        const fatShare = Math.max(0, df / dw * 100);
        items.push([fatShare <= 50 ? 'good' : 'info', `증량 ${r1(dw)}kg 중 제지방 ${Math.round(100 - Math.min(100, fatShare))}%`, `주 ${r1(rate)}%씩 늘었어요. 증량 속도가 빠를수록 지방 비중이 커지는 경향이라 주 0.25–0.5%가 권장돼요.${fatShare > 50 ? ' 지금은 지방 비중이 커요 — 속도를 조금 늦춰보세요.' : ''}`, 'Iraki 2019']);
      }
    } else items.push(['info', `${shortDate(base.date)} 이후 체중 변화 ${dw > 0 ? '+' : ''}${r1(dw)}kg`, `골격근 ${last.muscle != null && base.muscle != null ? `${r1(last.muscle - base.muscle) > 0 ? '+' : ''}${r1(last.muscle - base.muscle)}kg` : '–'} · 체지방 ${df > 0 ? '+' : ''}${r1(df)}kg. 1kg 안팎은 측정 조건 차이일 수 있어요.`, 'Kyle 2004']);
  }
  // 4) BMI — Asian cut-offs, read together with body fat (muscular people score "overweight")
  if (h && last.weight != null) {
    const bmi = last.weight / (h * h);
    const cat = bmi < 18.5 ? '저체중' : bmi < 23 ? '정상' : bmi < 25 ? '과체중' : '비만';
    const lean = fatPct != null && pf.sex && age && (bfBand(fatPct, pf.sex, age) || {}).lv === 'good';
    items.push([bmi >= 23 && !lean ? 'warn' : 'info', `BMI ${r1(bmi)} · ${cat}${bmi >= 23 && lean ? ' (근육형)' : ''}`, bmi >= 23 && lean ? 'BMI만 보면 과체중이지만 체지방률은 건강 범위예요. BMI는 근육과 지방을 구분하지 못해서, 근육이 많은 사람은 높게 나와요.' : '아시아인 기준 23 이상 과체중, 25 이상 비만이에요. 체지방률과 함께 보세요.', 'WHO 2004']);
  }
  // 5) visceral fat level & waist-hip ratio
  if (last.vfl != null) items.push([last.vfl >= 10 ? 'warn' : 'good', `내장지방레벨 ${trimNum(last.vfl)}`, last.vfl >= 10 ? '10 이상은 내장지방이 많은 편이에요(인바디 기준 1–9 정상). 내장지방은 대사질환 위험과 관련이 커서, 체중보다 이 숫자가 줄어드는지 보세요. 유산소+근력운동, 칼로리 적자가 가장 확실한 방법이에요.' : '정상 범위(1–9)예요.', '인바디 제조사 기준']);
  if (last.whr != null) {
    const cut = pf.sex === 'f' ? 0.85 : 0.90;
    items.push([last.whr >= cut ? 'warn' : 'good', `복부지방률 ${trimNum(last.whr)}`, last.whr >= cut ? `허리-엉덩이 비율이 ${pf.sex === 'f' ? '여성' : '남성'} 복부비만 기준(${cut}) 이상이에요. 뱃살 쪽에 지방이 몰린 상태예요.` : `복부비만 기준(${pf.sex === 'f' ? '여성 0.85' : '남성 0.90'}) 아래예요.`, 'WHO 2008']);
  }
  // 6) extracellular water ratio
  if (last.ecw != null) items.push([last.ecw > 0.39 ? 'warn' : 'good', `세포외수분비 ${trimNum(last.ecw)}`, last.ecw > 0.39 ? '0.39를 넘으면 몸에 붓기가 있는 상태일 수 있어요. 측정 직전 운동·짠 음식·수면 부족, 근육통이 심한 날에도 올라가요. 계속 높으면 무리한 훈련을 줄이고, 몸이 안 좋다면 진료를 받아보세요.' : '정상 범위(0.36–0.39)예요. 수분 균형이 괜찮아요.', '인바디 제조사 기준 · Kyle 2004']);
  // 7) phase angle
  if (last.pa != null) items.push([last.pa >= 6 ? 'good' : last.pa >= 5 ? 'info' : 'warn', `위상각 ${trimNum(last.pa)}°`, last.pa >= 6 ? '세포막이 건강하고 근육 상태가 좋을 때 높게 나와요. 젊은 운동인은 보통 6–8° 정도예요.' : '위상각은 근육량·근육 질과 함께 움직여서, 근력운동이 쌓이면 대체로 올라가요. 낮게 나오면 영양·수면·회복을 먼저 챙기세요.', 'Norman 2012']);
  // 8) segmental lean: left-right balance and appendicular muscle index (sarcopenia cut-off)
  const seg = k => last[k] != null ? +last[k] : null;
  const arms = [seg('segRA'), seg('segLA')], legs = [seg('segRL'), seg('segLL')];
  const gap = ([a, b]) => a && b ? Math.abs(a - b) / Math.max(a, b) * 100 : null;
  const ga = gap(arms), gl = gap(legs);
  if (ga != null || gl != null) {
    const worst = Math.max(ga || 0, gl || 0);
    items.push([worst >= 10 ? 'warn' : 'good', `좌우 근육 차이 · 팔 ${ga != null ? r1(ga) + '%' : '–'} · 다리 ${gl != null ? r1(gl) + '%' : '–'}`, worst >= 10 ? `${(ga || 0) >= (gl || 0) ? '팔' : '다리'} 좌우 차이가 10% 이상이에요. 덤벨·한쪽씩 하는 운동(원암 로우, 불가리안 스플릿 스쿼트)을 약한 쪽부터 시작해 같은 횟수로 맞춰보세요.` : '좌우 균형이 잘 맞아요. 5% 안쪽 차이는 측정 오차 수준이에요.', '']);
  }
  if (h && arms[0] && arms[1] && legs[0] && legs[1] && pf.sex) {
    const smi = (arms[0] + arms[1] + legs[0] + legs[1]) / (h * h), cut = pf.sex === 'f' ? 5.7 : 7.0;
    items.push([smi < cut ? 'warn' : 'good', `팔다리 근육 지수 ${r1(smi)}kg/m²`, smi < cut ? `팔다리 근육량이 근감소증 진단 기준(${pf.sex === 'f' ? '여성 5.7' : '남성 7.0'}) 아래예요. 근력운동과 단백질 섭취가 가장 확실한 대응이에요.` : `근감소증 기준(${pf.sex === 'f' ? '여성 5.7' : '남성 7.0'})보다 충분히 높아요.`, 'AWGS 2019']);
  }
  // 9) InBody's own BMR vs the app's estimate
  if (last.bmr != null) items.push(['info', `기초대사량 ${fmtInt(last.bmr)}kcal (인바디)`, `인바디도 제지방량으로 계산한 값이라 앱의 추정과 비슷해야 정상이에요. 하루 섭취 목표와 칼로리 소모 분석은 이 몸 상태를 기준으로 계산해요.`, 'Kyle 2004']);
  if (last.protein != null && last.mineral != null && last.water != null) items.push(['info', `체수분 ${trimNum(last.water)}L · 단백질 ${trimNum(last.protein)}kg · 무기질 ${trimNum(last.mineral)}kg`, '체수분+단백질+무기질 = 제지방량이에요. 근력운동으로 근육이 늘면 셋이 함께 늘고, 단백질만 기준보다 낮으면 근육이 부족하다는 뜻이에요.', '']);

  const need = [];
  if (!pf.sex || !age) need.push('성별·출생연도');
  if (!h) need.push('키');
  return `<div class="sec-h"><h2>인바디 피드백</h2><span class="aside">${esc(last.date)} · 목표 ${esc(goal().l)}</span></div><section class="card">
    ${bodyNowHtml(last, fatPct, items)}
    ${items.length ? `<details class="more ibdetail"><summary>항목별 자세히 보기 (${items.length})</summary>` + items.map(([lv, t, d, src]) => `<div class="rec"><div class="ic ${lv}" aria-hidden="true">${ICON[lv]}</div><div><div class="t">${esc(t)}</div><div class="d">${esc(d)}</div>${src ? `<div class="src">근거: ${esc(src)}</div>` : ''}</div></div>`).join('') : '<div class="small muted">체중·체지방량을 넣으면 분석이 시작돼요.</div>'}
    ${items.length ? '</details>' : ''}
    ${need.length ? `<div class="note">${need.join(', ')}을 넣으면 체지방 범위·근육량 수준도 판단해요 → 아래 "내 정보"</div>` : ''}</section>`;
}
/* current state in one line + what to do for the chosen goal (numbers, not explanations) */
function bodyNowHtml(last, fatPct, items) {
  const pf = DB.settings.profile || {}, age = pf.birth ? new Date().getFullYear() - pf.birth : null, h = pf.height ? pf.height / 100 : null;
  const gk = goalKey(), base = goalBase(gk), G = GOALS[gk], M = macroPlan(), bw = last.weight || latestBodyweight();
  const chips = [], todo = [];
  const band = fatPct != null && pf.sex && age ? bfBand(fatPct, pf.sex, age) : null;
  if (fatPct != null) chips.push([band ? band.lv : 'info', `체지방 ${r1(fatPct)}%${band ? ` ${band.t}` : ''}`]);
  const ffm = last.weight && last.fatKg != null ? last.weight - last.fatKg : null, ffmi = ffm && h ? ffm / (h * h) : null;
  let musLv = null;
  if (ffmi && pf.sex) {
    const cut = pf.sex === 'f' ? [14, 16, 18, 20] : [18, 20, 22, 24];
    musLv = ffmi < cut[0] ? '적은 편' : ffmi < cut[1] ? '보통' : ffmi < cut[2] ? '많은 편' : ffmi < cut[3] ? '아주 많음' : '최상위';
    chips.push([ffmi < cut[0] ? 'warn' : 'good', `근육량 ${musLv}`]);
  } else if (last.muscle != null) chips.push(['info', `골격근 ${trimNum(last.muscle)}kg`]);
  if (last.vfl != null) chips.push([last.vfl >= 10 ? 'warn' : 'good', `내장지방 ${trimNum(last.vfl)}${last.vfl >= 10 ? ' 높음' : ' 정상'}`]);
  const risks = items.filter(([lv]) => lv === 'warn' || lv === 'bad').map(([, t]) => t.split(' · ')[0]);
  // goal plan
  const kg = r => r1(Math.abs(bw * r / 100)), [lo, hi] = G.rate, fatHigh = band && (band.lv === 'warn' || band.lv === 'bad') && band.t !== '낮음', fatLow = band && band.t === '낮음';
  if (M) todo.push(`하루 <b>${fmtInt(M.kcal)}kcal</b> · 단백질 <b>${M.p}g</b> (한 끼 ${Math.round(M.p / (DB.settings.mealN === 4 ? 4 : 3))}g씩 ${DB.settings.mealN === 4 ? 4 : 3}번)`);
  if (bw) todo.push(lo >= 0 && hi > 0 ? (lo === 0 ? `체중 주 <b>0~+${kg(hi)}kg</b> (한 달 최대 +${r1(bw * hi / 100 * 4.3)}kg)` : `체중 주 <b>+${kg(lo)}~${kg(hi)}kg</b> (한 달 +${r1(bw * lo / 100 * 4.3)}~${r1(bw * hi / 100 * 4.3)}kg)`) : hi <= 0 ? `체중 주 <b>−${kg(Math.abs(hi))}~${kg(Math.abs(lo))}kg</b> (한 달 −${r1(bw * Math.abs(hi) / 100 * 4.3)}~${r1(bw * Math.abs(lo) / 100 * 4.3)}kg)` : `체중은 <b>±${kg(hi)}kg/주</b> 안에서 유지`);
  if (base === 'leanbulk' || base === 'bulk') {
    if (fatHigh) todo.unshift(`<b class="warnc">체지방이 높은 편이라 지금은 증량보다 "체형 바꾸기"나 "살 빼기"가 더 맞아요.</b> 증량하면 지방이 같이 늘기 쉬워요`);
    else if (fatPct != null && band) todo.push(`체지방이 ${band.t}라 증량을 시작하기 좋은 상태예요. ${pf.sex === 'f' ? '28' : '18'}%를 넘으면 증량 속도를 줄이세요`);
  } else if (base === 'cut') {
    if (fatLow || (fatPct != null && fatPct < (pf.sex === 'f' ? 18 : 10))) todo.unshift(`<b class="warnc">이미 체지방이 낮아요.</b> 더 빼면 근육·컨디션 손실이 커지니 주 0.5% 이하로 천천히, 4주마다 1주는 유지 칼로리로`);
  } else if (base === 'recomp') {
    todo.push('체중은 거의 그대로, 단백질 우선');
  } else {
  }
  // what the next InBody should show
  const next = base === 'leanbulk' || base === 'bulk' ? `골격근 +0.3kg 이상, 체지방 증가는 근육 증가의 ${base === 'bulk' ? '2' : '1'}배 이하면`
    : base === 'cut' ? '체지방 −1~2kg, 골격근 감소는 0.3kg 이내면' : base === 'recomp' ? '골격근은 늘고 체지방은 줄었으면' : '골격근·체지방 변화가 ±0.5kg 안이면';
  todo.push(`4주 뒤 아침 공복에 다시 재서 → <b>${next}</b> 순조로워요`);
  return `<div class="ibnow">${chips.map(([lv, t]) => `<span class="ibchip ${lv}">${esc(t)}</span>`).join('')}</div>
    ${risks.length ? `<div class="ibrisk">⚠ 확인할 것: ${esc(risks.join(' · '))}</div>` : ''}
    <div class="ibtodo"><div class="k">${esc(G.l)} — 이렇게 하세요</div><ol>${todo.map(t => `<li>${t}</li>`).join('')}</ol></div>
    ${peerHtml(last)}
    ${trainRxHtml(last, { musLv, pf, h })}`;
}
/* where a value sits among Korean adults of the same sex and age band (linear between the published percentiles) */
function krPercentile(v, row) {
  if (v <= row[0]) return Math.max(1, 5 * v / row[0]);
  for (let i = 1; i < row.length; i++) if (v <= row[i]) return KR_PCT[i - 1] + (KR_PCT[i] - KR_PCT[i - 1]) * (v - row[i - 1]) / (row[i] - row[i - 1]);
  return Math.min(99, 95 + 5 * (v - row[6]) / (row[6] - row[5] || 1));
}
function peerHtml(last) {
  const pf = DB.settings.profile || {}, age = pf.birth ? new Date().getFullYear() - pf.birth : null, h = pf.height ? pf.height / 100 : null;
  if (!pf.sex || !age || age < 10 || !h || !last.weight || last.fatKg == null) return '';
  const band = Math.min(6, Math.max(0, Math.floor(age / 10) - 1)), T = KR_BODY[pf.sex];
  const ffmi = (last.weight - last.fatKg) / (h * h), fmi = last.fatKg / (h * h);
  const pm = krPercentile(ffmi, T.ffmi[band]), pfat = krPercentile(fmi, T.fmi[band]);
  // the previous measurement, for "지난번 상위 18%"
  const prev = DB.inbody.filter(e => e.date < last.date && e.weight && e.fatKg != null).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const was = prev ? { m: krPercentile((prev.weight - prev.fatKg) / (h * h), T.ffmi[band]), f: krPercentile(prev.fatKg / (h * h), T.fmi[band]) } : null;
  const who = `${band === 6 ? '70대 이상' : `${(band + 1) * 10}대`} ${pf.sex === 'f' ? '여성' : '남성'}`;
  const top = p => p >= 95 ? '상위 5% 이내' : p <= 5 ? '하위 5%' : `상위 ${Math.max(1, Math.round(100 - p))}%`;
  const row = (label, p, txt, good, before) => `<div class="peer-row"><div class="pl"><span>${label}${before != null && Math.round(100 - before) !== Math.round(100 - p) ? ` <em class="was">지난번 ${top(before)}</em>` : ''}</span><b class="${good ? 'up' : ''}">${txt}</b></div>
    <div class="pbar"><i style="left:${Math.min(98, Math.max(2, p)).toFixed(1)}%"></i><span style="left:25%"></span><span style="left:50%"></span><span style="left:75%"></span></div></div>`;
  return `<div class="peer"><div class="k">한국인 ${who}과 비교</div>
    ${row('근육 (제지방)', pm, top(pm), pm >= 75, was && was.m)}
    ${row('체지방 적은 순', 100 - pfat, top(100 - pfat), pfat <= 25, was && 100 - was.f)}
    <div class="note">국민건강영양조사 2022–2023 · 같은 인바디 방식으로 잰 ${who} 기준이에요.</div></div>`;
}
/* exercise prescription: the goal's rule (ACSM 2026), what this InBody points at, and the last two weeks of logs against it */
function trainRxHtml(last, ctx) {
  const gk = goalKey(), base = goalBase(gk), rx = [];
  // a) the goal
  if (gk === 'strength') rx.push('스쿼트·벤치·데드처럼 큰 종목을 <b>운동 초반에</b>, <b>8회 이하로 드는 무게</b>로 종목당 <b>2–3세트</b>. 끝까지 내리고 올리기');
  else if (gk === 'health' || base === 'keep') rx.push('주 <b>2회 이상</b> 전신, 하체·등·가슴 같은 큰 근육 위주. 가벼운 무게를 <b>빠르게 드는 세트</b>도 섞으면 걷기·균형에 좋아요');
  else if (base === 'cut') rx.push('부위마다 주 <b>10세트 이상 유지</b>, 무게는 줄이지 않기 — 근육을 지키는 신호예요');
  else rx.push('부위마다 주 <b>10–20세트</b>, 세트마다 <b>2–3회 남기고</b> 멈추기, 운동은 주 2회 이상');
  // b) what the InBody shows
  const sg = k => last[k] != null ? +last[k] : null, arms = [sg('segRA'), sg('segLA')], legs = [sg('segRL'), sg('segLL')];
  const weak = ([r, l], name) => r && l && Math.abs(r - l) / Math.max(r, l) >= 0.1 ? `${r < l ? '오른' : '왼'}${name}` : null;
  const wk = weak(legs, '다리') || weak(arms, '팔');
  if (wk) rx.push(`${jo(wk, '이', '가')} 반대쪽보다 10% 이상 약해요 → <b>한쪽씩 하는 운동</b>(런지·싱글 레그 프레스·원암 덤벨)을 약한 쪽부터, 같은 횟수로`);
  const { pf, h } = ctx;
  if (h && pf.sex && arms[0] && arms[1] && legs[0] && legs[1] && (arms[0] + arms[1] + legs[0] + legs[1]) / (h * h) < (pf.sex === 'f' ? 5.7 : 7.0)) rx.push('팔다리 근육이 기준보다 적어요 → <b>하체·등</b> 큰 근육부터 채우세요');
  else if (ctx.musLv === '적은 편') rx.push('근육량이 적은 편이라 <b>전신 루틴 주 3회</b>로 큰 근육부터 키우는 게 빨라요');
  if (last.vfl != null && last.vfl >= 10) rx.push(`내장지방 ${trimNum(last.vfl)} → 근력운동과 별도로 <b>유산소 주 150분</b> 이상`);
  // c) the last two weeks against it
  const anyStr = allSets().some(s => !isCardioSet(s));
  if (!anyStr) { rx.push('아직 운동 기록이 없어요 → 운동 탭 <b>루틴</b>에서 추천 루틴으로 시작'); if (base === 'cut' || gk === 'health') rx.push('유산소 <b>주 150분</b> (빠르게 걷기 하루 20–30분)'); }
  else {
    const R = buildReport(), main = ['가슴', '등', '어깨', '다리'];
    const low = main.filter(m => R.mv14.vol[m] < volRange(m)[0]).map(m => `${mName(m)} ${r1(R.mv14.vol[m])}→${volRange(m)[0]}`);
    const RWb = regionWeekly(R.mv14.ratio), isHigh = m => MULTI_HEAD[m] ? headStatus(m, RWb).high.length > 0 : R.mv14.vol[m] > volRange(m)[1];
    const high = STRENGTH_MUSCLES.filter(isHigh).flatMap(m => MULTI_HEAD[m] ? headStatus(m, RWb).high.map(x => `${REGIONS[x.k]} ${r1(x.v)}`) : [`${mName(m)} ${r1(R.mv14.vol[m])}`]);
    if (gk !== 'strength' && gk !== 'health') rx.push(low.length ? `지금 기록: <b>${esc(low.join(' · '))}세트</b>로 늘리기` : '지금 기록: 주요 부위 모두 주 10세트 이상 ✓');
    if (high.length) {
      // above 20 the extra sets still help a little; the person's own trend decides whether it's worth it
      const P = progression(), hm = STRENGTH_MUSCLES.filter(isHigh);
      const rising = hm.filter(m => P.some(p => p.m === m && p.status === 'up') && !P.some(p => p.m === m && p.status === 'down'));
      rx.push(rising.length === hm.length
        ? `${esc(high.join(' · '))}세트 — 고볼륨이지만 이 부위 무게가 오르고 있어요. 회복되면 유지해도 돼요`
        : `${esc(high.join(' · '))}세트 — 20세트를 넘으면 세트당 효과는 줄어요. 무게가 정체되거나 피곤하면 여기부터 줄이세요`);
    }
    if (base === 'cut' || gk === 'health') { const car = setsBetween(addDays(today(), -6), today()).filter(isCardioSet).reduce((a, s) => a + (+s.mins || 0), 0); rx.push(`유산소 주 150분 목표 · 최근 7일 <b>${fmtInt(car)}분</b>${car >= 150 ? ' ✓' : ` → ${fmtInt(150 - car)}분 더 (빠르게 걷기 하루 20–30분)`}`); }
  }
  return `<div class="ibtodo ibrx"><div class="k">운동 처방</div><ol>${rx.map(t => `<li>${t}</li>`).join('')}</ol></div>`;
}
function profileHtml() {
  const pf = DB.settings.profile || {};
  return `<section class="card" style="margin-top:10px"><h3>내 정보 <span class="small muted" style="font-weight:600">선택 · 인바디 분석용</span></h3>
    <div class="grid3">
      <div class="field" style="margin-top:0"><label>성별</label><div class="seg">${[['m', '남'], ['f', '여']].map(([v, l]) => `<button class="${pf.sex === v ? 'on' : ''}" data-act="pf-sex" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="field" style="margin-top:0"><label>출생연도</label><input type="number" inputmode="numeric" min="1930" max="2015" placeholder="1995" value="${pf.birth || ''}" data-on="pf-birth"></div>
      <div class="field" style="margin-top:0"><label>키 (cm)</label><input type="number" inputmode="decimal" min="120" max="230" placeholder="175" value="${pf.height || ''}" data-on="pf-height"></div>
    </div></section>`;
}

/* ---------- daily intake targets from body composition + goal ----------
   Energy: resting rate from fat-free mass (Katch-McArdle) when InBody has body fat, else Mifflin-St Jeor,
   times an activity factor from how often you trained in the last 4 weeks, then the goal adjustment.
   Protein/fat/carbs per goal follow the papers listed with each line. */
/* ---------- energy expenditure ----------
   Resting: InBody fat-free mass (Katch-McArdle) → else weight/height/age (Mifflin-St Jeor) → else averages.
   Exercise: MET × kg × hours (Ainsworth Compendium). Strength ≈ 3.5 MET for a whole session with rests, counted net of resting (MET − 1);
   session length from the set timestamps, or ~2.5 min per set when sets were logged in one go. */
function bodyEnergy() {
  const ib = DB.inbody.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).filter(e => e.weight != null);
  const lastIb = ib[ib.length - 1];
  const realBw = latestBodyweight() || (lastIb && lastIb.weight) || null;
  const bw = realBw || 70;
  const pf = DB.settings.profile || {}, age = pf.birth ? new Date().getFullYear() - pf.birth : null;
  const fatPct = lastIb ? (lastIb.fatPct != null ? lastIb.fatPct : lastIb.fatKg != null ? lastIb.fatKg / lastIb.weight * 100 : null) : null;
  const ffm = fatPct != null ? bw * (1 - fatPct / 100) : null;
  if (ffm) return { bw, realBw, ffm, fatPct, src: 'inbody', rmr: 370 + 21.6 * ffm, how: `인바디 제지방 ${r1(ffm)}kg 기준 (Katch-McArdle)` };
  if (pf.sex && age && pf.height) return { bw, realBw, src: 'formula', rmr: 10 * bw + 6.25 * pf.height - 5 * age + (pf.sex === 'm' ? 5 : -161), how: `체중 ${trimNum(bw)}kg·키·나이 기준 (Mifflin-St Jeor)` };
  // averages: weight if known, otherwise a 70kg adult; ~22 kcal/kg/day is a typical resting rate
  return { bw, realBw, src: 'avg', rmr: bw * 22, how: realBw ? `체중 ${trimNum(bw)}kg × 평균 대사율 (인바디·키·나이를 넣으면 정확해져요)` : '평균 성인(70kg) 기준 — 체중이나 인바디를 넣으면 내 몸 기준으로 바뀌어요' };
}
const CARDIO_MET = { '러닝/걷기': null, '사이클': 7.0, '일립티컬': 5.0, '계단': 9.0, '로잉': 7.0, '수영': 6.0, '등산': 6.5, '줄넘기': 10.0 };
function cardioMet(s) {
  if (s.type === '러닝/걷기' || /트레드밀|러닝|걷기/.test(s.name || '')) {
    const v = s.km && s.mins ? s.km / (s.mins / 60) : null; // km/h
    return v == null ? 6.0 : v >= 11 ? 11.0 : v >= 9.5 ? 9.8 : v >= 8 ? 8.3 : v >= 6.5 ? 5.0 : 3.5;
  }
  return CARDIO_MET[s.type] || 6.0;
}
/* heart rate logged by the 오운완 watch app (day.hr = [[ms, bpm], ...]): average, peak, minutes covered and calories.
   Calories from heart rate with Keytel et al. 2005 (sex, age, weight); a gap over 2 min between samples isn't counted.
   It was fitted on steady exercise, so for lifting it is a rough figure — still closer than a flat per-minute guess. */
function hrStats(k, bw) {
  const L = (dayRO(k).hr || []).slice().sort((a, b) => a[0] - b[0]); if (L.length < 6) return null;
  const pf = DB.settings.profile || {}, age = pf.birth ? new Date().getFullYear() - pf.birth : 30, W = bw || bodyEnergy().bw || 70, f = pf.sex === 'f';
  let kcal = 0, mins = 0, sum = 0, mx = 0;
  for (let i = 0; i < L.length; i++) {
    const v = L[i][1]; sum += v; mx = Math.max(mx, v);
    if (i) { const dt = (L[i][0] - L[i - 1][0]) / 60000; if (dt > 0 && dt <= 2) { const hr = (v + L[i - 1][1]) / 2;
      const perMin = f ? (-20.4022 + 0.4472 * hr - 0.1263 * W + 0.074 * age) / 4.184 : (-55.0969 + 0.6309 * hr + 0.1988 * W + 0.2017 * age) / 4.184;
      kcal += Math.max(1, perMin) * dt; mins += dt; } }
  }
  return { avgHr: Math.round(sum / L.length), maxHr: mx, kcal: Math.round(kcal), mins: Math.round(mins) };
}
function dayExercise(k, bw) {
  const d0 = dayRO(k), sets = d0.sets || [];
  const str = sets.filter(s => !isCardioSet(s)), car = sets.filter(isCardioSet);
  let strMin = 0;
  if (str.length) {
    const ts = str.map(s => s.t).filter(Boolean).sort((a, b) => a - b);
    const span = activeSpan(ts) || 0;
    // logged live → use the real time span; logged all at once → assume ~2.5 min per set incl. rest
    strMin = span >= str.length * 1.2 ? Math.min(span, 150) : str.length * 2.5;
  }
  { const H0 = hrStats(k); if (H0 && H0.mins > strMin && !(d0.mins > 0)) strMin = Math.min(H0.mins, 180); }
  if (d0.mins > 0) strMin = Math.max(0, d0.mins - car.reduce((a, s) => a + (+s.mins || 0), 0)); // typed in for a day logged afterwards
  // with an InBody, scale by their own resting burn (fat-free mass) instead of the textbook 1 kcal/kg/h
  const E = bodyEnergy(), perKgH = E.src === 'inbody' ? E.rmr / 24 / bw : 1;
  // net of resting burn (MET − 1): resting is already in the day's base, counting it again inflated workouts by ~30%.
  // Heart rate only when the watch saw most of the session, and capped at a hard session (6 MET): Keytel was fit on steady cardio
  // and lifting spikes heart rate more than oxygen use.
  const HS = hrStats(k, bw), net = met => Math.max(0, met - 1) * bw * perKgH * strMin / 60;
  const hrOk = HS && strMin > 0 && HS.mins >= strMin * 0.8;
  const strK = hrOk ? Math.min(Math.max(0, HS.kcal - bw * perKgH * HS.mins / 60), net(6)) : net(3.5);
  let carK = 0, carMin = 0;
  for (const s of car) { const m = +s.mins || 0; carMin += m; carK += s.kcal > 0 ? +s.kcal : Math.max(0, cardioMet(s) - 1) * bw * m / 60; }
  return { perKgH, strMin: Math.round(strMin), strK: Math.round(strK), carMin: Math.round(carMin), carK: Math.round(carK), total: Math.round(strK + carK) };
}
function energySummary(days) {
  const E = bodyEnergy(), t = today(), per = [];
  for (let i = days - 1; i >= 0; i--) { const k = addDays(t, -i); per.push(Object.assign({ k }, dayExercise(k, E.bw))); }
  const ex = per.reduce((a, x) => a + x.total, 0);
  const base = E.rmr * 1.2; // resting + everyday living + digestion, before planned exercise
  return { E, per, ex, exAvg: ex / days, base, tdee: base + ex / days };
}

function macroPlan() {
  const S28 = energySummary(28), E = S28.E;
  if (!E.realBw) return null;
  const bw = E.bw, ffm = E.ffm || null, fatPct = E.fatPct, rmr = E.rmr, rmrHow = E.how;
  const days = new Set(setsBetween(addDays(today(), -27), today()).map(s => s.date)).size / 4;
  const af = r1(S28.tdee / rmr);
  const tdee = S28.tdee, exAvg = Math.round(S28.exAvg);
  const key = goalBase(), gk = goalKey();
  // cut −0.7%/wk; contest −0.5%/wk (leaner people lose less muscle going slower, Garthe 2011); 7700 kcal ≈ 1 kg
  const kcalBy = { cut: tdee - bw * 0.007 * 7700 / 7, contest: tdee - bw * 0.005 * 7700 / 7, recomp: tdee * 0.95, keep: tdee, health: tdee, strength: tdee * 1.05, leanbulk: tdee * 1.07, bulk: tdee * 1.15 };
  const kcal = Math.round(kcalBy[gk] / 10) * 10;
  /* protein
     Morton 2018 (49 trials): extra muscle from protein levels off around 1.6 g/kg body weight (95% CI up to 2.2).
     Helms 2014's 2.3–3.1 g/kg of fat-free mass is for already-lean natural bodybuilders late in contest prep,
     so it is used only for the contest goal, at its low end. Ordinary cuts get 1.8 g/kg, and with a body fat
     reading the target is capped by fat-free mass so extra fat doesn't inflate it. */
  const pMin = Math.round(bw * 1.6);
  let p, pHow;
  if (gk === 'contest') { p = ffm ? Math.min(Math.round(ffm * 2.3), Math.round(bw * 2.2)) : Math.round(bw * 2.0); pHow = ffm ? `바프 컷팅이라 높게: 제지방 ${r1(ffm)}kg × 2.3g (체중 1kg당 ${r1(p / bw)}g)` : '바프 컷팅이라 높게: 체중 1kg당 2.0g'; }
  else if (key === 'cut' || key === 'recomp') { p = ffm ? Math.min(Math.round(bw * 1.8), Math.round(ffm * 2.2)) : Math.round(bw * 1.8); pHow = p < pMin ? `체지방이 많아 제지방 기준으로: 제지방 ${r1(ffm)}kg × 2.2g` : `감량 중이라 조금 높게: 체중 1kg당 ${r1(p / bw)}g`; }
  else { p = pMin; pHow = '체중 1kg당 1.6g — 이 이상은 근육 증가 효과가 거의 늘지 않아요'; }
  if (p > pMin) pHow += ` · 하루 ${pMin}g(1.6g/kg)만 넘어도 근육 효과의 대부분은 얻어요`;
  // fat: cut 20% of energy, otherwise 25%, never under 0.6 g/kg (Helms 2014, Iraki 2019)
  const f = Math.max(Math.round(kcal * (key === 'cut' ? 0.2 : 0.25) / 9), Math.round(bw * 0.6));
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { bw, ffm, fatPct, rmr: Math.round(rmr), rmrHow, af, days: r1(days), exAvg, tdee: Math.round(tdee), kcal, p, pHow, f, c, key, perMeal: Math.round(bw * 0.4) };
}
function macroCardHtml() {
  const M = macroPlan();
  if (!M) return `<section class="card" style="margin-top:10px"><h3>하루 섭취 목표</h3><div class="small muted">체중이나 인바디를 기록하면 목표에 맞는 칼로리·탄단지를 계산해요.</div></section>`;
  const g = GOALS[goalKey()], adj = { cut: `감량 주 0.7% (하루 약 −${fmtInt(M.tdee - M.kcal)}kcal)`, recomp: '유지보다 5% 적게', keep: '유지', leanbulk: '유지보다 7% 많게', bulk: '유지보다 15% 많게' }[M.key];
  const pct = x => Math.round(x / M.kcal * 100);
  return `<section class="card" style="margin-top:10px"><div class="row between"><h3 style="margin:0">하루 섭취 목표</h3><span class="small muted">${esc(g.l)} 기준</span></div>
    <div class="macro4">
      <div><div class="k">칼로리</div><div class="v">${fmtInt(M.kcal)}</div><div class="k">kcal</div></div>
      <div><div class="k">단백질</div><div class="v">${M.p}g</div></div>
      <div><div class="k">탄수화물</div><div class="v">${M.c}g</div></div>
      <div><div class="k">지방</div><div class="v">${M.f}g</div></div>
    </div>
    <div class="small" style="margin-top:8px">${M.kcal === M.tdee ? `유지 칼로리 ${fmtInt(M.tdee)}kcal 그대로` : `유지 칼로리(${fmtInt(M.tdee)}kcal)보다 <b>${fmtInt(Math.abs(M.tdee - M.kcal))}kcal ${M.kcal < M.tdee ? '적게' : '많이'}</b>`}</div>
    ${mealPlanHtml(M)}</section>`;
}
/* the day's targets as meals of ordinary Korean food: how much rice, how much meat/eggs per meal */
const RICE_C = 65, RICE_P = 6; // 1 bowl (210 g) of cooked rice
function riceTxt(c) {
  const x = Math.max(0, (c - 12) / RICE_C); // ~12 g carbs come from side dishes
  if (x < 0.25) return '';
  const opts = [[0.33, '1/3공기'], [0.5, '반 공기'], [0.67, '2/3공기'], [1, '1공기'], [1.33, '1공기 조금 넘게'], [1.5, '1공기 반'], [2, '2공기']];
  const [v, l] = opts.reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a);
  return `밥 ${l}(약 ${Math.round(210 * v / 10) * 10}g)`;
}
function mealPlanHtml(M) {
  const n = DB.settings.mealN === 4 ? 4 : 3;
  const meals = n === 3 ? [['아침', 0.3, 1 / 3], ['점심', 0.35, 1 / 3], ['저녁', 0.35, 1 / 3]]
    : [['아침', 0.25, 0.25], ['점심', 0.3, 0.27], ['간식 · 운동 전후', 0.15, 0.18], ['저녁', 0.3, 0.3]];
  const g10 = x => Math.max(50, Math.round(x / 10) * 10);
  const rows = meals.map(([name, ks, ps]) => {
    const kc = M.kcal * ks, p = Math.round(M.p * ps), c = M.c * ks, rice = riceTxt(c), rp = rice ? RICE_P : 0;
    let food;
    if (name === '아침') {
      const eggs = Math.min(3, Math.max(2, Math.round((p - rp) / 6))), left = p - rp - eggs * 6;
      food = `계란 ${eggs}개${left >= 14 ? ' + 그릭요거트 1개 + 우유 1컵' : left >= 7 ? ' + 그릭요거트 1개' : left >= 4 ? ' + 우유 1컵' : ''}${rice ? ` + ${rice}` : ''}`;
    } else if (name === '점심') food = `일반식 — 고기·생선 반찬 약 ${g10((p - rp - 5) / 0.2)}g${rice ? ` + ${rice}` : ''} + 채소`;
    else if (name === '저녁') food = `닭가슴살·살코기·생선 약 ${g10((p - rp - 3) / 0.25)}g${rice ? ` + ${rice}` : ''} + 채소`;
    else food = `${p >= 20 ? '프로틴 1스쿱 또는 그릭요거트 200g' : '그릭요거트 1개 또는 우유 1컵'}${c >= 40 ? ' + 바나나나 고구마 1개' : c >= 20 ? ' + 바나나 1개' : ''}`;
    return `<div class="meal-row"><div class="mt"><b>${name}</b><span class="num">${fmtInt(Math.round(kc / 10) * 10)}kcal · 단백질 ${p}g</span></div><div class="mf">${esc(food)}</div></div>`;
  }).join('');
  return `<details class="mealplan" ${state.mealOpen ? 'open' : ''}><summary><b>이렇게 먹으면 돼요</b><span class="small muted">${n}끼 기준</span></summary>
    <div class="row between" style="gap:8px;margin-top:8px"><span class="small muted">하루 끼니</span><div class="seg" style="width:130px">${[3, 4].map(v => `<button class="${n === v ? 'on' : ''}" data-act="meal-n" data-v="${v}">${v}끼</button>`).join('')}</div></div>
    ${rows}
    <ul class="mtips"><li>외식·일반식이면 <b>밥 양</b>과 <b>고기 반찬 양</b>만 맞추면 돼요. 국물·튀김은 줄이고요.</li>
      <li>단백질은 한 끼에 몰지 말고 끼니마다 비슷하게 나눠요.</li>
      <li>요리 기름·견과류는 한 끼 1스푼 정도면 지방 ${M.f}g에 맞아요.</li></ul>
    <div class="note">양은 대략이에요. 2–3주 체중 추세를 보고 밥 양으로 조절하세요 (Schoenfeld & Aragon 2018 · Morton 2018).</div></details>`;
}

function goalCardHtml(list) {
  const key = goalKey(), g = GOALS[key], chosen = !!GOALS[DB.settings.mode];
  const bw = latestBodyweight(), mac = bw ? goalMacros(key, bw) : null, G = DB.settings.goals;
  const fb = inbodyGoalFeedback(list);
  const matches = mac && Math.abs(G.kcal - mac.kcal) <= 50 && Math.abs(G.p - mac.p) <= 5;
  return `<div class="sec-h" style="margin-top:4px"><h2>내 목표</h2><span class="aside">${chosen ? '바꾸면 피드백이 바로 바뀌어요' : '골라야 맞춤 피드백이 나와요'}</span></div>
  <div class="chips goalchips">${GOAL_ORDER.map(k => `<button class="chip ${chosen && k === key ? 'on' : ''}" data-act="goal-set" data-v="${k}">${GOALS[k].l}</button>`).join('')}</div>
  <section class="card" style="margin-top:8px">
    <div style="font-weight:800">${chosen ? esc(g.l) : '목표 미선택 · 유지 기준으로 봐요'} <span class="small muted" style="font-weight:600">— ${esc(g.d)}</span></div>
    <div class="goalgrid" ${SHOW_DIET ? '' : 'style="grid-template-columns:1fr"'}>
      <div><div class="k">목표 체중 속도</div><div class="v">${pctTxt(g.rate[0]).replace('%', '')}~${pctTxt(g.rate[1])}</div><div class="k">주당</div></div>
      ${SHOW_DIET ? `<div><div class="k">단백질</div><div class="v">${bw ? `${mac.p}g` : `${g.p}g/kg`}</div><div class="k">${bw ? `${g.p}g/kg` : '체중 1kg당'}</div></div>
      <div><div class="k">칼로리</div><div class="v">${mac ? fmtInt(mac.kcal) : `${Math.round(g.kc * 100)}%`}</div><div class="k">${mac ? 'kcal/일' : '유지 대비'}</div></div>` : ''}
    </div>
    ${SHOW_DIET && mac && !matches ? `<button class="btn sm block" style="margin-top:10px" data-act="goal-macros">식단 목표를 이 숫자로 바꾸기</button>` : ''}
    ${SHOW_DIET && !bw ? '<div class="note">체중을 기록하면 칼로리·단백질을 g 단위로 계산해 드려요.</div>' : ''}
    <div class="divider"></div>
    <div class="k" style="font-size: 12px;color:var(--ink3);font-weight:700;margin-bottom:4px">인바디 피드백 · ${esc(g.l)} 기준</div>
    ${fb ? `<span class="status ${fb.lv}">${ICON[fb.lv]} ${esc(fb.t)}</span>
      <div style="margin-top:4px;font-size: 14px">${esc(fb.a)}</div>
      <div class="small muted" style="margin-top:6px">${shortDate(fb.base.date)} → ${shortDate(fb.last.date)} (${fb.span}일) · 골격근 ${fb.dm > 0 ? '+' : ''}${fb.dm}kg · 체지방 ${fb.df > 0 ? '+' : ''}${fb.df}kg</div>
      <div class="note">인바디는 수분·식사에 따라 ±1kg 정도 흔들려요. 같은 시간대·같은 조건(아침 공복 등)에서 잰 값끼리 비교하세요.</div>`
    : `<div class="small muted">골격근량과 체지방량을 넣은 인바디를 2번 이상(3–4주 간격) 기록하면 목표 기준으로 평가해요.</div>`}
  </section>`;
}

/* ---------- the range band (InBody result-sheet row) ----------
   Under / standard / over zones sit at the same positions in every row of a block, so rows line up and read
   the way the InBody sheet does. lo–hi is the standard zone; max caps the over zone. */
function bandPos(v, lo, hi, max) {
  if (v == null || isNaN(v)) return 0;
  if (v <= lo) return lo > 0 ? Math.max(0, v / lo * 34) : 0;
  if (v <= hi) return 34 + (v - lo) / Math.max(1e-9, hi - lo) * 33;
  const top = Math.max(max || hi * 1.8, hi + 1e-9);
  return Math.min(100, 67 + (v - hi) / (top - hi) * 33);
}
function bandHead(labels) {
  const [a, b, c] = labels || ['표준이하', '표준', '표준이상'];
  return `<div class="bandhead" aria-hidden="true"><span></span><div class="bh"><i>${a}</i><i>${b}</i><i>${c}</i></div></div>`;
}
/* o: { label, sub, v, lo, hi, max, text, ghost (lighter extension up to this value), mark (true = red fill), small } */
function bandRow(o) {
  const p = bandPos(o.v, o.lo, o.hi, o.max), g = o.ghost != null ? bandPos(o.ghost, o.lo, o.hi, o.max) : null;
  const end = Math.max(p, g || 0), inside = end > 76;
  return `<div class="bandrow ${o.small ? 'sm' : ''}" role="img" aria-label="${esc(o.label)} ${esc(String(o.text != null ? o.text : o.v))}">
    <div class="bl"><b>${o.label}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</div>
    <div class="bt"><div class="bz"></div>${g != null && g > p ? `<div class="bf ghost" style="width:${g}%"></div>` : ''}<div class="bf ${o.mark ? 'mark' : ''}" style="width:${p}%"></div>
      <span class="bv ${inside ? 'in' : ''}" style="${inside ? `right:${100 - end}%` : `left:${end}%`}">${o.text != null ? o.text : trimNum(o.v)}</span></div>
  </div>`;
}
/* latest InBody as the sheet's 골격근·지방분석 block: value + where it sits on the standard band */
function latestInbodyHtml(last, prev, delta) {
  const pf = DB.settings.profile || {}, age = pf.birth ? new Date().getFullYear() - pf.birth : null, h = pf.height ? pf.height / 100 : null;
  const rows = [];
  const fp = last.fatPct != null ? last.fatPct : last.fatKg != null && last.weight ? last.fatKg / last.weight * 100 : null;
  if (last.weight != null) {
    const lo = h ? 18.5 * h * h : last.weight * 0.85, hi = h ? 23 * h * h : last.weight * 1.15; // Asian BMI 18.5–23 (WHO 2004)
    rows.push(bandRow({ label: '체중', sub: `kg ${delta(last, prev, 'weight')}`, v: last.weight, lo, hi, max: hi * 1.35, text: trimNum(last.weight) }));
  }
  if (last.muscle != null) {
    // standard zone from fat-free-mass index (FFMI) 18–22 men / 14–18 women (Kouri 1995 ranges), as muscle ≈ 56% of FFM
    const [a, b] = pf.sex === 'f' ? [14, 18] : [18, 22], hh = h || 1.72, lo = a * hh * hh * 0.56, hi = b * hh * hh * 0.56;
    rows.push(bandRow({ label: '골격근량', sub: `kg ${delta(last, prev, 'muscle')}`, v: last.muscle, lo, hi, max: hi * 1.3, text: trimNum(last.muscle) }));
  }
  const band = fp != null && pf.sex && age ? bfBand(fp, pf.sex, age) : null;
  const fpr = band ? (band.healthy.match(/[\d.]+/g) || []).map(Number) : (pf.sex === 'f' ? [21, 32] : [8, 19]);
  if (last.fatKg != null) {
    const w = last.weight || 70; // standard fat mass = healthy body-fat % band × weight (Gallagher 2000)
    rows.push(bandRow({ label: '체지방량', sub: `kg ${delta(last, prev, 'fatKg', true)}`, v: last.fatKg, lo: w * fpr[0] / 100, hi: w * fpr[1] / 100, max: w * fpr[1] / 100 * 1.8, text: trimNum(last.fatKg) }));
  }
  const obes = [];
  if (fp != null) obes.push(bandRow({ label: '체지방률', sub: `% ${delta(last, prev, 'fatPct', true)}`, v: fp, lo: fpr[0], hi: fpr[1], max: fpr[1] * 1.8, text: r1(fp), mark: band && band.lv !== 'good' }));
  if (last.weight != null && h) { const bmi = last.weight / (h * h); obes.push(bandRow({ label: 'BMI', sub: 'kg/m²', v: bmi, lo: 18.5, hi: 23, max: 32, text: r1(bmi) })); }
  if (last.vfl != null) obes.push(bandRow({ label: '내장지방', sub: '레벨', v: last.vfl, lo: 1, hi: 9, max: 20, text: trimNum(last.vfl), mark: last.vfl >= 10 }));
  return `<div class="sec-h" style="margin-top:4px"><h2>최근 인바디</h2><span class="aside">${esc(last.date)}${prev ? ' · ▲▼ 직전 대비' : ''}</span></div>
    <section class="card sheetblock">
      ${rows.length ? `<div class="blk-t">골격근·지방</div>${bandHead()}${rows.join('')}` : ''}
      ${obes.length ? `<div class="blk-t">비만 지표</div>${bandHead()}${obes.join('')}` : ''}
    </section>`;
}
/* ---------- 눈바디: body photos by date and pose, kept in IndexedDB (too big for localStorage); evaluation by Claude
   through a copied prompt that carries the record (last evaluation, InBody, training since), pasted back and kept ---------- */
const EYE_POSES = [['front', '정면'], ['back', '후면']]; // side dropped (7.8.2): old side photos stay stored but aren't shown or sent
const EYE_CACHE = {};
let eyeDbP = null;
function eyeDb() {
  if (!eyeDbP) eyeDbP = new Promise((res, rej) => { try { const q = indexedDB.open('ounwan-eye', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); } catch (e) { rej(e); } });
  return eyeDbP;
}
async function eyeTx(mode, fn) { const db = await eyeDb(); return new Promise((res, rej) => { const t = db.transaction('p', mode), st = t.objectStore('p'), r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); }
const eyePut = (id, url) => { EYE_CACHE[id] = url; return eyeTx('readwrite', st => st.put(url, id)); };
const eyeDel = id => { delete EYE_CACHE[id]; return eyeTx('readwrite', st => st.delete(id)); };
async function eyeGet(id) { if (EYE_CACHE[id]) return EYE_CACHE[id]; try { const u = await eyeTx('readonly', st => st.get(id)); if (u) EYE_CACHE[id] = u; return u; } catch (e) { return null; } }
async function eyeAll() { const out = {}; for (const x of DB.eye || []) { const u = await eyeGet(x.id); if (u) out[x.id] = u; } return out; }
function eyeHydrate() { document.querySelectorAll('img[data-eye]').forEach(async im => { if (im.src && !im.src.endsWith('#')) return; const u = await eyeGet(im.dataset.eye); if (u) im.src = u; }); }
function eyeShrink(src, max = 1100) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.8)); }; im.onerror = rej; im.src = src; });
}
const eyeDates = () => [...new Set((DB.eye || []).map(x => x.date))].sort();
const eyeOf = (date, pose) => (DB.eye || []).filter(x => x.date === date && (pose ? x.pose === pose : EYE_POSES.some(p => p[0] === x.pose)));
const poseName = p => (EYE_POSES.find(x => x[0] === p) || [, p])[1];
async function eyeAdd(dataUrl, pose, date) {
  const url = await eyeShrink(dataUrl), id = 'eye-' + uid();
  await eyePut(id, url);
  for (const x of (DB.eye || []).filter(x => x.date === date && x.pose === pose)) eyeDel(x.id).catch(() => {}); // the replaced photo's file goes too
  DB.eye = (DB.eye || []).filter(x => !(x.date === date && x.pose === pose)); // one photo per pose per day: the new one replaces
  DB.eye.push({ id, date, pose }); save(); return id;
}
function eyeHtml() {
  const ds = eyeDates(), last = ds[ds.length - 1], ev = (DB.eyeEval || []).slice().sort((a, b) => a.date < b.date ? 1 : -1);
  const thumbs = d => `<div class="eye-row">${EYE_POSES.map(([p, l]) => { const x = eyeOf(d, p)[0]; return x ? `<button class="eye-th" data-act="eye-view" data-id="${x.id}"><img data-eye="${x.id}" src="#" alt="${l}"><span>${l}</span></button>` : `<button class="eye-th none" data-act="eye-add" data-pose="${p}"><span>${l}</span><b>+</b></button>`; }).join('')}</div>`;
  let h = `<div class="sec-h"><h2>눈바디</h2><span class="aside">${ds.length ? `${ds.length}번 찍음` : ''}</span></div><section class="card">`;
  if (!last) h += `<div class="small muted" style="margin-bottom:10px">정면·후면을 같은 장소, 같은 조명에서 찍어두면 변화를 비교하고 평가받을 수 있어요.</div>${thumbs(today())}`;
  else h += `<div class="row between"><b>${esc(dateLabel(last))}</b><span class="small muted">${ds.length > 1 ? `지난번 ${shortDate(ds[ds.length - 2])}` : '첫 기록'}</span></div>${thumbs(last)}`;
  h += `<div class="grid2" style="margin-top:12px"><button class="btn" data-act="eye-cam">가이드 촬영</button><button class="btn" data-act="eye-add">사진 올리기</button></div>`;
  if (ds.length > 1) h += `<button class="btn block" style="margin-top:8px" data-act="eye-cmp">지난번과 비교</button>`;
  if (ds.length) h += `<button class="btn primary block" style="margin-top:8px" data-act="eye-ask">Claude에게 평가받기</button>`;
  if (ev.length) h += `<div class="eye-ev"><div class="row between"><b>최근 평가</b><span class="small muted">${esc(shortDate(ev[0].date))}</span></div><div class="eye-evt">${esc(ev[0].text.slice(0, 220))}${ev[0].text.length > 220 ? '…' : ''}</div><button class="linkbtn small" data-act="eye-evs">평가 기록 ${ev.length}개 보기 ›</button></div>`;
  else if (ds.length) h += `<div class="small muted" style="margin-top:8px">받은 평가를 붙여넣으면 저장되고, 다음 평가 때 같이 넘어가서 이어서 봐줘요.</div>`;
  return h + `</section>`;
}
function eyeAddHtml(pose, date) {
  return `<div class="field"><label>자세</label><div class="seg">${EYE_POSES.map(([p, l]) => `<button class="${pose === p ? 'on' : ''}" data-act="eye-pose" data-v="${p}">${l}</button>`).join('')}</div></div>
    <div class="field"><label>날짜</label><input type="date" id="eye-date" value="${date}" max="${today()}"></div>
    <label class="btn primary block" style="margin-top:10px">사진 고르기<input type="file" accept="image/*" id="eye-file" class="hidden" data-on="eye-file"></label>
    <div class="small muted" style="margin-top:8px">사진은 이 폰 안에만 저장돼요. 같은 날 같은 자세를 다시 올리면 바꿔 넣어요.</div>`;
}
function openEyeAdd(pose) { state.eyePose = pose || state.eyePose || 'front'; openSheet('눈바디', '사진 올리기', eyeAddHtml(state.eyePose, today()), { kind: 'eyeadd' }); }
/* guide camera: last photo of the same pose sits on top of the live picture, so distance and stance match */
function eyeCamHtml() {
  const pose = state.eyePose || 'front', ds = eyeDates().filter(d => eyeOf(d, pose).length), prev = ds.length ? eyeOf(ds[ds.length - 1], pose)[0] : null;
  return `<div class="seg" style="margin-bottom:10px">${EYE_POSES.map(([p, l]) => `<button class="${pose === p ? 'on' : ''}" data-act="eye-cpose" data-v="${p}">${l}</button>`).join('')}</div>
    <div class="eye-cam"><video id="eye-video" autoplay playsinline muted></video>${prev ? `<img class="ghost" data-eye="${prev.id}" src="#" alt="">` : ''}<div class="eye-count" id="eye-count"></div></div>
    <div class="small muted" style="margin:8px 0">${prev ? `반투명한 건 ${esc(shortDate(prev.date))} 사진이에요. 몸 윤곽을 겹쳐 맞추면 같은 거리·자세가 돼요.` : '처음이라 겹칠 사진이 없어요. 이번 사진이 다음 촬영의 기준이 돼요.'} 위에서 비추는 조명, 같은 시간대(아침 공복)가 비교에 제일 좋아요.</div>
    <div class="grid3"><button class="btn" data-act="eye-flip">카메라 전환</button><button class="btn" data-act="eye-timer">타이머 ${state.eyeTimer || 0}초</button><button class="btn primary" data-act="eye-shoot">찍기</button></div>`;
}
async function eyeCamStart() {
  eyeCamStop();
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.eyeFace || 'user', width: { ideal: 1280 }, height: { ideal: 1706 } }, audio: false });
    state.eyeStream = st; const v = $('#eye-video'); if (v) { v.srcObject = st; v.classList.toggle('mirror', (state.eyeFace || 'user') === 'user'); }
  } catch (e) { toast('카메라를 열 수 없어요 · 사진 올리기로 넣어주세요'); }
  eyeHydrate();
}
function eyeCamStop() { if (state.eyeStream) { state.eyeStream.getTracks().forEach(t => t.stop()); state.eyeStream = null; } }
function openEyeCam() { const miss = EYE_POSES.find(([p]) => !eyeOf(today(), p).length); state.eyePose = miss ? miss[0] : 'front'; /* first pose not yet taken today */ openSheet('눈바디', '가이드 촬영', eyeCamHtml(), { kind: 'eyecam' }); eyeCamStart(); }
async function eyeShoot() {
  const v = $('#eye-video'); if (!v || !v.videoWidth) { toast('카메라가 아직 준비 중이에요'); return; }
  for (let n = state.eyeTimer || 0; n > 0; n--) { const c = $('#eye-count'); if (c) c.textContent = n; await new Promise(r => setTimeout(r, 1000)); }
  const c0 = $('#eye-count'); if (c0) c0.textContent = '';
  const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; const g = cv.getContext('2d');
  if ((state.eyeFace || 'user') === 'user') { g.translate(cv.width, 0); g.scale(-1, 1); }
  g.drawImage(v, 0, 0);
  try { await eyeAdd(cv.toDataURL('image/jpeg', 0.9), state.eyePose, today()); } catch (e) { toast('사진을 저장하지 못했어요 — 저장 공간을 확인해 주세요'); return; }
  const i = EYE_POSES.findIndex(x => x[0] === state.eyePose), nx = EYE_POSES.slice(i + 1).find(([p]) => !eyeOf(today(), p).length); // skip poses already taken today
  toast(`${poseName(state.eyePose)} 저장${nx ? ` · 다음은 ${nx[1]}` : ' · 2장 다 찍었어요'}`);
  if (nx) { state.eyePose = nx[0]; setSheetBody(eyeCamHtml(), true); const vv = $('#eye-video'); if (vv && state.eyeStream) { vv.srcObject = state.eyeStream; vv.classList.toggle('mirror', (state.eyeFace || 'user') === 'user'); } eyeHydrate(); }
  else { eyeCamStop(); closeSheet(); render(); }
}
/* compare: same pose, two dates, overlaid with a slider (or side by side) */
function eyeCmpHtml() {
  const pose = state.eyePose || 'front', ds = eyeDates().filter(d => eyeOf(d, pose).length);
  if (ds.length < 2) return `<div class="seg" style="margin-bottom:10px">${EYE_POSES.map(([p, l]) => `<button class="${pose === p ? 'on' : ''}" data-act="eye-cmpose" data-v="${p}">${l}</button>`).join('')}</div><div class="empty">${poseName(pose)} 사진이 두 번 이상 있어야 비교할 수 있어요.</div>`;
  const B = state.eyeB && ds.includes(state.eyeB) ? state.eyeB : ds[ds.length - 1], A = state.eyeA && ds.includes(state.eyeA) && state.eyeA < B ? state.eyeA : ds.filter(d => d < B).pop();
  const a = eyeOf(A, pose)[0], b = eyeOf(B, pose)[0];
  const sel = (id, cur, opts) => `<select data-on="${id}">${opts.map(d => `<option value="${d}" ${d === cur ? 'selected' : ''}>${shortDate(d)}</option>`).join('')}</select>`;
  return `<div class="seg" style="margin-bottom:10px">${EYE_POSES.map(([p, l]) => `<button class="${pose === p ? 'on' : ''}" data-act="eye-cmpose" data-v="${p}">${l}</button>`).join('')}</div>
    <div class="grid2" style="margin-bottom:8px">${sel('eye-a', A, ds.filter(d => d < B))}${sel('eye-b', B, ds.filter(d => d > A))}</div>
    <div class="eye-cmp"><img data-eye="${a.id}" src="#" alt="${A}"><img class="top" data-eye="${b.id}" src="#" alt="${B}" style="opacity:${state.eyeOp != null ? state.eyeOp : 0.5}"></div>
    <div class="row" style="margin-top:10px"><span class="small muted">${shortDate(A)}</span><input type="range" min="0" max="1" step="0.01" value="${state.eyeOp != null ? state.eyeOp : 0.5}" data-on="eye-op" style="flex:1"><span class="small muted">${shortDate(B)}</span></div>
    <div class="small muted" style="margin-top:6px">밀면 두 사진이 겹쳐 바뀌어요. 거리·조명이 다르면 변화가 아니라 착시일 수 있어요. ${eyeDelta(A, B)}</div>`;
}
function eyeDelta(A, B) {
  const ib = (DB.inbody || []).slice().sort((x, y) => x.date < y.date ? -1 : 1), near = d => ib.filter(x => x.date <= d).pop();
  const a = near(A), b = near(B); if (!a || !b || a === b) return '';
  const f = (k, l, u) => a[k] != null && b[k] != null ? `${l} ${r1(b[k] - a[k]) > 0 ? '+' : ''}${r1(b[k] - a[k])}${u}` : '';
  return `같은 기간 인바디: ${[f('weight', '체중', 'kg'), f('muscle', '골격근', 'kg'), f('fatPct', '체지방률', '%p')].filter(Boolean).join(', ')}.`;
}
/* the prompt: everything Claude needs to continue from last time without memory */
function eyePrompt() {
  const ds = eyeDates(), cur = ds[ds.length - 1], prev = ds.length > 1 ? ds[ds.length - 2] : null;
  const pf = DB.settings.profile || {}, ib = (DB.inbody || []).slice().sort((x, y) => x.date < y.date ? -1 : 1), li = ib[ib.length - 1];
  const ev = (DB.eyeEval || []).slice().sort((a, b) => a.date < b.date ? -1 : 1), lastEv = ev[ev.length - 1];
  const since = lastEv ? lastEv.date : addDays(today(), -27);
  // same numbers as the analysis tab: last 2 weeks per week, delt/arm heads included
  const BR = buildReport(), wk = m => r1(BR.mv14.dW[m] || 0);
  const RW = regionWeekly(BR.mv14.ratio), heads = ['deltF', 'deltS', 'deltR', 'biceps', 'triceps'].filter(k => RW[k]).map(k => `${REGIONS[k]} ${r1(RW[k])}`).join(', ');
  const P = progression(), up = P.filter(r => r.status === 'up').slice(0, 6).map(r => r.name), flat = P.filter(r => r.status === 'flat' || r.status === 'down').slice(0, 6).map(r => r.name);
  const top = {}; for (const x of setsBetween(since, today())) if (!isCardioSet(x) && x.m !== '코어') top[x.eq] = (top[x.eq] || 0) + 1;
  const used = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([id]) => { const e = eqOrRecord(id) || {}; return [/^(내 기구|프리웨이트|맨몸|케이블)$/.test(e.brand || '') ? '' : e.brand, e.name].filter(Boolean).join(' '); });
  const pos = d => eyeOf(d).map(x => poseName(x.pose)).join('·');
  const L = [];
  L.push('오운완 눈바디 평가를 부탁해요. 내 기록과 사진을 보고 이어서 평가해 주세요.', '');
  L.push(`[사진] 이번 ${cur} (${pos(cur)})${prev ? ` / 지난번 ${prev} (${pos(prev)})` : ''} — 첨부 순서: 이번 사진들${prev ? ', 그다음 지난번 사진들' : ''}`);
  L.push('상체만 찍었어요(정면·후면). 하체는 평가에서 빼 주세요.');
  L.push(`[나] ${pf.sex === 'f' ? '여' : pf.sex === 'm' ? '남' : '성별 미입력'}${pf.birth ? ` · ${pf.birth}년생` : ''}${pf.height ? ` · ${pf.height}cm` : ''} · 목표: ${GOALS[goalKey()] ? GOALS[goalKey()].l : '미설정'}${backSafe() ? ' · 허리가 안 좋아 바벨 스쿼트·데드리프트·바벨 로우는 안 함' : ''}`);
  if (li) { const p0 = ib.filter(x => x.date <= since).pop(); L.push(`[인바디] ${li.date}: 체중 ${li.weight ?? '-'}kg, 골격근 ${li.muscle ?? '-'}kg, 체지방률 ${li.fatPct ?? '-'}%${p0 && p0 !== li ? ` (${p0.date} 대비 체중 ${r1(li.weight - p0.weight)}, 골격근 ${r1(li.muscle - p0.muscle)}, 체지방률 ${r1(li.fatPct - p0.fatPct)})` : ''}`); }
  L.push(`[부위별 주간 세트(직접, 최근 2주)] ${STRENGTH_MUSCLES.map(m => `${mName(m)} ${wk(m)}`).join(', ')}${heads ? ` / 세부: ${heads}` : ''}`);
  if (up.length) L.push(`[무게 느는 종목] ${up.join(', ')}`);
  if (flat.length) L.push(`[정체·하락 종목] ${flat.join(', ')}`);
  if (used.length) L.push(`[${lastEv ? '지난 평가 이후' : '최근 4주'} 많이 한 기구] ${used.join(', ')}`);
  if (lastEv) L.push('', `[지난 평가 ${lastEv.date}]`, lastEv.text.trim());
  L.push('', '[요청]', '1. 체지방률 추정 범위와 그렇게 본 이유', '2. 좋은 부위', '3. 부족한 부위', lastEv ? '4. 지난 평가 이후 달라진 점과, 지난번 추천을 내 기록상 실제로 했는지' : '4. 전체 균형(좌우·앞뒤)', '5. 추천 운동 2–3개: 내가 쓰는 기구 안에서, 이유와 근거(실제 연구만, 저자·연도)', '6. 다음 촬영 때 맞출 조건', '사진 조건(조명·각도·펌핑) 때문에 판단이 어려운 건 범위나 "판단 보류"로 말해 주세요. 한국어로, 짧게.');
  return L.join('\n');
}
function eyeAskHtml() {
  const ds = eyeDates(), cur = ds[ds.length - 1], prev = ds.length > 1 ? ds[ds.length - 2] : null;
  const dl = d => eyeOf(d).map(x => `<a class="btn sm" data-eye-dl="${x.id}" download="눈바디-${d}-${poseName(x.pose)}.jpg" href="#">${shortDate(d)} ${poseName(x.pose)}</a>`).join('');
  return `<button class="btn primary block" style="padding:14px" data-act="eye-send">Claude로 보내기 · 사진 ${eyeOf(cur).length + (prev ? eyeOf(prev).length : 0)}장 + 질문</button>
    <div class="small muted" style="margin:6px 0 14px">공유 창에서 Claude 앱을 고르면 사진과 질문이 한 번에 들어가요. 질문이 빠지면 길게 눌러 붙여넣기 하세요(복사돼 있어요).</div>
    <details class="fold"><summary>직접 하기 (공유가 안 될 때)</summary>
    <ol class="eye-steps">
    <li><b>질문 복사</b> — 지난 평가, 인바디, 운동 기록이 다 들어 있어요.<button class="btn primary block" style="margin-top:8px" data-act="eye-copy">질문 복사</button></li>
    <li><b>Claude 열기</b> — 새 대화에 붙여넣으세요.<a class="btn block" style="margin-top:8px" href="https://claude.ai/new" target="_blank" rel="noopener">Claude 열기</a></li>
    <li><b>사진 첨부</b> — 이번${prev ? '과 지난번' : ''} 사진을 같이 올리세요. 앱에서 찍은 사진은 아래에서 저장할 수 있어요.<div class="eye-dls">${dl(cur)}${prev ? dl(prev) : ''}</div></li></ol></details>
    <div class="sec-h" style="margin-top:14px"><h2 style="font-size: 15px">받은 평가 붙여넣기</h2></div>
    <textarea id="eye-ev" rows="6" placeholder="Claude의 답을 여기에 붙여넣기. 저장하면 다음 평가 때 같이 넘어가요"></textarea><button class="btn primary block" style="margin-top:8px" data-act="eye-ev-save" data-d="${cur}">평가 저장</button>
    <div class="small muted">사진은 Claude에 직접 올릴 때만 앱 밖으로 나가요.</div>`;
}
/* one tap: the question and the photos (this time + last time) go to Claude together through the share sheet.
   The question is also copied, because some apps keep only the pictures from a share. */
async function eyeSend() {
  const ds = eyeDates(), cur = ds[ds.length - 1], prev = ds.length > 1 ? ds[ds.length - 2] : null;
  const list = [...eyeOf(cur), ...(prev ? eyeOf(prev) : [])], text = eyePrompt();
  try { await navigator.clipboard.writeText(text); } catch (e) {}
  const pics = []; for (const x of list) { const u = await eyeGet(x.id); if (u) pics.push({ x, u, name: `눈바디-${x.date}-${poseName(x.pose)}.jpg` }); }
  try {
    if (isNative && P.Share && P.Filesystem) {
      const files = [];
      for (const p of pics) { const r = await P.Filesystem.writeFile({ path: p.name, data: p.u.split(',')[1], directory: 'CACHE' }); files.push(r.uri); }
      await P.Share.share({ title: '눈바디 평가', text, files, dialogTitle: 'Claude 앱을 고르세요' });
      return 'shared';
    }
    const files = await Promise.all(pics.map(async p => new File([await (await fetch(p.u)).blob()], p.name, { type: 'image/jpeg' })));
    if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ title: '눈바디 평가', text, files }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  return 'nosupport';
}
async function eyeDlHydrate() { for (const a of document.querySelectorAll('a[data-eye-dl]')) { const u = await eyeGet(a.dataset.eyeDl); if (u) a.href = u; } }
/* exercise history: best estimated max per session as a line, and every past session listed */
function eqHistHtml(id) {
  const e = eqById(id) || eqOrRecord(id) || { name: id }, u = unitFor(id);
  const by = {}; for (const x of allSets()) if (x.eq === id && !isCardioSet(x)) (by[x.date] = by[x.date] || []).push(x);
  const ks = Object.keys(by).sort();
  if (!ks.length) return '<div class="empty">아직 기록이 없어요</div>';
  const pts = ks.map(k => ({ k, v: Math.max(...by[k].map(setE1)), top: by[k].reduce((a, x) => setKg(x) > setKg(a) || (setKg(x) === setKg(a) && +x.r > +a.r) ? x : a) }));
  const bw = pts.every(p => !(p.v > 0));
  let chart = '';
  if (!bw && pts.length >= 2) {
    const W = 320, H = 140, P = 8, vs = pts.map(p => fromKg(p.v, u)), lo = Math.min(...vs), hi = Math.max(...vs), rg = Math.max(1, hi - lo);
    const t0 = Date.parse(ks[0]), t1 = Date.parse(ks[ks.length - 1]), X = k => P + (W - 2 * P) * (t1 > t0 ? (Date.parse(k) - t0) / (t1 - t0) : 0.5), Y = v => H - P - (H - 2 * P - 16) * (v - lo) / rg;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.k).toFixed(1)},${Y(fromKg(p.v, u)).toFixed(1)}`).join('');
    const best = pts.reduce((a, p) => p.v > a.v ? p : a);
    chart = `<svg class="eqh-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="추정 최대 변화"><path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pts.map(p => `<circle cx="${X(p.k).toFixed(1)}" cy="${Y(fromKg(p.v, u)).toFixed(1)}" r="${p === best ? 4.5 : 3}" fill="${p === best ? 'var(--mark)' : 'var(--acc)'}"/>`).join('')}<text x="${X(best.k).toFixed(1)}" y="${(Y(fromKg(best.v, u)) - 9).toFixed(1)}" text-anchor="middle" class="eqh-lbl">${trimNum(r1(fromKg(best.v, u)))}</text></svg>
      <div class="row between small muted"><span>${shortDate(ks[0])}</span><span>추정 최대 (${u})</span><span>${shortDate(ks[ks.length - 1])}</span></div>`;
  }
  const first = pts[0], last = pts[pts.length - 1], ch = !bw && pts.length >= 2 ? last.v / first.v - 1 : null;
  const head = `<div class="eqh-head"><div><div class="small muted">${pts.length}번 · ${shortDate(ks[0])}부터</div><b>${bw ? `최고 ${Math.max(...pts.map(p => Math.max(...by[p.k].map(x => +x.r))))}회` : `최고 ${trimNum(r1(fromKg(Math.max(...pts.map(p => p.v)), u)))}${u}`}</b></div>${ch != null ? `<div class="eqh-ch ${ch >= 0.01 ? 'up' : ch <= -0.03 ? 'down' : ''}">${ch >= 0 ? '+' : ''}${Math.round(ch * 100)}%<span>첫 기록 대비</span></div>` : ''}</div>`;
  const list = ks.slice().reverse().map(k => `<button class="eqh-row" data-act="goto-day" data-tab="workout" data-k="${k}"><span class="d">${esc(dateLabel(k))}</span><span class="s">${esc(setsTxt(by[k]))}</span></button>`).join('');
  return `${head}${chart}${(DB.eqNote || {})[id] ? `<div class="small muted" style="margin-top:8px">메모: ${esc(DB.eqNote[id])}</div>` : ''}<div class="eqh-list">${list}</div>`;
}
function openEqHist(id) { const e = eqById(id) || eqOrRecord(id) || {}; openSheet([e.brand, '기록'].filter(Boolean).join(' '), e.name || '', eqHistHtml(id), { kind: 'eqhist', eq: id }); }
function viewBody() {
  const all = DB.inbody.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const list = all.filter(e => e.weight != null || e.muscle != null || e.fatKg != null); // a photo-only record has nothing to analyse
  const last = list[list.length - 1], prev = list[list.length - 2], first = list[0];
  const delta = (cur, base, key, inv) => {
    if (!cur || !base || cur[key] == null || base[key] == null) return '';
    const d = r1(cur[key] - base[key]); const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
    return `<span class="delta ${cls} ${inv ? 'inv' : ''}">${d > 0 ? '▲' : d < 0 ? '▼' : '–'} ${Math.abs(d)}</span>`;
  };
  const BV = ['ib', 'eye', 'wt'].includes(state.bodyView) ? state.bodyView : 'ib';
  let h = `<div class="seg recseg">${[['ib', '인바디'], ['eye', '눈바디'], ['wt', '체중·식단']].map(([v, l]) => `<button class="${BV === v ? 'on' : ''}" data-act="body-view" data-v="${v}">${l}</button>`).join('')}</div>`;
  if (BV === 'eye') return h + eyeHtml();
  if (BV === 'wt') return h + goalCardHtml(list) + macroCardHtml() + weightCardHtml() + (SHOW_DIET ? analysisParts().diet || '' : '');
  if (last) h += latestInbodyHtml(last, prev, delta);
  if (last) h += inbodyAnalysisHtml(list);
  if (last) {
    const series = [['weight', '체중 (kg)', 'var(--m-chest)'], ['muscle', '골격근량 (kg)', 'var(--m-shoulder)'], ['fatPct', '체지방률 (%)', 'var(--m-back)']];
    for (const [key, label, color] of series) {
      const pts = list.filter(e => e[key] != null).map(e => ({ date: e.date, y: +e[key], tip: `${shortDate(e.date)} · ${trimNum(e[key])}` }));
      if (pts.length >= 2) h += `<section class="card" style="margin-top:10px"><h3>${label}</h3>${lineChart(pts, { color, aria: label + ' 추이' })}</section>`;
    }
  }
  h += `<div class="sec-h"><h2>인바디 / 체중 기록</h2></div>` + profileHtml() + `<section class="card" style="margin-top:10px">
    <div class="photo-pick"><div class="pv" id="ib-pv">${state.ibPhoto ? `<img src="${state.ibPhoto}" alt="">` : '사진'}</div>
      <div><div class="row" style="gap:6px;flex-wrap:wrap"><label class="btn sm" for="ib-file"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg> 찍기</label><label class="btn sm" for="ib-file-album"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg> 앨범에서 고르기</label></div>
        <input type="file" id="ib-file" accept="image/*" capture="environment" class="hidden" data-on="ib-file">
        <input type="file" id="ib-file-album" accept="image/*" class="hidden" data-on="ib-file">
      <div class="note" style="margin-top:6px">결과지를 찍으면 숫자를 자동으로 읽어서 아래 칸에 채워요. 결과지 전체가 반듯하게, 그림자 없이 나오게 찍어주세요.</div></div></div>
    <div id="ib-ocr" class="ocrstat ${(state.ibOcr || {}).cls || ''}">${(state.ibOcr || {}).msg || ''}</div>
    <div class="grid2"><div class="field"><label>측정일</label><input type="date" id="ib-date" value="${(state.ibForm || {})['ib-date'] || state.date}"></div>
      <div class="field"><label>체중 (kg)</label><input type="number" inputmode="decimal" id="ib-w" placeholder="72.5" ${ibVal('ib-w')}></div></div>
    <div class="grid3"><div class="field"><label>골격근량</label><input type="number" inputmode="decimal" id="ib-m" placeholder="kg" ${ibVal('ib-m')}></div>
      <div class="field"><label>체지방량</label><input type="number" inputmode="decimal" id="ib-fk" placeholder="kg" ${ibVal('ib-fk')}></div>
      <div class="field"><label>체지방률</label><input type="number" inputmode="decimal" id="ib-fp" placeholder="%" ${ibVal('ib-fp')}></div></div>
    <div class="note">체중과 체지방량을 넣으면 체지방률은 비워도 자동 계산돼요.</div>
    <details class="more" id="ib-more" ${Object.keys(state.ibForm || {}).some(k => k.startsWith('ib-x-')) ? 'open' : ''}><summary>결과지의 다른 항목도 넣기 · 선택</summary>
      <div class="grid3">${IB_EXTRA.map(([k, l, u]) => `<div class="field"><label>${l}${u ? ` <span class="muted">${u}</span>` : ''}</label><input type="number" inputmode="decimal" step="any" id="ib-x-${k}" ${ibVal('ib-x-' + k)}></div>`).join('')}</div>
      <div class="flabel" style="margin-top:12px">부위별 근육량 (kg) · 결과지의 "부위별 근육분석"</div>
      <div class="grid3">${IB_SEG.map(([k, l]) => `<div class="field" style="margin-top:4px"><label>${l}</label><input type="number" inputmode="decimal" step="any" id="ib-x-${k}" ${ibVal('ib-x-' + k)}></div>`).join('')}</div>
      <div class="note">넣은 만큼 분석이 늘어나요: 내장지방·복부지방률(뱃살), 세포외수분비(붓기·염증), 위상각(근육 상태), 팔·다리 근육량(좌우 균형·근감소 기준).</div>
    </details>
    <button class="btn primary block" style="margin-top:12px;padding:13px" data-act="ib-save">기록 저장</button>
  </section>`;
  if (all.length) {
    h += `<section class="card" style="margin-top:10px"><h3>히스토리</h3>${all.slice().reverse().map(e => `<div class="ibrow">
      <button class="th" ${e.hasPhoto ? `data-act="ib-photo" data-id="${esc(e.id)}"` : ''}>${e.hasPhoto && PHOTOS[e.id] ? `<img src="${PHOTOS[e.id]}" alt="결과지">` : '—'}</button>
      <div class="main"><div class="dt">${esc(e.date)}</div><div class="nums">${[e.weight != null ? `체중 ${trimNum(e.weight)}` : '', e.muscle != null ? `골격근 ${trimNum(e.muscle)}` : '', e.fatKg != null ? `체지방 ${trimNum(e.fatKg)}kg` : '', e.fatPct != null ? `${trimNum(e.fatPct)}%` : ''].filter(Boolean).join(' · ') || '사진만'}${IB_EXTRA.concat(IB_SEG).filter(([k]) => e[k] != null).length ? ` <span class="muted">+${IB_EXTRA.concat(IB_SEG).filter(([k]) => e[k] != null).length}항목</span>` : ''}</div></div>
      <button class="x" data-act="ib-del" data-id="${esc(e.id)}" aria-label="삭제">×</button></div>`).join('')}</section>`;
  }
  return h;
}
function compressImage(file, maxW, q) {
  return new Promise(res => {
    const rd = new FileReader();
    rd.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, maxW / img.width), w = Math.round(img.width * sc), h = Math.round(img.height * sc);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        try { res(cv.toDataURL('image/jpeg', q)); } catch (e) { res(null); }
      };
      img.onerror = () => res(null); img.src = ev.target.result;
    };
    rd.onerror = () => res(null); rd.readAsDataURL(file);
  });
}
