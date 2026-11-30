// The checks, run inside the app page (tests/smoke.js sends this function to the browser). mode: 'desktop' (every flow) or 'phone' (layout).
// Only the fake test user is touched. Returns [{name, ok, info}].
module.exports = async function steps(mode, creds) {
  const R = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true } catch (e) {} await wait(100) } return false };
  const step = async (name, fn) => { try { const r = await fn(); R.push({ name, ok: r !== false && !(typeof r === 'string' && r.startsWith('FAIL')), info: typeof r === 'string' ? r.replace(/^FAIL:? ?/, '') : '' }) } catch (e) { R.push({ name, ok: false, info: e.message }) } };
  const go = async (tab, sub) => { X().sel = { tab, sub }; render(); await wait(150) };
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
  if (mode === 'phone') return R;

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

  await step('work goals: add one with the Add button', async () => {
    await go('rhythm', 'work');
    q('[data-x="wgaddb"]').click(); await wait(100);
    if ($('edlg').hidden) return 'FAIL the dialog did not open';
    $('etext').value = 'Smoke test goal'; q('#eext [data-ek="b"]').value = 'vs'; q('#eext [data-ek="est"]').value = '2'; $('esave').click(); await wait(150);
    const g = wgL().find(z => z.t === 'Smoke test goal');
    return (g && g.b === 'vs' && g.est === 2) || 'FAIL goal not saved as entered';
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

  await step('reminders: "This week" is folded while Today has items, and stays open once opened', async () => {
    const wk = () => secOf(/^Reminders/).querySelector('details[data-rg="This week"]');
    if (!wk()) return 'FAIL This week is not folded';
    if (wk().open) return 'FAIL This week starts open';
    wk().open = true; await wait(50); render(); await wait(50);
    const ok = wk().open; wk().open = false; await wait(50);
    return ok || 'FAIL it closed again after a tap';
  });

  await step('reminders: no pilates challenge line (it is on the Today card)', async () => {
    const r = secOf(/^Reminders/); return !/pilates today/i.test(r.textContent) || 'FAIL a pilates challenge is in Reminders';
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
    save(); await until(() => false, 1500);
    const rows = await fetch('/__rows?data=1').then(r => r.json()), core = rows.find(r => r.period === 'core');
    return (core && JSON.stringify(core.data).includes('Smoke test goal')) || 'FAIL the core row on the server does not have the new goal';
  });

  return R;
};
