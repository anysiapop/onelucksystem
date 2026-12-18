// The checks, run inside the app page (tests/smoke.js sends this function to the browser). mode: 'desktop' (every flow) or 'phone' (layout).
// Only the fake test user is touched. Returns [{name, ok, info}].
module.exports = async function steps(mode, creds) {
  const R = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true } catch (e) {} await wait(100) } return false };
  const step = async (name, fn) => { try { const r = await fn(); R.push({ name, ok: r !== false && !(typeof r === 'string' && r.startsWith('FAIL')), info: typeof r === 'string' ? r.replace(/^FAIL:? ?/, '') : '' }) } catch (e) { R.push({ name, ok: false, info: e.message }) } };
  const go = async (tab, sub) => { HOME = false; X().sel = { tab, sub }; render(); await wait(150) };
  const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
  const secOf = re => qa('section').find(s => re.test(((s.querySelector('h3') || {}).textContent || '').trim()));

  await step('signs in', async () => {
    if (!(await until(() => typeof Sync !== 'undefined', 8000))) return 'FAIL app did not start';
    if (!Sync.ready) { $('aemail').value = creds.email; $('apass').value = creds.password; $('asign').click() }
    return (await until(() => Sync.ready && Object.keys(X().d).length > 0, 15000)) || 'FAIL data never loaded';
  });
  if (!R[0].ok) return R;
  const t = today();

  if (mode === 'desktop') await step('first sign-in: the old single row is split into core + one row per year', async () => {
    await until(() => false, 800);
    const ps = (await fetch('/__rows').then(r => r.json())).map(r => r.period);
    for (const p of ['core', '2025', '2026', 'archive-before-split']) if (!ps.includes(p)) return 'FAIL no ' + p + ' row (rows: ' + ps.join(', ') + ')';
    return !ps.includes('all') || 'FAIL the old row was not retired';
  });

  // every page renders, with no sideways scrolling on a phone
  for (const [tab] of TABS) for (const [sub, label] of (SUBS[tab] || [[X().sel.sub, tab]])) {
    await step(`${mode}: ${tab} › ${label} renders`, async () => {
      await go(tab, sub);
      const n = qa('section').filter(s => s.offsetParent !== null).length;
      if (!n) return 'FAIL nothing on the page';
      if (mode === 'phone') { const w = document.documentElement.scrollWidth; if (w > innerWidth + 1) return `FAIL page is ${w}px wide on a ${innerWidth}px phone`; }
      return `${n} sections`;
    });
  }
  await step(`${mode}: Enjoyment › Plan an activity slides up, adds to Experiences with a month, and closes`, async () => {
    await go('rhythm', 'work'); if (!$('plsh').hidden) return 'FAIL the planner shows outside Enjoyment';
    await go('rhythm', 'enjoy'); if ($('plsh').hidden) return 'FAIL no Plan an activity button on Enjoyment';
    if (PL.open) $('pltab').click();
    $('pltab').click(); await wait(500);
    if (!$('plsh').classList.contains('open') || !q('[data-l="Beach"]') || !q('[data-l="Breakfast"]') || !q('[data-l="Dates"]') || !q('[data-l="Picnic"]')) return 'FAIL sheet did not open with the new activities';
    if (mode === 'phone') { const w = $('plbody').scrollWidth; if (w > $('plbody').clientWidth + 1) return `FAIL the sheet is ${w}px wide on a phone`; }
    const c = s => q(s).click();
    c('[data-x="aplpick"][data-k="a"][data-l="Beach"]'); c('[data-x="aplpick"][data-k="p"][data-l="Jimmy"]'); c('[data-x="aplday"][data-v="Saturday"]'); c('[data-x="apltod"][data-v="Evening"]');
    if (!/🏖️ Beach with Jimmy/.test(q('.plt').textContent)) return 'FAIL preview: ' + q('.plt').textContent;
    const sel = q('[data-pldm]'); sel.value = 'm'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    const mi = q('[data-plm]'); mi.value = '2027-01'; mi.dispatchEvent(new Event('change', { bubbles: true }));
    const n0 = LST('fun_a').length; c('[data-x="apladd"]'); await wait(150);
    const it = LST('fun_a')[n0]; if (!it || it.d !== '2027-01' || !/Beach with Jimmy · Saturday · evening/.test(it.t)) return 'FAIL not added to Fun activities: ' + JSON.stringify(it);
    if (mode === 'desktop') { const i = q('[data-pln="a"]'); i.value = 'Wine tasting'; i.dispatchEvent(new Event('input', { bubbles: true }));
      if (q('.plemo').textContent !== '🍷') return 'FAIL no emoji from the words: ' + q('.plemo').textContent; }
    c('#pltab'); await wait(100);
    return !$('plsh').classList.contains('open') || 'FAIL the button did not close it';
  });
  await step(`${mode}: Enjoyment › Experiences renamed; Entertainment list: add, tick, rate, Finished tab, delete`, async () => {
    await go('rhythm', 'enjoy');
    const hs = qa('section h3').map(h => h.textContent.trim()), h4 = qa('section h4').map(h => h.textContent.trim());
    if (!hs.includes('Experiences') || hs.includes('Fun') || !h4.includes('Engagements') || !h4.includes('Fun activities')) return 'FAIL names: ' + hs.join(',') + ' / ' + h4.join(',');
    if (!secOf(/^Entertainment$/)) return 'FAIL no Entertainment section';
    ENTV = 'q'; ENTF = 'all'; render(); await wait(100);
    const n0 = entL().length, row = q('[data-xe="entadd"]').parentElement;
    row.querySelector('[data-xe="entadd"]').value = 'Smoke Test Novel'; row.querySelector('[data-entk]').value = 'b'; q('[data-x="entadd"]').click(); await wait(150);
    const e = entL()[n0]; if (!e || e.t !== 'Smoke Test Novel' || e.k !== 'b' || e.w) return 'FAIL not added: ' + JSON.stringify(e);
    const tk = () => q(`[data-x="enttk"][data-id="${e.id}"]`);
    tk().click(); await wait(150);
    if (e.w !== tday() || !q('.entj')) return 'FAIL tick did not finish it or ask for a rating';
    q('.entj [data-x="entr"][data-n="4"]').click(); await wait(150);
    if (e.r !== 4 || q('.entj')) return 'FAIL rating: ' + e.r;
    if (tk()) return 'FAIL still on the to-watch list';
    q('[data-x="entv"][data-v="f"]').click(); await wait(150);
    if (!tk() || qa(`[data-x="entr"][data-id="${e.id}"].on`).length !== 4) return 'FAIL not in Finished with 4 stars';
    q('[data-x="entf"][data-v="m"]').click(); await wait(150); if (tk()) return 'FAIL the Movies filter shows a book';
    q('[data-x="entf"][data-v="all"]').click(); await wait(150);
    if (!reportModel(e.w.slice(0, 7)).blocks.some(b => b.h === 'Watched and read' && b.items.some(i => /Smoke Test Novel · rated 4\/5/.test(i)))) return 'FAIL not in the report';
    if (mode === 'phone') { const w = document.documentElement.scrollWidth; if (w > innerWidth + 1) return `FAIL page is ${w}px wide`; }
    q(`[data-x="entdel"][data-id="${e.id}"]`).click(); await wait(100); q('#cbtns button').click(); await wait(150);
    ENTV = 'q'; render();
    return !entG(e.id) || 'FAIL not deleted';
  });
  await step(`${mode}: back to top shows after scrolling and takes you up`, async () => {
    await go('rhythm', 'work'); scrollTo(0, 0); await wait(150);
    if ($('totop').classList.contains('on')) return 'FAIL shows at the top of the page';
    const h = document.documentElement.scrollHeight - innerHeight; if (h < 600) return 'page too short to scroll (skipped)';
    scrollTo(0, h); await wait(200); if (!$('totop').classList.contains('on')) return 'FAIL does not show after scrolling';
    $('totop').click(); return (await until(() => scrollY < 5, 3000)) || `FAIL still at ${scrollY}px`;
  });
  await step('Self: Me comes first: Tiki 🎀, GP BPM, the parts, seven pictures on the bed, the moodboard folded', async () => {
    await go('belonging', 'self');
    const s = qa('#xpane section')[0];
    if (!s || s.dataset.jump !== 'me') return 'FAIL Me is not the first section in Self';
    if (!/^Tiki\s*🎀$/.test(s.querySelector('.men').textContent.trim())) return 'FAIL name: ' + s.querySelector('.men').textContent;
    if (!/GP BPM/.test(s.querySelector('.metag').textContent)) return 'FAIL GP BPM missing';
    const hs = [...s.querySelectorAll('.meg h4')].map(h => h.textContent.trim()).join('|'); if (hs !== 'Style|Fashion trademarks|Main interests') return 'FAIL parts: ' + hs;
    if (/Role models/.test(s.textContent)) return 'FAIL role models still there';
    if (s.querySelectorAll('.mebed .mepf').length !== 7 || s.querySelectorAll('.mebed [data-meimg]').length !== 7) return 'FAIL not seven pictures to fill';
    if (s.querySelector('[data-x="mydel"],[data-x="mypdel"]')) return 'FAIL edit buttons show while not editing';
    if (!q('[data-x="mymb"]') || q('[data-meimg="mb"]')) return 'FAIL the moodboard is not folded';
    if (mode === 'phone' && document.documentElement.scrollWidth > innerWidth + 1) return 'FAIL page too wide';
    return true;
  });
  if (mode === 'phone') return R;

  await step('Me: editing a part, adding one, deleting one, a picture and the moodboard added and removed, the old role models turned into pictures, the report line', async () => {
    const m0 = JSON.stringify(X().me ?? null);
    try {
      await go('belonging', 'self');
      q('[data-x="mytog"]').click(); await wait(100);
      q('[data-x="mygr"][data-i="2"]').click(); await wait(50);
      $('etxa').value = 'Smoke one\nSmoke two'; $('esave').click(); await wait(100);
      if (X().me.v !== 3 || X().me.g[2].l.join('|') !== 'Smoke one|Smoke two' || X().me.g[2].h !== 'Main interests') return 'FAIL part not changed: ' + JSON.stringify(X().me.g[2]);
      q('[data-x="myadd"]').click(); await wait(50);
      $('etxa').value = 'Kindness'; q('#eext [data-ek="h"]').value = 'Smoke values'; $('esave').click(); await wait(100);
      if (X().me.g.at(-1).h !== 'Smoke values') return 'FAIL part not added';
      q(`[data-x="mydel"][data-i="${X().me.g.length - 1}"]`).click(); await wait(50); q('#cbtns button').click(); await wait(100);
      if (X().me.g.length !== 3) return 'FAIL part not deleted';
      const c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillRect(0, 0, 8, 8);
      const blob = await new Promise(r => c.toBlob(r, 'image/png')), put = (inp, nm) => { const dt = new DataTransfer(); dt.items.add(new File([blob], nm, { type: 'image/png' })); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })) };
      put(q('[data-meimg="p3"]'), 'p.png');
      if (!(await until(() => (X().me.ph || [])[3], 8000))) return 'FAIL picture not uploaded: ' + (MEUP.p3 || '');
      await wait(100); if (q('.mebed .mepf:nth-child(4) img') === null) return 'FAIL picture not shown';
      q('[data-x="mypdel"][data-i="3"]').click(); await wait(50); q('#cbtns button').click(); await wait(150);
      if (X().me.ph[3]) return 'FAIL picture not removed';
      q('[data-x="mymb"]').click(); await wait(100);
      const mi = q('[data-meimg="mb"]'); if (!mi) return 'FAIL the moodboard does not open';
      put(mi, 'mb.png');
      if (!(await until(() => X().me.mb, 8000))) return 'FAIL moodboard not uploaded: ' + (MEUP.mb || '');
      await wait(100); if (!q('.membf img')) return 'FAIL moodboard not shown';
      { const ti = q('.membx .tiki'); if (!ti || !(q('.membf').compareDocumentPosition(ti) & Node.DOCUMENT_POSITION_FOLLOWING)) return 'FAIL The Tiki Cocktail is not under the moodboard image';
        if (!/The Tiki Cocktail 🍒/.test(ti.textContent) || q('.tikin')) return 'FAIL the cocktail is not folded';
        q('[data-x="mytiki"]').click(); await wait(80); if (!q('.tikin') || !/Jeanne Damas/.test(q('.tikin').textContent) || !/She hums/.test(q('.tikin').textContent)) return 'FAIL the cocktail does not open';
        q('[data-x="mytiki"]').click(); await wait(80); if (q('.tikin')) return 'FAIL the cocktail does not fold'; }
      q('[data-x="mymbrm"]').click(); await wait(50); q('#cbtns button').click(); await wait(150);
      if (X().me.mb) return 'FAIL moodboard not removed';
      const r = reportModel(MP()).blocks.find(b => b.h === 'Me');
      if (!(r && /^Tiki: Graceful.*\(GP BPM\)\. Style: French editorial\. Fashion trademarks: Hoops/.test(r.text))) return 'FAIL report: ' + JSON.stringify(r);
      X().me = { v: 2, ft: 1, t: 'GP BPM', tag: 'Graceful', g: [{ h: 'Style', l: ['French editorial'] }], rm: [{ n: 'Jeanne Damas', path: X().me.ph[0] || null }, { n: 'Margita' }] };
      render(); await wait(100);
      const m = X().me; return (m.v === 3 && m.n === 'Tiki' && m.ab === 'GP BPM' && !m.rm && !m.t && Array.isArray(m.ph)) || 'FAIL old Me not turned into the new one: ' + JSON.stringify(m);
    } finally { MEED = false; MEMB = false; if (m0 === 'null') delete X().me; else X().me = JSON.parse(m0); save(); render() }
  });

  await step('morning routine: a tick is saved for the day', async () => {
    await go('belonging', 'self');
    const b = q('[data-x="rtk"][data-t="morning"]'); if (!b) return 'FAIL no morning routine item';
    const item = X().rt.morning[+b.dataset.i], before = !!((X().d[t] || {}).morning || {})[item];
    b.click(); await wait(100);
    return !!((X().d[t] || {}).morning || {})[item] !== before || 'FAIL tick did not change';
  });

  await step('pilates: logging it counts in the challenge', async () => {
    await go('stability', 'health');
    const c = chals().find(z => z.k === 'pil' && cStat(z).st === 'on'); if (!c) return 'no pilates challenge running today (skipped)';
    const b = q('[data-x="ptick"]'); if (!b) return 'no pilates today (skipped)';
    const before = cStat(c).done.length, was = !!(bdy(t) || {}).pilates; b.click(); await wait(100);
    const after = cStat(c).done.length;
    return after === before + (was ? -1 : 1) || `FAIL challenge went ${before} → ${after}`;
  });

  await step('bills: marking one paid is saved', async () => {
    await go('stability', 'foundation');
    const b = q('[data-x="billpaid"]'); if (!b) return 'FAIL no bill row';
    const was = !!(kMonth('bill', b.dataset.m)[b.dataset.id] || {}).paid; b.click(); await wait(100);
    return !!(kMonth('bill', b.dataset.m)[b.dataset.id] || {}).paid !== was || 'FAIL paid did not change';
  });

  await step('work timer: another tab does not stop it, closing the page does, a 30-minute gap stops it at the last heartbeat', async () => {
    const x = X(); if (x.timer) timerToggle(); delete x.tpOff; timerToggle(); const tm = x.timer; if (!tm) return 'FAIL timer did not start';
    const hide = v => { if (v) Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); else delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')) };
    hide(true); await wait(50); const kept = !!x.timer; hide(false); await wait(50);
    if (!kept) return 'FAIL switching tabs stopped the timer';
    tm.s = Date.now() - 10 * 60000; const w0 = (x.d[tm.k] || {}).work || 0;
    dispatchEvent(new Event('pagehide')); await wait(50);
    if (x.timer) return 'FAIL closing the page did not stop it';
    const added = ((x.d[tm.k] || {}).work || 0) - w0; if (added < 9.5 || added > 10.5) return 'FAIL closing added ' + added + ' min, not 10';
    timerToggle(); const t2 = x.timer, w1 = (x.d[t2.k] || {}).work || 0; t2.s = Date.now() - 50 * 60000; t2.hb = Date.now() - 40 * 60000;
    timerCheck(); if (x.timer) return 'FAIL a 40-minute gap did not stop it';
    const a2 = ((x.d[t2.k] || {}).work || 0) - w1; delete x.tpz; render();
    return (a2 > 9.5 && a2 < 10.5) || 'FAIL the gap was counted: ' + a2 + ' min';
  });

  await step('work goals: add one with the Add button', async () => {
    await go('rhythm', 'work');
    q('[data-x="wgaddb"]').click(); await wait(100);
    if ($('edlg').hidden) return 'FAIL the dialog did not open';
    $('etext').value = 'Smoke test goal'; q('#eext [data-ek="b"]').value = 'vs'; q('#eext [data-ek="est"]').value = '2'; $('esave').click(); await wait(150);
    const g = wgL().find(z => z.t === 'Smoke test goal');
    return (g && g.b === 'vs' && g.est === 2) || 'FAIL goal not saved as entered';
  });

  await step('work goals: ✎ beside the summary shows ✎, ✕, steps and + Add on each goal; off, they hide', async () => {
    const g = wgL().find(z => z.t === 'Smoke test goal'); if (!g) return 'FAIL no goal';
    const row = () => q(`[data-jump="wg:${g.id}"]`), has = n => !!row().querySelector(`[data-x="${n}"]`);
    if (WGED) { q('[data-x="wgmode"]').click(); await wait(100) }
    if (has('wgedit') || has('wgdel') || has('wgopen')) return 'FAIL buttons show while not editing';
    if (!q('[data-x="wgaddb"]')) return 'FAIL the Add button at the bottom is gone';
    q('[data-x="wgmode"]').click(); await wait(100);
    if (!(has('wgedit') && has('wgdel') && has('wgopen'))) return 'FAIL editing does not show ✎, ✕ and steps';
    g.st = [{ t: 'Smoke step' }]; q('[data-x="wgmode"]').click(); await wait(100);
    if (!has('wgopen') || has('wgedit')) return 'FAIL a goal with steps should keep only its steps icon';
    q(`[data-x="wgopen"][data-id="${g.id}"]`).click(); await wait(100);
    const ok = /Smoke step/.test(row().textContent) && !row().querySelector('[data-x="wgstdel"],[data-xe="wgstep"]');
    q(`[data-x="wgopen"][data-id="${g.id}"]`).click(); delete g.st; render(); await wait(100);
    return ok || 'FAIL steps should open read-only while not editing';
  });

  await step('work goals: +1 always shows on a goal with a target and adds 1 with one tap', async () => {
    const g = { id: 'smk1', b: 'ss', t: 'Smoke clients', tgt: 10, cur: 2, unit: 'clients', from: t }; wgL().push(g);
    if (WGED) WGED = false; render(); await wait(100);
    const b = q('[data-x="wgprog"][data-id="smk1"]'); if (!b || b.textContent !== '+1') return 'FAIL no +1 while not editing';
    b.click(); await wait(100); const ok = g.cur === 3 && $('edlg').hidden;
    wgL().splice(wgL().indexOf(g), 1); render();
    return ok || `FAIL progress is ${g.cur}, dialog ${$('edlg').hidden ? 'closed' : 'open'}`;
  });

  await step('work goals: reaching one asks how long it took', async () => {
    const g = wgL().find(z => z.t === 'Smoke test goal'); if (!g) return 'FAIL no goal';
    q(`[data-x="wgdone"][data-id="${g.id}"]`).click(); await wait(250);
    if ($('edlg').hidden) return 'FAIL no question';
    $('etext').value = '3'; $('esave').click(); await wait(150);
    return (g.done === t && g.act === 3) || 'FAIL reached date or days not saved';
  });

  await step('work goals: the summary opens and lists it', async () => {
    q('[data-x="wgsum"]').click(); await wait(150);
    const open = !$('wgsdlg').hidden, has = $('wgsbox').textContent.includes('Smoke test goal');
    q('[data-x="wgsclose"]').click(); await wait(50);
    return (open && has && $('wgsdlg').hidden) || 'FAIL summary did not open, list or close';
  });

  await step('work goals: freeze one (a note, a goal it waits for, a new blocker goal), under Frozen, unfrozen when the blocker is reached or deleted', async () => {
    const L = wgL(), n0 = JSON.stringify(L), A = { id: 'smkA', b: 'ss', t: 'Smoke blocker', from: t }, B = { id: 'smkB', b: 'ss', t: 'Smoke frozen', from: t, by: '2026-12-20' };
    const frz = async (id, by, txt) => { q(`[data-x="wgfz"][data-id="${id}"]`).click(); await wait(100); if ($('edlg').hidden) throw 'no freeze dialog'; q('#eext [data-ek="by"]').value = by; $('etext').value = txt; $('esave').click(); await wait(150) };
    try {
      L.push(A, B); WGED = true; await go('rhythm', 'work');
      await frz('smkB', 'smkA', '');
      if (!B.fz || B.fz.by !== 'smkA' || B.fz.d !== t) return 'FAIL not frozen by the goal: ' + JSON.stringify(B.fz);
      if (!q('.wgfzs [data-jump="wg:smkB"]') || q('.wgcol > [data-jump="wg:smkB"]')) return 'FAIL the frozen goal is not under Frozen only';
      if (!/waiting for “Smoke blocker”/.test(q('.wgfzs [data-jump="wg:smkB"]').textContent) || !/holds up “Smoke frozen”/.test(q('[data-jump="wg:smkA"]').textContent)) return 'FAIL blocker not shown';
      if (calX('2026-12-20').some(e => e.j === 'wg:smkB')) return 'FAIL a frozen deadline is still in the calendar';
      q('[data-x="wgmode"]').click(); await wait(100); if (!q('[data-x="wgthaw"][data-id="smkB"]') || q('[data-x="wgfz"][data-id="smkA"]')) return 'FAIL Unfreeze should show, ❄ only while editing';
      q('[data-x="wgdone"][data-id="smkA"]').click(); await wait(250); if (!$('edlg').hidden) $('ecancel').click(); await wait(100);
      if (B.fz || !q('.wgcol > [data-jump="wg:smkB"]') || !/Unfrozen: “Smoke frozen”/.test((q('.wgmsg') || {}).textContent || '')) return 'FAIL reaching the blocker did not unfreeze it';
      q('[data-x="wgmode"]').click(); await wait(100);
      await frz('smkB', 'new', 'Smoke new blocker'); const N = L.find(g => g.t === 'Smoke new blocker');
      if (!N || N.b !== 'ss' || !B.fz || B.fz.by !== N.id) return 'FAIL a new blocker goal was not made';
      q(`[data-x="wgdel"][data-id="${N.id}"]`).click(); await wait(100); q('#cbtns button').click(); await wait(150);
      if (B.fz) return 'FAIL deleting the blocker did not unfreeze it';
      await frz('smkB', '', 'Waiting for the printer'); if (!B.fz || B.fz.why !== 'Waiting for the printer' || B.fz.by) return 'FAIL note-only freeze';
      if (!reportModel('2026-11').blocks.some(b => b.h === 'Work goals frozen' && b.items.some(i => /Waiting for the printer/.test(i)))) return 'FAIL not in the report';
      q('[data-x="wgthaw"][data-id="smkB"]').click(); await wait(100); return !B.fz || 'FAIL Unfreeze did not work';
    } catch (e) { return 'FAIL ' + e } finally { L.splice(0, L.length, ...JSON.parse(n0)); WGED = false; save(); render() }
  });

  await step('reminders: grouped, and a post for today can be marked posted', async () => {
    cmsL().push({ id: 'smokepost', b: 'ss', t: 'Smoke test post', f: 'reel', d: t });
    await go('overview', 'today');
    const r = secOf(/^Reminders/); if (!r) return 'FAIL no Reminders';
    if (!r.querySelector('.rgh')) return 'FAIL not grouped';
    const row = [...r.querySelectorAll('.it')].find(i => i.textContent.includes('Smoke test post')); if (!row) return 'FAIL post not reminded';
    row.querySelector('[data-a="cmspost"]').click(); await wait(100);
    return cmsSt(cmsL().find(z => z.id === 'smokepost'), t) === 3 || 'FAIL not marked posted';
  });

  await step('reminders: "Not today" hides one until tomorrow, "Bring back" shows it', async () => {
    const has = () => [...secOf(/^Reminders/).querySelectorAll('.it')].some(i => i.textContent.includes('Monthly recap'));
    if (!has()) return 'FAIL no Monthly recap reminder to hide';
    [...secOf(/^Reminders/).querySelectorAll('.it')].find(i => i.textContent.includes('Monthly recap')).querySelector('[data-x="remsnz"]').click(); await wait(100);
    if (has()) return 'FAIL still shown';
    if (!(X().snz && X().snz.d === t)) return 'FAIL not saved for today';
    const back = secOf(/^Reminders/).querySelector('[data-x="remback"]'); if (!back) return 'FAIL no Bring back';
    const keep = X().snz; X().snz = { d: '2026-11-29', k: keep.k }; render(); await wait(50);
    if (!has()) return 'FAIL a hide from yesterday still hides it';
    X().snz = keep; render(); await wait(50);
    secOf(/^Reminders/).querySelector('[data-x="remback"]').click(); await wait(100);
    return has() || 'FAIL Bring back did not show it';
  });

  await step('reminders: missed things stay every day until done (a post, a birthday, a month-only plan)', async () => {
    const x = X(), it = { id: 'smkpost', b: 'ss', t: 'Smoke carousel', f: (x.cms || [])[0] ? (x.cms[0].f || 'c') : 'c', d: '2026-11-28' };
    (x.cms = x.cms || []).push(it); (x.bdays = x.bdays || []).push({ n: 'Smoke Friend', d: '2000-11-27' }); LST('fun_a').push({ t: 'Smoke month plan', d: '2026-11' });
    await go('overview', 'today');
    const rows = () => qa('.rgrp .it').map(r => r.textContent), has = re => rows().some(r => re.test(r));
    const today = () => qa('.rgrp').find(g => /^Today/.test(g.querySelector('.rgh').textContent));
    if (!today() || !/Post: Smoke carousel/.test(today().textContent)) return 'FAIL the missed post is not in Today';
    if (!/Smoke Friend’s birthday/.test(today().textContent)) return 'FAIL the missed birthday is not in Today';
    if (!has(/Smoke month plan/)) return 'FAIL the month-only plan is not shown at the end of its month';
    q('[data-x="rem"][data-a="cmspost"][data-k="smkpost"]').click(); await wait(100);
    if (has(/Post: Smoke carousel/) || (it.st || {})['2026-11-28'] !== 3) return 'FAIL Posted did not clear it';
    [...qa('[data-x="rem"][data-a="anndn"]')].find(b => /Smoke Friend/.test(b.dataset.k)).click(); await wait(100);
    const ok = !has(/Smoke Friend/);
    x.cms.splice(x.cms.indexOf(it), 1); x.bdays.pop(); LST('fun_a').pop(); render();
    return ok || 'FAIL Done did not clear the birthday';
  });

  await step('reminders: "This week" is always open; only Later folds, and stays open once opened', async () => {
    const r = () => secOf(/^Reminders/);
    if (r().querySelector('details[data-rg="This week"]')) return 'FAIL This week is folded';
    const lt = () => r().querySelector('details[data-rg="Later"]'); if (!lt()) return 'no Later group today (fold not checked)';
    lt().open = true; await wait(50); render(); await wait(50);
    const ok = lt().open; lt().open = false; await wait(50);
    return ok || 'FAIL Later closed again after a tap';
  });

  await step('Today card: Pilates, routine items and work hours are done right on the card', async () => {
    await go('overview', 'today');
    const card = () => secOf(/^Today$/); if (!card()) return 'FAIL no Today card';
    const p = card().querySelector('[data-x="ptick"]');
    if (p) { const was = !!(bdy(t) || {}).pilates; p.click(); await wait(100); if (!!(bdy(t) || {}).pilates === was) return 'FAIL Pilates did not tick'; card().querySelector('[data-x="ptick"]').click(); await wait(100); }
    const it = card().querySelector('.rchip [data-x="rtk"][data-t="night"]'); if (!it) return 'FAIL no night routine items on the card';
    const name = it.dataset.it, before = !!((X().d[t] || {}).night || {})[name]; it.click(); await wait(100);
    if (!!((X().d[t] || {}).night || {})[name] === before) return 'FAIL routine item did not tick';
    const allWas = rtDone(X().d[t] || {}, 'night'); card().querySelector('[data-x="rtall"][data-t="night"]').click(); await wait(100);
    if (rtDone(X().d[t] || {}, 'night') === allWas) return 'FAIL the box did not tick or clear the whole routine';
    if (!allWas) { card().querySelector('[data-x="rtall"][data-t="night"]').click(); await wait(100); if (Object.values((X().d[t] || {}).night || {}).some(Boolean)) return 'FAIL the box did not clear the routine'; }
    const w = card().querySelector('[data-xc="dwork"]'); if (!w) return 'FAIL no work hours on the card';
    w.value = '4.5'; w.dispatchEvent(new Event('change', { bubbles: true })); await wait(100);
    return (X().d[t] || {}).work === 270 || 'FAIL work hours not saved (' + (X().d[t] || {}).work + ')';
  });

  await step('complete day: XP only when water 2+, fish oil, morning and night (Make bed / Shower optional) and 4 h work on weekdays are done', async () => {
    const x = X(), keep = JSON.stringify({ rt: x.rt, rto: x.rto, d: x.d, w: S.weeks });
    try {
      x.rt = { morning: ['Wash', 'Make bed'], night: ['Cream', 'Shower'] }; delete x.rto;
      const fill = (k, work) => { const b = bdy(k, true); b.water = 2; b.fish = true; const d = D(k); d.morning = { Wash: true }; d.night = { Cream: true }; if (work) d.work = work; };
      const mon = '2026-12-14', sat = '2026-12-19';
      fill(sat); if (cday(sat).length || !(score(sat) > 0)) return 'FAIL a weekend day without work or the optional items should be complete (' + cday(sat) + ')';
      fill(mon, 120); if (!cday(mon).includes('work') || score(mon) !== 0) return 'FAIL a weekday under 4 h of work should earn nothing';
      D(mon).work = 240; if (cday(mon).length || !(score(mon) >= 30)) return 'FAIL a full weekday should be complete (' + cday(mon) + ')';
      bdy(mon, true).water = 1; if (!cday(mon).includes('water') || score(mon) !== 0) return 'FAIL 1 bottle of water should not be enough';
      bdy(mon, true).water = 2; D(mon).night = {}; if (!cday(mon).includes('night') || score(mon) !== 0) return 'FAIL an unfinished night routine should not count';
      fill('2026-11-02', 240); if (!fullDay('2026-11-02') || !(score('2026-11-02') >= 30)) return 'FAIL earlier days should be counted with the same rule';
      return true;
    } finally { const o = JSON.parse(keep); x.rt = o.rt; if (o.rto) x.rto = o.rto; else delete x.rto; x.d = o.d; S.weeks = o.w; }
  });

  await step('steps: a weekly average logged for Sunday, not daily (Monday: no Steps chip; Movement logs last week)', async () => {
    await go('overview', 'today');
    if (qa('.chip b').some(b => /Steps/.test(b.textContent))) return 'FAIL a Steps chip shows on a Monday';
    if (musts('2026-11-30').some(m => m.f === 'stp') || !musts('2026-12-06').some(m => m.f === 'stp')) return 'FAIL steps should be a must on Sundays only';
    await go('stability', 'health');
    const i = q('[data-xc="wsteps"]'); if (!i || i.dataset.d !== '2026-11-29') return 'FAIL Movement does not ask for last week (' + (i && i.dataset.d) + ')';
    i.value = '9000'; i.dispatchEvent(new Event('change', { bubbles: true })); await wait(100);
    if ((X().d['2026-11-29'] || {}).wst !== 9000) return 'FAIL the weekly average was not saved';
    await go('overview', 'week'); q('#prev').click(); await wait(100);
    const ok = /9\.0k avg/.test(q('.wgrid').textContent); q('#now') && q('#now').click(); await wait(50);
    return ok || 'FAIL the Week grid does not show the weekly average';
  });

  await step('opening the app: always on Overview › Today, not where you left off', async () => {
    X().sel = { tab: 'rhythm', sub: 'work' }; HOME = true; render(); await wait(50);
    const s = X().sel, ok = s.tab === 'overview' && s.sub === 'today' && HOME;
    q('button[data-x="go"][data-t="rhythm"]').click(); await wait(100); const stays = X().sel.tab === 'rhythm' && !HOME; await go('overview', 'today');
    return (ok && stays) || `FAIL opened on ${s.tab} › ${s.sub}, or it kept forcing Today`;
  });

  await step('no-spend: a day with nothing logged counts; Still to fill in asks for it (No spend / Add spending), not Reminders', async () => {
    const x = X(), y = '2026-11-29', keep = x.exp.filter(e => e.d === y), s0 = SPD0, mf = x.mustFrom; x.exp = x.exp.filter(e => e.d !== y);
    if (!x.exp.length) x.exp.push({ d: '2026-11-01', a: 100 });
    try {
      SPD0 = '2026-11-01'; if (!mf || mf > y) x.mustFrom = y;
      await go('overview', 'today');
      if (!nsDay(y)) return 'FAIL yesterday with nothing logged is not a no-spend day';
      if (qa('.rgrp .it').some(r => /spending/i.test(r.textContent))) return 'FAIL Reminders still ask about spending';
      const miss = q('[data-jump="missed"]');
      if (!miss || ![...miss.querySelectorAll('.it')].some(r => r.querySelector('[data-d="' + y + '"]') && /Spending/.test(r.textContent))) return 'FAIL Still to fill in does not list the day’s spending';
      miss.querySelector('[data-x="fillday"][data-d="' + y + '"]').click(); await wait(150);
      const ns = q('[data-x="dnsp"][data-d="' + y + '"]'); if (!ns) return 'FAIL no "No spend" on the day panel';
      ns.click(); await wait(100);
      if (!x.exp.some(z => z.d === y && z.a === 0) || mustOpen(y).some(m => m.f === 'spend') || !nsDay(y)) return 'FAIL "No spend" did not fill it in';
      if (q('[data-x="dnsp"][data-d="' + y + '"]')) return 'FAIL the panel did not update after "No spend"';
      x.exp = x.exp.filter(z => z.d !== y); render(); await wait(80);
      q('[data-x="expy"][data-k="' + y + '"]').click(); await wait(120);
      if (!/Adding for/.test(q('[data-jump="qexp"]').textContent)) return 'FAIL the quick expense is not set to that day';
      const a = q('[data-jump="qexp"] [data-ea]'); a.value = '250'; q('[data-jump="qexp"] [data-x="expadd"]').click(); await wait(100);
      const e = x.exp.find(z => z.d === y); if (!e || e.a !== 250) return 'FAIL not added for that day: ' + JSON.stringify(e);
      if (mustOpen(y).some(m => m.f === 'spend') || nsDay(y)) return 'FAIL still asking, or still no-spend';
      return true;
    } finally { SPD0 = s0; x.mustFrom = mf; TDAY = null; QXD = null; x.exp = x.exp.filter(z => z.d !== y).concat(keep); save(); render() }
  });

  await step('reminders: no pilates challenge line (it is on the Today card)', async () => {
    const r = secOf(/^Reminders/); return !/pilates today/i.test(r.textContent) || 'FAIL a pilates challenge is in Reminders';
  });

  await step('tire pressure: reminded at the end of the month, ticked from Reminders or Car', async () => {
    await go('overview', 'today');
    const row = () => [...secOf(/^Reminders/).querySelectorAll('.it')].find(i => i.textContent.includes('Check tire pressure'));
    if (!row()) return 'FAIL no tire pressure reminder';
    row().querySelector('[data-a="tires"]').click(); await wait(100);
    if (!(X().tires || []).includes(t) || row()) return 'FAIL Checked did not log it or hide the reminder';
    await go('stability', 'foundation');
    const c = () => q('[data-jump="tires"] [data-x="tires"]'); if (!c() || !c().classList.contains('on')) return 'FAIL Car does not show it checked';
    c().click(); await wait(100);
    if ((X().tires || []).includes(t) || c().classList.contains('on')) return 'FAIL tapping again did not undo today';
    c().click(); await wait(100);
    if (!(X().tires || []).includes(t)) return 'FAIL ticking in Car did not log it';
    return reportModel(MP()).blocks.some(b => b.items && b.items.some(i => /tire pressure checked/.test(i))) || 'FAIL not in the monthly report';
  });

  await step('Health has Cycle (not Self) and Nervous system with the manifesto link', async () => {
    await go('stability', 'health');
    if (!secOf(/^Cycle$/)) return 'FAIL no Cycle in Health';
    const ns = secOf(/^Nervous system$/); if (!ns) return 'FAIL no Nervous system';
    for (const w of ['Straight posture', 'Elegant', 'Do everything slowly']) if (!ns.textContent.includes(w)) return 'FAIL missing ' + w;
    const a = ns.querySelector('a[href="manifesto.html"]'); if (!a) return 'FAIL no manifesto link';
    const page = await fetch(a.href).then(r => r.ok ? r.text() : '');
    if (!page.includes('Nothing arrives.') || !page.includes('On Inspiration') || !page.includes('href="./"')) return 'FAIL the manifesto page is missing or incomplete';
    await go('belonging', 'self');
    return !secOf(/^Cycle$/) || 'FAIL Cycle still in Self';
  });

  await step('Year: the Year Wheel above the year goals, no month goals', async () => {
    await go('overview', 'goals');
    if (SUBS.overview.find(z => z[0] === 'goals')[1] !== 'Year') return 'FAIL the tab is not called Year';
    if (qa('.ywseg').length !== 12) return 'FAIL the wheel does not have 12 months';
    const cur = q('.ywseg[aria-current="true"]'); if (!cur || cur.dataset.i !== '10') return 'FAIL November is not the month on show';
    if (!/The Second Getaway/.test(q('.ywt').textContent) || !q('.ywnow')) return 'FAIL panel does not show this month';
    q('.ywseg[data-i="0"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await wait(100);
    if (!/The Festivity/.test(q('.ywt').textContent) || q('.ywnow')) return 'FAIL tapping January did not show it';
    [...qa('.ywnav [data-x="yw"]')].find(b => /Back to/.test(b.textContent)).click(); await wait(100);
    if (!/The Second Getaway/.test(q('.ywt').textContent)) return 'FAIL Back to November did not work';
    if (secOf(/Goals for the month/)) return 'FAIL month goals still shown';
    if (!secOf(/Goals for the year/)) return 'FAIL no year goals';
    const secs = qa('section').filter(s => s.offsetParent), wi = secs.findIndex(s => s.dataset.jump === 'yearwheel'), gi = secs.findIndex(s => /Goals for the year/.test(s.textContent));
    if (!(wi >= 0 && wi < gi)) return 'FAIL the wheel is not above the year goals';
    return reportModel(MP()).blocks.some(b => b.h === 'The Year Wheel' && /Second Getaway/.test(b.text)) || 'FAIL the wheel month is not in the report';
  });

  await step('Self: an appointment takes a time, shown in its status, Reminders, the calendar and the report; Done clears it', async () => {
    const x = X(), r0 = JSON.stringify(x.rec.hair || null), d1 = keyOf(addDays(new Date(t + 'T00:00'), 1));
    x.rec.hair = { ...(x.rec.hair || {}) }; delete x.rec.hair.off; delete x.rec.hair.skip; delete x.rec.hair.at;
    await go('belonging', 'self');
    const di = q('[data-xc="recappt"][data-id="hair"]'); if (!di) return 'FAIL no booked date field';
    if (!q('[data-xc="recat"][data-id="hair"]').disabled) return 'FAIL time field usable before a date is set';
    di.value = d1; di.dispatchEvent(new Event('change', { bubbles: true })); await wait(150);
    const ti = q('[data-xc="recat"][data-id="hair"]'); if (!ti) return 'FAIL no time field after the date';
    ti.value = '10:30'; ti.dispatchEvent(new Event('change', { bubbles: true })); await wait(150);
    if (x.rec.hair.at !== '10:30') return 'FAIL time not saved: ' + JSON.stringify(x.rec.hair);
    const em = q('[data-jump="rec:hair"] em'); if (!/tomorrow at 10:30/.test(em.textContent)) return 'FAIL status: ' + em.textContent;
    if (!/appointment at 10:30/.test(String(reminders()))) return 'FAIL not in Reminders with the time';
    if (!reportModel(d1.slice(0, 7)).blocks.some(b => b.items && b.items.some(i => /appointment .* at 10:30/.test(i)))) return 'FAIL not in the report';
    q('[data-x="recdone"][data-id="hair"]').click(); await wait(150);
    const ok = !x.rec.hair.appt && !x.rec.hair.at;
    if (r0 === 'null') delete x.rec.hair; else x.rec.hair = JSON.parse(r0); save(); render();
    return ok || 'FAIL Done left the date or time';
  });
  await step('Challenges: a miss does not end a perfect challenge; it keeps going, not perfect, until its last day', async () => {
    const x = X(), D = n => keyOf(addDays(new Date(t + 'T00:00'), n)), d0 = JSON.stringify(x.d[D(-2)] || null);
    const c = { id: 'smokechal', n: 'Smoke perfect fish oil', k: 'fish', from: D(-3), to: D(5), goal: 0 };
    x.chal.push(c); x.d[D(-2)] = { ...(x.d[D(-2)] || {}), fish: false };
    try {
      const cs = cStat(c); if (cs.st !== 'on' || !cs.out || !cs.perfect) return 'FAIL status after a miss: ' + cs.st + ' out ' + cs.out;
      await go('overview', 'progress');
      const row = () => q('[data-jump="chal:smokechal"]'); if (!row()) return 'FAIL not among the running challenges';
      if (row().closest('details')) return 'FAIL listed under Finished';
      if (!/Not perfect any more .* keep going/.test(row().textContent)) return 'FAIL text: ' + row().querySelector('.chn').textContent;
      c.from = D(-9); c.to = D(-1); const e = cStat(c); if (e.st !== 'lost') return 'FAIL a past challenge with a miss is ' + e.st;
      render(); await wait(100); if (!row() || !row().closest('details') || !/Ended with/.test(row().textContent)) return 'FAIL ended challenge not under Finished';
      return true;
    } finally { x.chal = x.chal.filter(z => z.id !== 'smokechal'); if (d0 === 'null') delete x.d[D(-2)]; else x.d[D(-2)] = JSON.parse(d0); save(); render() }
  });
  await step('Content calendar: a one-time post added on a day saves, shows in Overview › Calendar and opens from there; unsent text holds off updates', async () => {
    const D = keyOf(addDays(new Date(t + 'T00:00'), 5)), v = cmsV(), v0 = JSON.stringify(v), n0 = cmsL().length;
    v.y = +D.slice(0, 4); v.m = +D.slice(5, 7) - 1; v.sel = D; v.b = 'all';
    await go('rhythm', 'work');
    const box = q('.cmday .cmadd'); if (!box) return 'FAIL no add form for the chosen day';
    const i = box.querySelector('[data-xe="cmsadd"]'); i.value = 'Smoke one-time reel'; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur();
    box.querySelector('input[type=radio][value="reel"]').click();
    if (!UPD.typing()) return 'FAIL unsent text in the add field does not hold off an update reload';
    box.querySelector('[data-x="cmsaddb"]').click(); await wait(150);
    const it = cmsL()[n0]; if (!it || it.t !== 'Smoke one-time reel' || it.d !== D || it.f !== 'reel' || it.rp) return 'FAIL not saved as a one-time post: ' + JSON.stringify(it);
    try {
      if (UPD.typing()) return 'FAIL still counts as typing after adding';
      await go('overview', 'cal'); const c = calS(), c0 = JSON.stringify(c); c.y = v.y; c.m = v.m; c.sel = D;
      await go('overview', 'cal');
      if (!qa(`[data-x="cday"][data-d="${D}"] .cci`).some(e => /Smoke one-time reel/.test(e.textContent))) return 'FAIL the post is not inside the calendar day';
      const r = qa('.cdx').find(e => /Smoke one-time reel/.test(e.textContent)); if (!r) return 'FAIL not in the day details';
      v.sel = t; r.click(); await wait(200);
      Object.assign(c, JSON.parse(c0));
      if (X().sel.sub !== 'work' || cmsV().sel !== D) return 'FAIL did not open that day in the content calendar';
      return true;
    } finally { const L = cmsL(), k = L.indexOf(it); if (k >= 0) L.splice(k, 1); Object.assign(cmsV(), JSON.parse(v0)); save(); render() }
  });
  await step(`${mode}: Content calendar: drag a post to another day, reorder a day, a regular idea moves one day only, Shift copies, ⧉ duplicates, Undo`, async () => {
    const x = X(), D = n => keyOf(addDays(new Date(t + 'T00:00'), n)), c0 = JSON.stringify(x.cms || []), v = cmsV(), v0 = JSON.stringify(v);
    const A = D(3), B = D(4);
    x.cms = [...(x.cms || []), { id: 'sd1', b: 'ss', f: 'reel', t: 'Smoke drag one', d: A, st: { [A]: 1 } }, { id: 'sd2', b: 'vs', f: 'post', t: 'Smoke drag two', d: A }, { id: 'sd3', b: 'ss', f: 'story', t: 'Smoke weekly', d: A, rp: 'w' }];
    v.y = +A.slice(0, 4); v.m = +A.slice(5, 7) - 1; v.sel = A; v.b = 'all';
    const W = ms => new Promise(r => setTimeout(r, ms));
    const drag = async (src, dst, top, shift) => { src.scrollIntoView({ block: 'center' }); await W(50); const p = src.getBoundingClientRect(), x0 = p.left + p.width / 2, y0 = p.top + p.height / 2;
      const P = (ty, X_, Y_, el) => (el || document.elementFromPoint(X_, Y_) || document.body).dispatchEvent(new PointerEvent(ty, { bubbles: true, cancelable: true, clientX: X_, clientY: Y_, pointerId: 5, pointerType: shift ? 'mouse' : 'touch', button: 0, isPrimary: true, shiftKey: !!shift }));
      P('pointerdown', x0, y0, src); P('pointermove', x0, y0 + 12);
      for (let i = 0; i < 60; i++) { const b = dst().getBoundingClientRect(); if (b.top > 60 && b.bottom < innerHeight - 60) break; P('pointermove', x0, b.top > innerHeight / 2 ? innerHeight - 10 : 10); await W(40) }
      const b = dst().getBoundingClientRect(), X1 = b.left + b.width / 2, Y1 = top ? b.top + 3 : b.top + b.height / 2; P('pointermove', X1, Y1); await W(60); P('pointerup', X1, Y1); await W(150) };
    try {
      await go('rhythm', 'work');
      await drag(q('.cmday [data-cmdrag="sd1"]'), () => q(`[data-cmdrop="${B}"]`));
      const i1 = cmsL().find(z => z.id === 'sd1'); if (i1.d !== B || (i1.st || {})[B] !== 1) return 'FAIL one-time post not moved with its status: ' + JSON.stringify(i1);
      if (!/Moved “Smoke drag one”/.test((q('.cmmsg') || {}).textContent || '')) return 'FAIL no moved message';
      q('[data-x="cmsundo"]').click(); await W(150); if (cmsL().find(z => z.id === 'sd1').d !== A) return 'FAIL Undo did not put it back';
      cmsV().sel = A; render(); await W(100);
      await drag(q('.cmday [data-cmdrag="sd3"]'), () => q('.cmday .cmrow[data-cmid="sd1"]'), true);
      if (cmsDay(A).filter(z => /^sd/.test(z.id)).map(z => z.id).join() !== 'sd3,sd1,sd2') return 'FAIL reorder: ' + cmsDay(A).map(z => z.id).join();
      cmsV().sel = A; render(); await W(100);
      await drag(q('.cmday [data-cmdrag="sd3"]'), () => q(`[data-cmdrop="${B}"]`));
      const w = cmsL().find(z => z.id === 'sd3'), cp = cmsL().find(z => z.t === 'Smoke weekly' && z.id !== 'sd3');
      if (!(w.sk || []).includes(A) || w.d !== A || !w.rp || !cp || cp.d !== B || cp.rp) return 'FAIL regular idea: ' + JSON.stringify([w, cp]);
      if (!cmsOn(w, D(10))) return 'FAIL the regular idea stopped repeating';
      cmsV().sel = A; render(); await W(100); const n1 = cmsL().length;
      await drag(q('.cmday [data-cmdrag="sd1"]'), () => q(`[data-cmdrop="${D(5)}"]`), false, true);
      const o = cmsL().find(z => z.id === 'sd1'), dup = cmsL()[n1];
      if (cmsL().length !== n1 + 1 || o.d !== A || !dup || dup.t !== 'Smoke drag one' || dup.d !== D(5) || (dup.st || {})[D(5)] !== 1 || dup.id === 'sd1') return 'FAIL Shift did not copy: ' + JSON.stringify([o, dup]);
      if (!/Copied/.test((q('.cmmsg') || {}).textContent || '')) return 'FAIL no copied message';
      cmsV().sel = A; render(); await W(100); const n2 = cmsL().length;
      q('.cmday [data-x="cmsdup"][data-id="sd2"]').click(); await W(100);
      if ($('edlg').hidden || $('etext').value !== 'Smoke drag two' || $('edate').value !== A) return 'FAIL Duplicate did not open with the text and day';
      $('etext').value = 'Smoke drag two, again'; $('edate').value = D(7); $('esave').click(); await W(150);
      const d2 = cmsL()[n2]; if (cmsL().length !== n2 + 1 || !d2 || d2.t !== 'Smoke drag two, again' || d2.d !== D(7) || cmsL().find(z => z.id === 'sd2').d !== A) return 'FAIL Duplicate: ' + JSON.stringify(d2);
      if (cmsV().sel !== D(7) || !q('.cmday [data-cmid="' + d2.id + '"]')) return 'FAIL the copy is not on show';
      if (mode === 'phone') { const ww = document.documentElement.scrollWidth; if (ww > innerWidth + 1) return `FAIL page is ${ww}px wide`; }
      return true;
    } finally { x.cms = JSON.parse(c0); Object.assign(cmsV(), JSON.parse(v0)); CMUNDO = null; save(); render() }
  });
  await step('Overview › Calendar: opening it always shows this month with today chosen', async () => {
    await go('overview', 'today'); const c = calS(); c.y = 2026; c.m = 7; c.sel = '2026-08-14';
    await go('overview', 'cal'); if (c.sel !== t || c.m !== 10 || c.y !== 2026) return 'FAIL opened on ' + c.sel + ' (' + c.y + '-' + (c.m + 1) + ')';
    q('[data-x="cday"][data-d="2026-11-24"]').click(); await wait(100); if (c.sel !== '2026-11-24') return 'FAIL picking a day did not stay while on the calendar';
    await go('overview', 'week'); await go('overview', 'cal'); return c.sel === t || 'FAIL reopening did not go back to today';
  });

  await step('Self: weekly care in groups (body & beauty with showers and razor blades, home with plants), due first, folded when nothing is close, a group picked with ✎', async () => {
    const x = X(), r0 = JSON.stringify(x.rec), rx0 = JSON.stringify(x.recx || null);
    try {
      (x.recx = x.recx || []).push({ id: 'smksh', l: 'Everything shower', ev: 7 }, { id: 'smkrz', l: 'Razor blades', ev: 30 });
      await go('belonging', 'self'); const s = () => secOf(/^Weekly care$/); if (!s()) return 'FAIL no Weekly care';
      const gs = () => [...s().querySelectorAll('details.rcg')].map(d => d.dataset.rc);
      for (const g of ['body', 'home']) if (!gs().includes(g)) return 'FAIL no ' + g + ' group: ' + gs();
      if (gs().includes('plants')) return 'FAIL there is still a Plants group';
      { const ids = [...s().querySelectorAll('details[data-rc="body"] .rr')].map(r => r.dataset.jump.slice(4)), ev = id => { const c = recAll().find(r => r[0] === id); const e = (X().rec[id] || {}).every ?? c[2]; return e > 0 ? e : 1e9 };
        for (let i = 1; i < ids.length; i++) if (ev(ids[i]) < ev(ids[i - 1])) return 'FAIL body & beauty not sorted most frequent first: ' + ids.map(i => i + ':' + ev(i)); }
      if (!s().querySelector('details[data-rc="body"] [data-jump="rec:smksh"]') || !s().querySelector('details[data-rc="body"] [data-jump="rec:smkrz"]')) return 'FAIL shower or razor blades not in Body & beauty';
      if (!s().querySelector('details[data-rc="home"] [data-jump="rec:pin"]') || !s().querySelector('details[data-rc="body"] [data-jump="rec:wash"]')) return 'FAIL items in the wrong group';
      if (s().querySelector('details.rcg [data-jump="rec:hair"]')) return 'FAIL an appointment is in weekly care';
      (x.rec.pin = x.rec.pin || {}).last = '2026-11-20'; x.rec.pin.every = 7; render(); await wait(100);
      if (gs()[0] !== 'home' || !s().querySelector('details[data-rc="home"]').open) return 'FAIL an overdue group should come first and open: ' + gs();
      s().querySelector('[data-x="rcmode"]').click(); await wait(100);
      const sel = s().querySelector('select[data-xc="reccat"][data-id="pin"]'); if (!sel) return 'FAIL ✎ shows no group picker';
      sel.value = 'other'; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(100);
      if (x.rec.pin.c !== 'other' || !s().querySelector('details[data-rc="other"] [data-jump="rec:pin"]')) return 'FAIL the group was not changed';
      s().querySelector('[data-x="rcmode"]').click(); await wait(100); if (s().querySelector('select[data-xc="reccat"]')) return 'FAIL pickers still show';
      return true;
    } finally { x.rec = JSON.parse(r0); if (rx0 === 'null') delete x.recx; else x.recx = JSON.parse(rx0); RCED = false; save(); render() }
  });

  await step('Overview › Calendar: each day shows everything inside the cell, 3+ of one kind fold into a line that opens, pilates on its days', async () => {
    const x = X(), L = LST('fun_e'), n0 = L.length, D = '2026-11-24';
    try {
      L.push({ t: 'Smoke cell one', d: D }, { t: 'Smoke cell two', d: D }, { t: 'Smoke cell three', d: D }, { t: 'Smoke cell four', d: D });
      await go('overview', 'cal'); const c = calS(); c.y = 2026; c.m = 10; CCX.clear(); await go('overview', 'cal');
      const cell = () => q(`[data-x="cday"][data-d="${D}"]`); if (!cell()) return 'FAIL no cell';
      if (cell().querySelector('.ccmore')) return 'FAIL the cell is still cut off with +n';
      const g = cell().querySelector('.ccg[data-x="ccx"]'); if (!g || !/plans/.test(g.textContent) || +g.textContent.match(/\d+/)[0] < 4) return 'FAIL plans not grouped: ' + (g && g.textContent);
      if (/Smoke cell four/.test(cell().textContent)) return 'FAIL the group is open before a tap';
      g.click(); await wait(100);
      if (!/Smoke cell four/.test(cell().textContent) || cell().querySelectorAll('.cci.ccsub').length < 4) return 'FAIL tapping the group did not show them all';
      cell().querySelector('.ccg').click(); await wait(100);
      if (/Smoke cell four/.test(cell().textContent)) return 'FAIL tapping again did not fold';
      const fri = q('[data-x="cday"][data-d="2026-11-27"] .cci.k-pil'); if (!fri || !/Pilates/.test(fri.textContent)) return 'FAIL no pilates on Friday 27 Nov';
      if (q('[data-x="cday"][data-d="2026-11-26"] .cci.k-pil') && !(bdy('2026-11-26') || {}).pilates) return 'FAIL pilates on a Thursday';
      if (!q('[data-x="cday"][data-d="2026-11-30"] .cci.k-pil')) return 'FAIL no pilates on Monday 30 Nov';
      return true;
    } finally { L.splice(n0); CCX.clear(); save(); render() }
  });
  await step('Overview › Calendar: deadlines, challenges, meal day, monthly to-dos and the period in the cells; the day details in sections', async () => {
    const x = X(), w0 = JSON.stringify(x.wg || []), c0 = JSON.stringify(x.chal || []), p0 = JSON.stringify(x.per || null);
    try {
      (x.wg = x.wg || []).push({ id: 'smkwg', b: 'vs', t: 'Smoke deadline', by: '2026-11-26' });
      (x.chal = x.chal || []).push({ id: 'smkch', n: 'Smoke challenge', k: 'pil', from: '2026-11-24', to: '2026-11-28', goal: 0 });
      x.per = { ...(x.per || {}), start: '2026-11-10', len: 28 };
      await go('overview', 'cal'); const c = calS(); c.y = 2026; c.m = 10; c.sel = '2026-11-30'; CCX.clear(); await go('overview', 'cal');
      const has = (d, sel, re) => qa(`[data-x="cday"][data-d="${d}"] ${sel}`).some(e => re.test(e.textContent));
      if (!has('2026-11-26', '.cci.k-wg', /Smoke deadline/)) return 'FAIL no deadline on 26 Nov';
      if (!has('2026-11-24', '.cci.k-chal', /Smoke challenge/) || !has('2026-11-28', '.cci.k-chal', /Smoke challenge/)) return 'FAIL challenge start or last day missing';
      if (!has('2026-11-25', '.cci.k-todo', /Plan the meals/)) return 'FAIL no meal planning day on Wed 25 Nov';
      if (!has('2026-11-30', '.cci', /Monthly recap/)) return 'FAIL no monthly to-dos on the last day';
      if (!q('[data-x="cday"][data-d="2026-11-11"] .ccper.log') || q('[data-x="cday"][data-d="2026-11-20"] .ccper')) return 'FAIL period mark';
      if (perOf('2026-12-09') !== 'est') return 'FAIL estimated period in December';
      const h = qa('.cdd .cdsec h5').map(e => e.textContent).join('|'); if (!/On the day/.test(h)) return 'FAIL details sections: ' + h;
      if (!qa('.cdd .cdx').some(e => /Monthly recap/.test(e.textContent))) return 'FAIL the to-do is not in the details';
      if (!q('.cdd .cdh b') || !/30 November/.test(q('.cdd .cdh b').textContent)) return 'FAIL details header';
      return true;
    } finally { x.wg = JSON.parse(w0); x.chal = JSON.parse(c0); if (p0 === 'null') delete x.per; else x.per = JSON.parse(p0); save(); render() }
  });
  await step('Work: 3 h 45 min or more counts as the full 4 h; Enjoyment shows Experiences before Adventure in one column', async () => {
    const x = X(), k = '2026-11-20', d = x.d[k] = x.d[k] || {}, w0 = d.work;
    try {
      d.work = 224; if (info(k).wrk) return 'FAIL 3:44 counted as full';
      d.work = 225; if (!info(k).wrk) return 'FAIL 3:45 not counted as full';
      d.work = 240; if (!info(k).wrk) return 'FAIL 4 h not counted';
      await go('rhythm', 'enjoy');
      const ex = q('.g2>.enjx'), ad = [...qa('.g2>.xs')].find(e => /Adventure/.test(e.querySelector('h3').textContent));
      if (!ex || !ad) return 'FAIL sections not found';
      if (getComputedStyle(ex).order !== '0') return 'FAIL Experiences reordered at desktop size';
      return true;
    } finally { if (w0 === undefined) delete d.work; else d.work = w0; save(); render() }
  });
  await step('Bills: the price changes every month (empty each new month, last month as a hint); expenses keep theirs; ✎ switches', async () => {
    const x = X(), b0 = JSON.stringify(x.bills), x0 = JSON.stringify(x.mexs || []), bm0 = JSON.stringify(x.bm || {}), xm0 = JSON.stringify(x.xm || {});
    try {
      const M = MP(), N = mAdd(M, 1);
      x.bills.push({ id: 'bsmk', n: 'Smoke power', a: 2000, due: 10, since: M, from: today(), j: 'half' });
      (x.mexs = x.mexs || []).push({ id: 'xsmk', n: 'Smoke rent', a: 9000, due: 5, since: M, from: today() });
      const rb = kRec('bill', M); rb.bsmk = { n: 'Smoke power', a: 2000, due: 10, paid: '' };
      const rx = kRec('mex', M); rx.xsmk = { n: 'Smoke rent', a: 9000, due: 5, paid: '' };
      rb.bsmk.a = 2350;
      if (kMonth('bill', N).bsmk.a !== null) return 'FAIL next month copied the bill amount';
      if (kMonth('mex', N).xsmk.a !== 9000) return 'FAIL the expense did not keep its amount';
      const html = kRow('bill', N, kMonth('bill', N), 'bsmk', today());
      if (!/placeholder="last 2,350"/.test(html) || !/enter this month/.test(html)) return 'FAIL no hint of last month';
      if (kTotals('bill', N).na < 1) return 'FAIL amounts to enter not counted';
      rb.bsmk.a = 2350; const old = kRec('bill', N); old.bsmk.a = 2350; const bv = x.bvmig; delete x.bvmig; bvMig(); const was = x.bvmig; x.bvmig = bv;
      if (was && kMonth('bill', N).bsmk.a !== null) return 'FAIL an amount copied into the month ahead was not emptied';
      if (was && kMonth('mex', N).xsmk.a !== 9000) return 'FAIL the expense ahead was emptied';
      delete x.bm[N].bsmk;
      x.bills.find(z => z.id === 'bsmk').pr = 's';
      if (kMonth('bill', N).bsmk.a !== 2350) return 'FAIL a same-price bill did not carry its amount';
      return true;
    } finally { x.bills = JSON.parse(b0); x.mexs = JSON.parse(x0); x.bm = JSON.parse(bm0); x.xm = JSON.parse(xm0); save(); render() }
  });
  await step('Year: the Season under the Year Wheel follows the month on the wheel, now marked, text edited in a long field with ✎, a photo added and removed, in the report', async () => {
    const x = X(), s0 = JSON.stringify(x.sea || null);
    try {
      await go('overview', 'goals');
      const yw = q('[data-jump="yearwheel"]'), ss = q('[data-jump="seasons"]'); if (!ss) return 'FAIL no Seasons section';
      if (!(yw.compareDocumentPosition(ss) & Node.DOCUMENT_POSITION_FOLLOWING)) return 'FAIL Seasons is not under the Year Wheel';
      if (qa('.sea').length !== 1 || !q('.sea.on[data-jump="sea:f"]')) return 'FAIL expected only fall (30 Nov), marked as now';
      if (!/100% through · day 91 of 91/.test(q('.sea.on .ywk').textContent) || !q('.sea.on .seapr')) return 'FAIL season progress: ' + q('.sea.on .ywk').textContent;
      q('[data-x="yw"][data-i="0"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await wait(150);
      if (qa('.sea').length !== 1 || !q('.sea[data-jump="sea:w"]') || q('.sea.on')) return 'FAIL January on the wheel does not show winter (not now)';
      if (!/soups and teas/.test(q('[data-jump="sea:w"] .seatx').textContent)) return 'FAIL winter text';
      q('[data-x="seaed"][data-k="w"]').click(); await wait(100);
      if ($('edlg').hidden || $('etxa').hidden || !$('etext').hidden || !/soups/.test($('etxa').value)) return 'FAIL ✎ did not open the long field with the text';
      if (q('.sea [data-seaimg], .sea [data-x="searm"]')) return 'FAIL photo buttons still show in the season';
      if (!q('#edlg [data-seaimg="w"]')) return 'FAIL no photo button in the ✎ dialog';
      $('etxa').value = 'Smoke winter: soups, teas and films'; $('esave').click(); await wait(150);
      if ((x.sea || {}).w.t !== 'Smoke winter: soups, teas and films' || !/Smoke winter/.test(q('[data-jump="sea:w"] .seatx').textContent)) return 'FAIL text not saved';
      const c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillRect(0, 0, 8, 8);
      const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer(); dt.items.add(new File([blob], 'winter.png', { type: 'image/png' }));
      q('[data-x="seaed"][data-k="w"]').click(); await wait(100);
      const inp = q('#edlg [data-seaimg="w"]'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
      if (!(await until(() => (x.sea.w || {}).path, 8000))) return 'FAIL photo not uploaded: ' + (SEAUP.w || '');
      await wait(100); if (!q('[data-jump="sea:w"] .seapic img')) return 'FAIL photo not shown';
      if (!q('#seaph img') || !q('#edlg [data-x="searm"][data-k="w"]')) return 'FAIL the ✎ dialog did not show the new photo';
      q('#edlg [data-x="searm"][data-k="w"]').click(); await wait(100); q('#cbtns button').click(); await wait(150);
      if (x.sea.w.path) return 'FAIL photo not removed';
      if ($('edlg').hidden || q('#seaph img')) return 'FAIL the ✎ dialog closed or still shows the photo';
      $('ecancel') ? $('ecancel').click() : editClose(); await wait(50);
      const r = reportModel('2026-11').blocks.find(b => b.h === 'The season'); if (!r || !/^Fall: /.test(r.text)) return 'FAIL report: ' + JSON.stringify(r);
      const rw = reportModel('2026-12').blocks.find(b => b.h === 'The season'); if (!rw || !/Smoke winter/.test(rw.text)) return 'FAIL December report';
      return true;
    } finally { YWSEL = null; if (s0 === 'null') delete x.sea; else x.sea = JSON.parse(s0); save(); render() }
  });
  await step('Year: Main goals below the year goals, without ticks, and added from the field', async () => {
    await go('overview', 'goals');
    const secs = qa('section').filter(s => s.offsetParent), gi = secs.findIndex(s => /Goals for the year/.test(s.textContent)), mi = secs.findIndex(s => s.dataset.jump === 'maingoals');
    if (!(gi >= 0 && mi > gi)) return 'FAIL Main goals is not below the year goals';
    const m = secs[mi], items = [...m.querySelectorAll('.mgl li')].map(l => l.firstElementChild.textContent);
    if (items[0] !== 'Straight, slow, content' || items.length !== 6) return 'FAIL the six main goals are not there: ' + items.join(' | ');
    if (m.querySelector('.box,[type=checkbox],[data-x="gtick"]')) return 'FAIL main goals have a tick';
    const i = m.querySelector('[data-xe="mgadd"]'); i.value = 'Smoke main goal'; m.querySelector('[data-x="mgadd"]').click(); await wait(100);
    if (X().mg.at(-1) !== 'Smoke main goal') return 'FAIL not added';
    return reportModel(MP()).blocks.some(b => b.h === 'Main goals' && b.items.includes('Enjoy life')) || 'FAIL Main goals not in the report';
  });

  await step('Week: the week arrows sit in the Week card, above the grid, not in the header', async () => {
    await go('overview', 'week');
    if (q('.mast #prev,.mast #next')) return 'FAIL arrows still in the header';
    const nav = q('.wknav'), grid = q('.wgrid'); if (!nav || !grid) return 'FAIL no arrows or no grid';
    if (!(nav.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING)) return 'FAIL arrows are not above the grid';
    if (q('#now')) return 'FAIL "This week" shows while on this week';
    const h0 = q('.wh').textContent; q('#next').click(); await wait(100);
    const moved = q('.wh').textContent !== h0 && !!q('#now'); q('#now').click(); await wait(100);
    return (moved && q('.wh').textContent === h0) || 'FAIL the arrows or This week did not move the week';
  });

  await step('quotes: 6 per page with a pager', async () => {
    const L = X().quotes = X().quotes || []; for (let i = 0; i < 8; i++) L.push({ t: 'Smoke quote ' + i });
    await go('belonging', 'self');
    const s = q('[data-jump="quotes"]'), n = s.querySelectorAll('.qt').length, pg = (s.querySelector('.qpg') || {}).textContent || '';
    return (n === 6 && /Page 1 of/.test(pg)) || `FAIL ${n} on the page, pager "${pg}"`;
  });

  await step('monthly report: has the new parts and builds a PDF', async () => {
    const m = reportModel(MP()), hs = m.blocks.map(b => b.h);
    for (const h of ['Work goals reached', 'Content calendar', 'Weekly care, appointments and checkups', 'Challenges this month']) if (!hs.includes(h)) return 'FAIL missing ' + h;
    if (!rmd(m).includes('Smoke test goal')) return 'FAIL the reached goal is not in the report';
    if (!window.jspdf) return 'PDF library not loaded (offline?), text report fine';
    const d = rpdf(m); return (d && d.internal.getNumberOfPages() >= 1) || 'FAIL no PDF';
  });

  await step('saving: changes reach the server', async () => {
    save(); const t0 = Date.now();
    while (Date.now() - t0 < 10000) {
      const rows = await fetch('/__rows?data=1').then(r => r.json()), core = rows.find(r => r.period === 'core');
      if (core && JSON.stringify(core.data).includes('Smoke test goal')) return `saved in ${((Date.now() - t0) / 1000).toFixed(1)} s`;
      await wait(250);
    }
    return 'FAIL the core row on the server still does not have the new goal after 10 s';
  });

  return R;
};
