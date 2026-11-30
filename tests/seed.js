// Test data for the fake Supabase: a test user with about two months of days (no real data). "Today" in the tests is 30 November 2026.
const EMAIL = 'feat@example.test', PASSWORD = 'mock-pass-8Rk3';
function data() {
const pad = n => String(n).padStart(2, '0'), key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const mon = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const S = { weeks: {}, log: [], x: { d: {}, exp: [], gas: [], washes: [], goal: 10000, rt: { morning: ['Water', 'Stretch'], night: ['Read'] },
  rec: { hair: { last: '2026-11-20' }, bed: { last: '2026-11-24', every: 21 } }, per: { start: '2026-11-10', len: 28 },
  lists: { rel_p: [{ t: 'Dinner date', d: '2026-11-24' }, { t: 'Cinema', d: '2026-12-02' }], rel_f: [{ t: 'Coffee with Ana', d: '2026-11-24', done: true }],
    adv_t: [{ t: 'Ohrid trip', d: '2026-12-01' }], fun_e: [{ t: 'Concert', d: '2026-11-24' }], carcheck: [{ t: 'Tyres', d: '2026-11-24' }], groceries: [{ t: 'Milk' }] },
  goals: [], plan: {}, rew: {}, rc: {}, sel: { tab: 'overview', sub: 'cal' }, reg: '2026-11-24', biz: 'Spark & Spice',
  bdays: [{ n: 'Mila', d: '1990-11-24' }, { n: 'Ivo', d: '1985-12-01' }],
  chk: [{ id: 'blood', t: 'Blood checkup', m: 6, last: '2026-11-24' }, { id: 'gyn', t: 'Gynecologist', m: 12, last: '2025-12-01' }] } };
function day(d, full) {
  const k = key(d), g = d.getDay(); if (g < 1 || g > 5) return;
  const mk = key(mon(d)), w = S.weeks[mk] = S.weeks[mk] || { d: [{}, {}, {}, {}, {}], meal: 2, hold: [] };
  if (full) { w.d[g - 1] = { pilates: [1, 3, 5].includes(g), water: 4, fish: true }; S.x.d[k] = { steps: 11000 + d.getDate(), work: 250, neck: true, morning: { Water: true, Stretch: true }, night: { Read: true } }; }
  else { w.d[g - 1] = { water: 2 }; S.x.d[k] = { steps: 3000, work: 60 }; }
}
const range = (a, b, f) => { for (let d = new Date(a + 'T00:00'); d <= new Date(b + 'T00:00'); d.setDate(d.getDate() + 1)) f(new Date(d)); };
range('2025-03-03', '2025-03-28', d => day(d, true));
range('2026-11-02', '2026-11-26', d => day(d, d.getDate() % 3 !== 0));
S.x.d['2026-11-24'].note = 'Long day, but the pitch deck is done.'; S.x.d['2026-11-24'].vlog = 'Today I finally finished the pitch deck.';
S.x.d['2026-11-03'].note = 'Quiet start of the month.';
S.x.exp.push({ d: '2026-11-24', a: 1200 }, { d: '2026-11-24', a: 300 }, { d: '2026-11-25', a: 0 }, { d: '2026-10-30', a: 900 }, { d: '2025-03-10', a: 1500 });
for (let i = 1; i <= 8; i++) S.x.exp.push({ d: '2026-11-' + pad(i + 10), a: 100 * i });
S.x.gas.push({ d: '2026-11-24', a: 2500 }, { d: '2026-10-02', a: 2400 });
S.x.washes.push('2026-11-24', '2026-10-05');
return S;
}
// create the test user on a running mock server
function seed(web = 5500) {
  return fetch('http://localhost:' + web + '/__seed', { method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD, data: data(), updated_at: '2026-11-26T20:00:00Z' }) }).then(r => r.json());
}
module.exports = { seed, EMAIL, PASSWORD };
if (require.main === module) seed(+process.argv[2] || 5500).then(j => console.log('seeded test user', j.id));
