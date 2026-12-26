/* 오운완 — 식단·기록(달력) 탭. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   8. VIEW — 식단
   ===================================================================== */
const SLOTS = ['아침', '점심', '저녁', '간식'];
function defaultSlot() { const h = new Date().getHours(); return h < 10 ? '아침' : h < 15 ? '점심' : h < 21 ? '저녁' : '간식'; }

function viewDiet() {
  const d = dayRO(state.date), G = DB.settings.goals, t = mealTotals(d.meals);
  const bw = latestBodyweight();
  const bar = (v, g) => { const p = g > 0 ? v / g : 0; return `<div class="meter ${p > 1.05 ? 'over' : ''}"><i style="width:${Math.min(100, p * 100)}%"></i></div>`; };
  let h = `<section class="card">
    <div class="row between"><div class="kcalhero"><span class="big">${fmtInt(t.k)}</span><span class="of">/ ${fmtInt(G.kcal)} kcal</span></div>
      <span class="small muted">${G.kcal - t.k >= 0 ? `${fmtInt(G.kcal - t.k)} 남음` : `${fmtInt(t.k - G.kcal)} 초과`}</span></div>
    ${bar(t.k, G.kcal)}
    <div class="macro"><div class="row"><span class="l">단백질</span><span class="v num">${r1(t.p)} / ${G.p}g${bw ? ` <span class="muted">(${r1(t.p / bw)}g/kg)</span>` : ''}</span></div>${bar(t.p, G.p)}</div>
    <div class="macro"><div class="row"><span class="l">탄수화물</span><span class="v num">${r1(t.c)} / ${G.c}g</span></div>${bar(t.c, G.c)}</div>
    <div class="macro"><div class="row"><span class="l">지방</span><span class="v num">${r1(t.f)} / ${G.f}g</span></div>${bar(t.f, G.f)}</div>
    <div class="row" style="margin-top:10px"><button class="btn sm ghost" data-act="settings" data-focus="goals">목표 수정</button><span class="small muted" style="margin-left:auto">값은 공개 영양DB 기준 근사치</span></div>
  </section>`;
  // one-tap repeat of yesterday (people mostly eat the same few things)
  const y = dayRO(addDays(state.date, -1)), ym = y.meals || [];
  if (ym.length && !(d.meals || []).length) {
    const yt = mealTotals(ym);
    h += `<button class="btn block" style="margin-top:10px;padding:12px" data-act="meal-copy-yday">↻ 어제 식단 그대로 · ${ym.length}개 · ${fmtInt(yt.k)}kcal</button>`;
  }
  for (const slot of SLOTS) {
    const items = (d.meals || []).filter(m => (m.slot || '간식') === slot);
    const st = mealTotals(items);
    const ys = ym.filter(m => (m.slot || '간식') === slot);
    h += `<section class="card slot">
      <div class="row between"><h3 style="margin:0">${slot}</h3><span class="small muted num">${items.length ? `${fmtInt(st.k)}kcal · 단 ${r1(st.p)}g` : ''}</span></div>
      ${items.map(m => `<div class="item"><div class="main" data-act="meal-edit" data-id="${esc(m.id)}"><div class="nm">${esc(m.name)}</div>
        <div class="mm">${esc(qtyLabel(m))} · 단 ${r1(m.p)} · 탄 ${r1(m.c)} · 지 ${r1(m.f)}</div></div>
        <span class="kc">${fmtInt(m.k)}</span><button class="x" data-act="meal-del" data-id="${esc(m.id)}" aria-label="삭제">×</button></div>`).join('')}
      <div class="grid2" style="margin-top:8px;${!items.length && ys.length && d.meals.length ? '' : 'grid-template-columns:1fr'}">
        <button class="btn sm" data-act="food-open" data-slot="${slot}">+ ${slot} 추가</button>
        ${!items.length && ys.length && d.meals.length ? `<button class="btn sm ghost" data-act="meal-copy-slot" data-slot="${slot}">↻ 어제 ${slot} (${fmtInt(mealTotals(ys).k)}kcal)</button>` : ''}
      </div>
    </section>`;
  }
  return h;
}
function qtyLabel(m) {
  if (m.mode === 'g') return `${trimNum(m.qty)}g`;
  const f = foodById(m.fid);
  return `${trimNum(m.qty || 1)} × ${f ? f.s : '1인분'}`;
}

