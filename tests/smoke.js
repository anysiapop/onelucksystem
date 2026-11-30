// The automatic check before each release: node tests/smoke.js
// Starts the fake Supabase with a test user, opens the app in a hidden Edge (or Chrome) window, clicks through the main things
// at desktop size and checks every page at phone size (375px), then prints what passed. Exit code 1 if anything failed.
// Nothing to install: it uses Node's own WebSocket to drive the browser. Needs Node 22 or newer and Edge or Chrome.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const { start } = require('./mock-server'), { seed, EMAIL, PASSWORD } = require('./seed'), steps = require('./smoke-steps');
const ROOT = path.join(__dirname, '..'), WEB = 5600, API = 5655, DBG = 9339, TODAY = '2026-11-30T10:00:00';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function browserPath() {
  const c = [process.env.SMOKE_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge'];
  return c.find(p => p && fs.existsSync(p));
}
// a tiny DevTools-protocol client
function connect(url) {
  const ws = new WebSocket(url), pend = {}, subs = []; let id = 0;
  ws.onmessage = m => { const j = JSON.parse(m.data); if (j.id && pend[j.id]) { const p = pend[j.id]; delete pend[j.id]; j.error ? p.rej(new Error(j.error.message)) : p.res(j.result) } else subs.forEach(f => f(j)) };
  return new Promise((res, rej) => { ws.onerror = () => rej(new Error('could not reach the browser'));
    ws.onopen = () => res({ send: (method, params = {}) => new Promise((r, j) => { const i = ++id; pend[i] = { res: r, rej: j }; ws.send(JSON.stringify({ id: i, method, params })) }), on: f => subs.push(f), close: () => ws.close() }) });
}

(async () => {
  // the rules every release keeps: same version in both places
  const v = (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/const APP_VERSION='([^']+)'/) || [])[1], vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
  const results = [{ name: 'APP_VERSION matches version.json', ok: v === vj, info: `${v} / ${vj}` }];

  const exe = browserPath(); if (!exe) { console.error('No Edge or Chrome found. Set SMOKE_BROWSER to its path.'); process.exit(2) }
  const srv = await start({ web: WEB, api: API }).catch(e => { console.error('Could not start the test server (ports ' + WEB + '/' + API + ' busy?):', e.message); process.exit(2) });
  await seed(WEB);
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'luck-smoke-'));
  const br = spawn(exe, ['--headless=new', '--remote-debugging-port=' + DBG, '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1200,900', 'about:blank'], { stdio: 'ignore' });
  let page, errors = [];
  const finish = async code => {
    try { const v = await fetch(`http://127.0.0.1:${DBG}/json/version`).then(r => r.json()); const b = await connect(v.webSocketDebuggerUrl); await b.send('Browser.close').catch(() => {}); b.close() } catch (e) { br.kill() }
    if (page) page.close(); await srv.close(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }) } catch (e) {}
    process.exit(code);
  };
  try {
    let list = null; for (let i = 0; i < 60 && !list; i++) { await sleep(250); list = await fetch(`http://127.0.0.1:${DBG}/json/list`).then(r => r.json()).catch(() => null) }
    const tgt = (list || []).find(t => t.type === 'page'); if (!tgt) throw new Error('the browser did not open');
    page = await connect(tgt.webSocketDebuggerUrl);
    page.on(m => {
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description || d.text).split('\n')[0]) }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    });
    await page.send('Runtime.enable'); await page.send('Page.enable');
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `sessionStorage.setItem('fakeNow','${TODAY}')` });
    const run = async (mode, w, h, mobile) => {
      await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      await page.send('Page.navigate', { url: `http://localhost:${WEB}/` }); await sleep(2500);
      const r = await page.send('Runtime.evaluate', { expression: `(${steps.toString()})(${JSON.stringify(mode)},${JSON.stringify({ email: EMAIL, password: PASSWORD })})`, awaitPromise: true, returnByValue: true, timeout: 120000 });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
      results.push(...r.result.value);
    };
    await run('desktop', 1200, 900, false);
    await run('phone', 375, 812, true);
    results.push({ name: 'no errors in the page', ok: !errors.length, info: [...new Set(errors)].slice(0, 5).join(' | ') });
  } catch (e) { results.push({ name: 'the check itself ran', ok: false, info: e.message }) }
  const bad = results.filter(r => !r.ok);
  for (const r of results) console.log(`${r.ok ? '  ok ' : 'FAIL '} ${r.name}${r.info ? '  · ' + r.info : ''}`);
  console.log(bad.length ? `\n${bad.length} of ${results.length} checks failed.` : `\nAll ${results.length} checks passed.`);
  await finish(bad.length ? 1 : 0);
})();