/* ---------- food picker ---------- */
function openFoodPicker(slot) {
  state.sheet = { kind: 'food', slot: slot || defaultSlot(), q: '', cat: DB.recentFoods.length ? '최근' : '전체' };
  openSheet('음식 추가', `${state.sheet.slot}`, foodPickerHtml(), state.sheet);
  renderFoodList();
}
function foodPickerHtml() {
  const S = state.sheet;
  const cats = ['최근', '내 음식', '전체'].concat(FOOD_CATS);
  return `<div class="seg">${SLOTS.map(s => `<button class="${S.slot === s ? 'on' : ''}" data-act="food-slot" data-v="${s}">${s}</button>`).join('')}</div>
    <div class="search" style="margin-top:10px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="fq" type="search" placeholder="음식 검색 (예: 닭가슴살, 김밥)" value="${esc(S.q)}" data-on="fq" autocomplete="off"></div>
    <div class="chips" style="margin-top:8px">${cats.map(c => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="food-cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div id="foodlist" style="margin-top:6px"></div>
    <button class="btn block" style="margin-top:10px" data-act="food-custom">+ 목록에 없는 음식 직접 입력</button>`;
}
function renderFoodList() {
  const S = state.sheet, box = $('#foodlist'); if (!box || !S) return;
  const q = norm(S.q);
  let list;
  if (q) list = allFoods().filter(f => matchQ(f.n + ' ' + f.cat, q));
  else if (S.cat === '최근') list = DB.recentFoods.map(foodById).filter(Boolean);
  else if (S.cat === '내 음식') list = DB.customFoods;
  else if (S.cat === '전체') list = allFoods();
  else list = allFoods().filter(f => f.cat === S.cat);
  box.innerHTML = list.length ? list.slice(0, 80).map(f => `<div class="foodrow" data-act="food-pick" data-id="${esc(f.id)}">
      <div class="main"><div class="nm">${esc(f.n)}</div><div class="mm">${esc(f.s)} · 단 ${f.p} · 탄 ${f.c} · 지 ${f.f}</div></div>
      <span class="kc">${fmtInt(f.k)}kcal</span></div>`).join('')
    : `<div class="empty" style="margin-top:8px">${S.cat === '최근' && !q ? '최근 먹은 음식이 여기에 쌓여요.' : S.cat === '내 음식' && !q ? '직접 입력해 저장한 음식이 여기에 보여요.' : '검색 결과가 없어요. 아래에서 직접 입력하세요.'}</div>`;
}
function openFoodAmount(fid, editId) {
  const f = foodById(fid); if (!f && !editId) return;
  const ed = editId ? dayRO(state.date).meals.find(m => m.id === editId) : null;
  const base = f || { n: ed.name, s: '1회', g: null, k: ed.k / (ed.qty || 1), p: ed.p / (ed.qty || 1), c: ed.c / (ed.qty || 1), f: ed.f / (ed.qty || 1) };
  const mode = ed ? (ed.mode || 'srv') : 'srv';
  const qty = ed ? ed.qty : (mode === 'g' ? base.g : 1);
  const slot = ed ? ed.slot : (state.sheet && state.sheet.slot) || defaultSlot();
  state.sheet = { kind: 'amount', fid, editId: editId || null, mode, qty, slot, base };
  openSheet(ed ? '식단 수정' : '양 선택', base.n, amountHtml(), state.sheet);
}
function amountHtml() {
  const S = state.sheet, b = S.base;
  const step = S.mode === 'g' ? 10 : 0.5;
  return `<div class="small muted">1회 제공량: ${esc(b.s)}${b.g ? ` = ${b.g}g` : ''} · ${fmtInt(b.k)}kcal</div>
    ${b.g ? `<div class="seg" style="margin-top:10px"><button class="${S.mode === 'srv' ? 'on' : ''}" data-act="amt-mode" data-v="srv">인분/개</button><button class="${S.mode === 'g' ? 'on' : ''}" data-act="amt-mode" data-v="g">그램(g)</button></div>` : ''}
    <div class="field"><label>${S.mode === 'g' ? '먹은 양 (g)' : '먹은 양 (× ' + esc(b.s) + ')'}</label>
      <div class="stepper"><button data-act="amt-step" data-d="${-step}">−</button>
      <input id="amt-q" type="number" inputmode="decimal" step="any" min="0" value="${trimNum(S.qty)}" data-on="amt-q">
      <button data-act="amt-step" data-d="${step}">+</button></div></div>
    <div class="infobox" style="margin-top:12px" id="amt-prev">${amountPreview()}</div>
    <div class="field"><label>끼니</label><div class="seg">${SLOTS.map(s => `<button class="${S.slot === s ? 'on' : ''}" data-act="amt-slot" data-v="${s}">${s}</button>`).join('')}</div></div>
    <button class="btn primary block" style="margin-top:14px;padding:13px" data-act="amt-save">${S.editId ? '수정 저장' : '추가하기'}</button>
    ${S.editId ? '' : `<button class="btn ghost block" style="margin-top:6px" data-act="food-back">← 목록으로</button>`}`;
}
function amountFactor() { const S = state.sheet; const q = +S.qty || 0; return S.mode === 'g' ? q / S.base.g : q; }
function amountPreview() {
  const S = state.sheet, b = S.base, x = amountFactor();
  return `<b class="num">${fmtInt(b.k * x)} kcal</b> · 단백질 ${r1(b.p * x)}g · 탄수 ${r1(b.c * x)}g · 지방 ${r1(b.f * x)}g`;
}
function openCustomFood() {
  const slot = (state.sheet && state.sheet.slot) || defaultSlot();
  state.sheet = { kind: 'cfood', slot };
  openSheet('직접 입력', '새 음식', `
    <div class="field"><label>음식 이름</label><input id="cf-n" placeholder="예: 회사 구내식당 정식"></div>
    <div class="grid2"><div class="field"><label>1회 제공량 표시</label><input id="cf-s" placeholder="예: 1인분, 1개" value="1인분"></div>
      <div class="field"><label>그램 · 선택</label><input id="cf-g" type="number" inputmode="decimal" placeholder="예: 300"></div></div>
    <div class="grid2"><div class="field"><label>칼로리 (kcal)</label><input id="cf-k" type="number" inputmode="decimal"></div>
      <div class="field"><label>단백질 (g)</label><input id="cf-p" type="number" inputmode="decimal"></div></div>
    <div class="grid2"><div class="field"><label>탄수화물 (g)</label><input id="cf-c" type="number" inputmode="decimal"></div>
      <div class="field"><label>지방 (g)</label><input id="cf-f" type="number" inputmode="decimal"></div></div>
    <div class="note">포장지 영양성분표 값을 그대로 넣으면 가장 정확해요. 칼로리를 비우면 단·탄·지로 계산해요(4·4·9kcal/g).</div>
    <label class="row" style="margin-top:12px;gap:8px"><input type="checkbox" id="cf-save" checked style="width:auto"> 내 음식 목록에 저장</label>
    <button class="btn primary block" style="margin-top:14px;padding:13px" data-act="cf-add">${esc(slot)}에 추가</button>`, state.sheet);
}

/* =====================================================================
   9. VIEW — 기록 (calendar)
   ===================================================================== */
/* top of 기록: today's activity and this week's training time, in the read-at-a-glance style of a health app */
function milesHtml() {
  const L = milestones(); if (!L.some(M => M.v > 0)) return '';
  return `<section class="card miles"><div class="rc-h"><b>누적 등급</b><span>브론즈 → 실버 → 골드 → 플래티넘 → 다이아</span></div>${L.map(M => `<div class="mile">
    <i class="medal" style="background:${M.t >= 0 ? TIERS[M.t][1] : 'var(--line)'}"></i><div class="ml"><b>${esc(M.l)} <em>${M.t >= 0 ? TIERS[M.t][0] : '도전 중'}</em></b>
    <span class="bar"><i style="width:${(M.frac * 100).toFixed(1)}%;background:${M.next ? TIERS[Math.min(4, M.t + 1)][1] : TIERS[4][1]}"></i></span>
    <small>${trimNum(Math.round(M.v * 10) / 10)}${M.u}${M.next ? ` · ${TIERS[M.t + 1][0]}까지 ${trimNum(Math.round((M.next - M.v) * 10) / 10)}${M.u}` : ' · 최고 등급'}</small></div></div>`).join('')}</section>`;
}
function activityHtml() {
  if (typeof stepsMaybe === 'function') setTimeout(stepsMaybe, 0);
  const t = today(), E = bodyEnergy(), x = dayExercise(t, E.bw), st = dayRO(t).steps || 0, hasSteps = hcOn() && ((DB.settings.hc || {}).ok || []).includes('steps');
  // strength time + walking/running time (walked minutes from the steps, or logged cardio, whichever is more)
  const mins = Math.round(x.strMin + Math.max(x.carMin, dayRO(t).amin || 0)), G = { st: 6000, min: 60, k: 500 }, kc = Math.max(dayRO(t).akcal || 0, x.total); // Samsung's active calories when there are any (walking counts there)
  const rows = [hasSteps ? ['st', fmtInt(st), '걸음', st / G.st] : null, ['min', fmtInt(mins), '분', mins / G.min], ['k', fmtInt(kc), 'kcal', kc / G.k]].filter(Boolean);
  const ring = (i, f) => { const r = 44 - i * 11, c = 2 * Math.PI * r, v = Math.min(1, f || 0); return `<circle class="rb" r="${r}" cx="50" cy="50"/>${v > 0.005 ? `<circle class="rf r${i}" r="${r}" cx="50" cy="50" stroke-dasharray="${(c * v).toFixed(1)} ${c.toFixed(1)}"/>` : ''}`; };
  const ICO = { st: '<path d="M8 16c-2 0-3-2-3-4 0-3 2-7 4-7s2 3 2 5-1 6-3 6zM15 20c-1.5 0-2.5-1.5-2.5-3s1.5-4 3-4 2 2 2 3.5-1 3.5-2.5 3.5z"/>', min: '<circle cx="12" cy="12" r="7"/><path d="M12 8v4l2.5 2"/>', k: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 2 0-2-1-4 0-6z"/>' };
  // this week, Sunday to Saturday: strength + cardio minutes per day
  const sun = addDays(t, -fromKey(t).getDay()), wk = [];
  for (let i = 0; i < 7; i++) { const k = addDays(sun, i), d = k <= t ? dayExercise(k, E.bw) : null; wk.push({ k, min: d ? d.strMin + d.carMin : 0, kc: d ? d.total : 0, n: d ? (d.strMin ? 1 : 0) + (dayRO(k).sets || []).filter(isCardioSet).length : 0 }); }
  const wMin = wk.reduce((a, d) => a + d.min, 0), wN = wk.reduce((a, d) => a + d.n, 0), wK = wk.reduce((a, d) => a + d.kc, 0), top = Math.max(30, ...wk.map(d => d.min));
  const hm = `${Math.floor(wMin / 60)}:${String(Math.round(wMin % 60)).padStart(2, '0')}`;
  return `<section class="card act-card"><div class="ac-l"><div class="ac-h">오늘 활동</div>
      ${rows.map(([c, v, u]) => `<div class="ac-row"><i class="aci ${c}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICO[c]}</svg></i><b class="num">${v}</b><small>${u}</small></div>`).join('')}</div>
      <svg class="ac-ring" viewBox="0 0 100 100" aria-hidden="true">${rows.map((r, i) => ring(i, r[3])).join('')}</svg></section>
    <section class="card act-card wk"><div class="ac-l"><div class="ac-h">이번 주 운동</div><div class="ac-big num">${hm}</div><div class="ac-sub">${wN}번 · ${fmtInt(wK)} kcal</div></div>
      <div class="ac-bars">${wk.map((d, i) => `<div class="${d.k === t ? 'on' : ''} ${d.k > t ? 'fut' : ''}"><i style="height:${d.min ? Math.max(8, d.min / top * 100) : 0}%"></i><span class="${i === 0 ? 'sun' : ''}">${WD[i]}</span></div>`).join('')}</div></section>`;
}
/* the month by muscle: direct sets, compared with the same days of last month */
function monthMusclesHtml(y, m, days, t, nav) {
  const mk = dd => `${y}-${pad(m)}-${pad(dd)}`;
  let h = '';
  const navH = `<div class="sec-h"><h2><button class="iconbtn sm" data-act="cal-move" data-d="-1" aria-label="이전 달">‹</button>${m}월 부위별 세트<button class="iconbtn sm" data-act="cal-move" data-d="1" aria-label="다음 달">›</button></h2></div>`;
  if (nav && (mk(1) > t || !setsBetween(mk(1), mk(days)).some(x => !isCardioSet(x)))) return navH + '<section class="card"><div class="empty">이 달은 근력 기록이 없어요.</div></section>';
    const a = mk(1), b = mk(days) < t ? mk(days) : t;
    if (a <= t) {
      const span = daysBetween(a, b), pm = new Date(y, m - 2, 1), pLast = new Date(y, m - 1, 0).getDate();
      const pStart = `${pm.getFullYear()}-${pad(pm.getMonth() + 1)}-01`, pEnd = addDays(pStart, Math.min(span, pLast - 1));
      const cur = muscleVolume(setsBetween(a, b)).vol, prv = muscleVolume(setsBetween(pStart, pEnd)).vol;
      const tot = STRENGTH_MUSCLES.reduce((x, k) => x + cur[k], 0), ptot = STRENGTH_MUSCLES.reduce((x, k) => x + prv[k], 0);
      const top = Math.max(1, ...STRENGTH_MUSCLES.map(k => cur[k]));
      if (tot) h += `<div class="sec-h"><h2>${nav ? `<button class="iconbtn sm" data-act="cal-move" data-d="-1" aria-label="이전 달">‹</button>` : ''}${m}월 부위별 세트${nav ? `<button class="iconbtn sm" data-act="cal-move" data-d="1" aria-label="다음 달">›</button>` : ''}</h2><span class="aside">${ptot ? `지난달 같은 기간 ${r1(ptot)} → ${r1(tot)}세트 (${tot >= ptot ? '+' : ''}${Math.round((tot - ptot) / ptot * 100)}%)` : '달 합계'}</span></div>
        <section class="card monthmus">${STRENGTH_MUSCLES.map(k => { const v = cur[k], p = prv[k], d = v - p;
          return `<div class="mm"${nav ? ` data-act="my-part" data-m="${k}" style="cursor:pointer"` : ''}><span class="l">${mtag(k)}</span><span class="bar"><i style="width:${(v / top * 100).toFixed(1)}%;background:var(--m-${MKEY[k]})"></i></span><span class="v num">${r1(v)}</span><span class="dlt num ${!ptot ? '' : d > 0.4 ? 'up' : d < -0.4 ? 'dn' : ''}">${ptot ? (Math.abs(d) < 0.5 ? '=' : d > 0 ? `+${r1(d)}` : `${r1(d)}`) : ''}</span></div>`; }).join('')}
          <div class="note">${VOL_NOTE}</div>
          ${(() => { const zero = STRENGTH_MUSCLES.filter(k => !cur[k] && k !== '코어'); return zero.length && span >= 13 ? `<div class="note">이번 달 안 한 부위: ${zero.map(mName).join(' · ')}</div>` : ''; })()}</section>`;
    }
  
  return h;
}
/* the exercises they actually do, by body part: how often, when last, the last top set and where it's heading */
function myExercisesHtml() {
  const t = today(), from = addDays(t, -55), all = setsBetween(from, t).filter(s => !isCardioSet(s));
  if (!all.length) return '';
  const by = {};
  for (const s of all) { const x = by[s.eq] = by[s.eq] || { eq: s.eq, name: s.name, brand: s.brand, m: s.m, days: new Set(), sets: 0, last: '' }; x.days.add(s.date); x.sets++; if (s.date > x.last) x.last = s.date; }
  const rows = Object.values(by), parts = STRENGTH_MUSCLES.filter(m => rows.some(r => r.m === m));
  const cnt = m => rows.filter(r => r.m === m).reduce((a, r) => a + r.days.size, 0);
  let M = state.myM && parts.includes(state.myM) ? state.myM : parts.slice().sort((a, b) => cnt(b) - cnt(a))[0];
  const PG = {}; for (const p of progression({ all: true })) PG[p.eq] = p.status;
  const ST = { up: ['오르는 중', 'good'], flat: ['정체', 'warn'], down: ['내려감', 'warn'] };
  const list = rows.filter(r => r.m === M).sort((a, b) => b.days.size - a.days.size || (a.last < b.last ? 1 : -1));
  const topOf = r => { const S = all.filter(s => s.eq === r.eq && s.date === r.last).sort((a, b) => setKg(b) - setKg(a) || (b.r || 0) - (a.r || 0))[0]; return S ? (+S.w > 0 ? `${trimNum(S.w)}${S.u || 'kg'} × ${S.r}` : `${S.r}회`) : ''; };
  return `<div class="sec-h"><h2>내 운동</h2><span class="aside">최근 8주 · 많이 한 순</span></div>
  <section class="card myex">
    <div class="chips">${parts.map(m => `<button class="chip ${m === M ? 'on' : ''}" data-act="my-part" data-m="${m}">${esc(mName(m))} <span class="num">${rows.filter(r => r.m === m).length}</span></button>`).join('')}</div>
    ${list.map((r, i) => { const st = ST[PG[r.eq]];
      return `<div class="prog-row myex-row" data-act="eq-hist" data-eq="${esc(r.eq)}"><div><div class="nm">${esc(r.name)}</div><div class="sub">${esc([/^(프리웨이트|내 기구|모름)$/.test(r.brand || '') ? '' : r.brand, `${r.days.size}회`, `마지막 ${shortDate(r.last)}`].filter(Boolean).join(' · '))}</div></div>
        <div class="num top">${esc(topOf(r))}</div><div class="st">${st ? `<span class="${st[1]}">${st[0]}</span>` : ''}</div></div>${i === 5 && list.length > 6 ? `<details class="myex-more"><summary>${list.length - 6}개 더 보기</summary>` : ''}`; }).join('')}${list.length > 6 ? '</details>' : ''}
    <div class="small muted" style="margin-top:6px">누르면 그 기구의 전체 기록이 열려요. 추세는 같은 기구로 3번 이상 했을 때부터 보여요.</div>
  </section>`;
}
function viewRecords() {
  const [y, m] = state.calM.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), t = today();
  const RV = state.recView === 'lifts' ? 'lifts' : 'cal';
  const seg = `<div class="seg recseg">${[['cal', '달력'], ['lifts', '종목']].map(([v, l]) => `<button class="${RV === v ? 'on' : ''}" data-act="rec-view" data-v="${v}">${l}</button>`).join('')}</div>`;
  if (RV === 'lifts') return seg + myExercisesHtml() + (analysisParts().lifts || '');
  let h = `${seg}${activityHtml()}${recapStripHtml(state.calM)}<section class="card"><div class="calhead">
      <button class="iconbtn" data-act="cal-move" data-d="-1" aria-label="이전 달"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg></button>
      <h2>${y}년 ${m}월</h2>
      <button class="iconbtn" data-act="cal-move" data-d="1" aria-label="다음 달"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg></button></div>
    <div class="calgrid">${WD.map((w, i) => `<div class="calwd ${i === 0 ? 'sun' : ''}">${w}</div>`).join('')}`;
  for (let i = 0; i < first.getDay(); i++) h += `<div class="calday blank"></div>`;
  let trained = 0, setsN = 0;
  const mk = dd => `${y}-${pad(m)}-${pad(dd)}`, flags = prFlags();
  const nOf = k => (dayRO(k).sets || []).filter(s => !isCardioSet(s)).length;
  const maxN = Math.max(1, ...Array.from({ length: days }, (_, i) => nOf(mk(i + 1))));
  for (let dd = 1; dd <= days; dd++) {
    const k = mk(dd), d = dayRO(k), mus = musclesOfDay(k).all, n = nOf(k);
    if (mus.length) trained++;
    setsN += n;
    const car = (d.sets || []).filter(isCardioSet).reduce((a, s) => a + (+s.mins || 0), 0), carKm = (d.sets || []).filter(isCardioSet).reduce((a, s) => a + (+s.km || 0), 0);
    const pr = (d.sets || []).some(s => flags.has(s.id));
    // darker cell = more sets that day (relative to this month's biggest day)
    const lv = n ? Math.min(4, Math.ceil(n / maxN * 4)) : mus.length ? 1 : 0;
    h += `<div class="calday ${k === t ? 'today' : ''} ${k > t ? 'future' : ''} ${lv ? 'lv' + lv : ''}" data-act="day-open" data-k="${k}" aria-label="${m}월 ${dd}일${mus.length ? ` ${mus.join(', ')} ${n}세트` : ''}">
      <span class="dn">${dd}</span>${pr ? '<span class="prd">PR</span>' : ''}${SHOW_DIET && (d.meals || []).length ? '<span class="meal" title="식단 기록"></span>' : ''}
      ${mus.slice(0, 2).map(mtag).join('')}${mus.length > 2 ? `<span class="more">+${mus.length - 2}</span>` : ''}
      ${n || car ? `<span class="cn num">${n ? `${car ? `<i class="ck">${carKm >= 0.1 ? `${trimNum(r1(carKm))}k` : `${trimNum(car)}′`}</i>` : ''}${n}` : carKm >= 0.1 ? `${trimNum(r1(carKm))}k` : `${trimNum(car)}′`}</span>` : ''}</div>`;
  }
  h += `</div><div class="legend"><span class="lvkey">숫자 = 세트 · 적음 <i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i> 많음</span><span><b class="prd">PR</b> 최고 기록 나온 날</span>${SHOW_DIET ? '<span><span class="dot"></span>식단 기록 있음</span>' : ''}<span><i class="ck">5k</i> 유산소 거리(km)·분 — 근력 없는 날은 숫자 자리에</span><span>날짜를 누르면 그날 요약</span></div></section>`;
  { const mk2 = `${y}-${pad(m)}-01`; if (mk2 <= t && setsBetween(mk2, t).some(x => !isCardioSet(x))) h += `<button class="btn block rp-open" data-act="report-open" data-a="${mk2}" data-b="${mk(days)}" data-t="${m}월">${m}월 리포트 보기</button>`; }
  // streak
  let streakDays = 0, k = t; if (!trainedDay(k)) k = addDays(k, -1);
  // weekly streak = consecutive rolling weeks with ≥1 workout
  let wk = 0; for (let w = 0; w < 52; w++) { const a = addDays(t, -7 * w - 6), b = addDays(t, -7 * w); let any = false; for (let x = a; x <= b; x = addDays(x, 1)) if (trainedDay(x)) { any = true; break; } if (any) wk++; else break; }
  for (let i = 0; i < 400 && trainedDay(k); i++) { streakDays++; k = addDays(k, -1); }
  h += `<div class="tiles" style="margin-top:10px">
    <div class="tile"><div class="k">${m}월 운동한 날</div><div class="v">${trained}<small>일</small></div></div>
    <div class="tile"><div class="k">${m}월 근력 세트</div><div class="v">${fmtInt(setsN)}<small>세트</small></div></div>
    <div class="tile"><div class="k">연속 운동일</div><div class="v">${streakDays}<small>일</small></div></div>
    <div class="tile"><div class="k">주 1회+ 유지</div><div class="v">${wk}<small>주 연속</small></div></div>
  </div>`;
  return h;
}
/* the day's estimated burn, from the InBody when there is one */
function kcalLineHtml(k) {
  const E = bodyEnergy(), x = dayExercise(k, E.bw); if (!x.total) return '';
  const HSk = hrStats(k), how = HSk && x.strMin && HSk.mins >= x.strMin * 0.8 ? `워치 심박 기준 · ${HSk.mins}분 측정` : E.src === 'inbody' ? `인바디 제지방 ${r1(E.ffm)}kg 기준` : E.realBw ? `체중 ${trimNum(E.bw)}kg 기준 · 인바디를 넣으면 더 정확해요` : '평균 체중 기준 · 체중이나 인바디를 넣으면 정확해져요';
  return `<div class="kcalline"><span>운동으로 쓴 칼로리 (추정)</span><b>약 ${fmtInt(x.total)} kcal</b><div class="small muted">${how}${x.carK ? ` · 근력 ${fmtInt(x.strK)} + 유산소 ${fmtInt(x.carK)}` : ''}</div></div>`;
}
/* a day logged afterwards: the set times are typing times, so let them say how long it really took */
function manualTimeHtml(k) {
  const d = dayRO(k), on = d.mins > 0 || d.logOnly;
  return `<div class="mtime"><label class="row" style="gap:8px"><input type="checkbox" ${on ? 'checked' : ''} data-on="mt-on" data-k="${k}" style="width:auto"> 운동 끝나고 기록만 했어요</label>
    ${on ? `<div class="row" style="gap:8px;margin-top:6px"><span class="small">실제 운동 시간</span><input type="number" inputmode="numeric" min="5" max="300" placeholder="예: 70" value="${d.mins || ''}" data-on="mt-min" data-k="${k}" style="width:90px"><span class="small">분</span></div>` : ''}</div>`;
}
function openDaySheet(k, keep) {
  const d = dayRO(k), mus = musclesOfDay(k).all, c = d.check || {};
  const sets = d.sets || [];
  const order = [], groups = {};
  for (const s of sets) { if (!groups[s.eq]) { groups[s.eq] = []; order.push(s.eq); } groups[s.eq].push(s); }
  const t = mealTotals(d.meals);
  let h = `<div class="row" style="flex-wrap:wrap;gap:6px">${mus.length ? mus.map(mtag).join('') : '<span class="small muted">운동 기록 없음</span>'}</div>`;
  if (sets.some(s => !isCardioSet(s))) {
    const R = sessionReport(k), max = Math.max(0, ...Object.values(R.reg));
    h += `<div class="tiles fin-tiles" style="margin-top:10px">${[[R.mins ? `${R.minsEst ? '약 ' : ''}${R.mins}분` : '–', '운동 시간'], [`${R.str.length}`, '세트'], [R.vol ? fmtInt(R.vol) : '–', '볼륨 kg'], [`${R.prs.length}`, 'PR']].map(([v, l]) => `<div class="tile"><div class="k">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
      ${kcalLineHtml(k)}
      ${manualTimeHtml(k)}
      <div class="bodymaps fin-maps">${bodySvg('front', R.reg, max, '앞')}${bodySvg('back', R.reg, max, '뒤')}</div>
      <button class="btn block" style="margin-top:8px" data-act="fin-open-k" data-k="${k}">이날 피드백 보기</button>`;
  }
  { const car = sets.filter(isCardioSet), km = car.reduce((a, s) => a + (+s.km || 0), 0), mn = car.reduce((a, s) => a + (+s.mins || 0), 0);
    // that day's activity, the way a health app shows it: steps, active time, active calories, distance
    const strMin = (() => { try { return dayExercise(k, bodyEnergy().bw).strMin; } catch (e) { return 0; } })();
    const actMin = Math.round(strMin + Math.max(mn, d.amin || 0)), kc = Math.max(d.akcal || 0, (() => { try { return dayExercise(k, bodyEnergy().bw).total; } catch (e) { return 0; } })());
    if (d.steps || d.amin || d.akcal || car.length) h += `<div class="dayact"><div class="da-h">이날 활동</div>
      <div class="da-tiles"><div class="st"><span>걸음 수</span><b class="num">${d.steps ? fmtInt(d.steps) : '–'}</b></div><div class="mn"><span>활동 시간</span><b class="num">${actMin || '–'}<small>${actMin ? '분' : ''}</small></b></div><div class="kc"><span>활동 칼로리</span><b class="num">${kc ? fmtInt(kc) : '–'}<small>${kc ? 'kcal' : ''}</small></b></div></div>
      ${d.dkm || km ? `<div class="da-row"><span>이동한 거리</span><b class="num">${trimNum(Math.max(d.dkm || 0, r1(km)))} km</b></div>` : ''}
      ${car.length ? `<div class="da-row"><span>유산소 기록</span><b>${trimNum(mn)}분${km ? ` · ${trimNum(r1(km))}km` : ''}</b></div>` : ''}
      ${d.steps ? '<div class="da-note">걸음·칼로리는 삼성 헬스에서 · 활동 시간은 근력 운동 + 걸은 시간(분당 40걸음 이상)</div>' : ''}</div>`; }
  if (c.cond || c.sleep || c.sore) h += `<div class="infobox" style="margin-top:10px"><div class="k">컨디션</div>${[c.cond ? `컨디션 ${c.cond}/5` : '', c.sore ? `근육통 ${c.sore}/5` : '', c.sleep ? `수면 ${trimNum(c.sleep)}시간` : ''].filter(Boolean).join(' · ')}</div>`;
  if (order.length) {
    h += `<div class="sec-h"><h2 style="font-size: 15px">운동</h2><span class="aside">${sets.filter(s => !isCardioSet(s)).length ? `${sets.filter(s => !isCardioSet(s)).length}세트` : ''}</span></div>`;
    for (const id of order) {
      const g = groups[id], e = eqById(id) || g[0];
      h += isCardioSet(g[0]) ? Object.values(g.reduce((o, x) => ((o[x.sport || ''] = o[x.sport || ''] || []).push(x), o), {})).map(L => `<div class="infobox"><b>${esc(L[0].sport || e.name)}${L.length > 1 ? ` · ${L.length}번` : ''}</b>${cardioTilesHtml(cardioMerge(L))}${L.length > 1 ? `<div class="clist">${L.map(x => `<div>${esc(cardioLine(x))}</div>`).join('')}</div>` : ''}</div>`).join('')
        : `<div class="infobox"><div class="k">${esc(e.brand || '')} · ${esc(g[0].type || '')}</div><b>${esc(e.name)}</b><div class="small" style="margin-top:2px">${g.map(s => esc(fmtSetFull(s))).join(' / ')}</div></div>`;
    }
  }
  if ((d.meals || []).length) {
    h += `<div class="sec-h"><h2 style="font-size: 15px">식단</h2><span class="aside num">${fmtInt(t.k)}kcal · 단 ${r1(t.p)}g · 탄 ${r1(t.c)}g · 지 ${r1(t.f)}g</span></div>`;
    for (const slot of SLOTS) {
      const it = d.meals.filter(m => (m.slot || '간식') === slot);
      if (it.length) h += `<div class="infobox"><div class="k">${slot}</div>${it.map(m => `${esc(m.name)} <span class="muted">${fmtInt(m.k)}</span>`).join(' · ')}</div>`;
    }
  }
  h += `<div class="grid2" style="margin-top:14px"><button class="btn" data-act="goto-day" data-k="${k}" data-tab="workout">운동 편집</button>${(d.meals || []).length && SHOW_DIET ? `<button class="btn" data-act="goto-day" data-k="${k}" data-tab="diet">식단 편집</button>` : ''}</div>`;
  if (keep && state.sheet && state.sheet.kind === 'day') { setSheetBody(h, true); return; }
  openSheet(fromKey(k).getFullYear() + '년', `${fromKey(k).getMonth() + 1}월 ${fromKey(k).getDate()}일 (${WD[fromKey(k).getDay()]})`, h, { kind: 'day' });
}
