// API layer: talks to Apps Script when CONFIG.API_URL is set, otherwise runs a local demo on this device.
(function () {
  const pad = n => ('0' + n).slice(-2);
  const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const m = t => +t.split(':')[0] * 60 + +t.split(':')[1];
  const hm = t => pad(Math.floor(t / 60)) + ':' + pad(t % 60);
  const digits = p => String(p || '').replace(/\D/g, '');
  const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
  const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

  async function remote(action, payload) {
    const u = new URL(CONFIG.API_URL);
    u.searchParams.set('action', action);
    u.searchParams.set('payload', JSON.stringify(payload || {}));
    let j;
    try { j = await (await fetch(u.toString())).json(); }
    catch (e) { throw new Error('Can’t reach the shop right now. Check your connection and try again.'); }
    if (!j.ok) throw new Error(j.e);
    return j.d;
  }

  /* ---------- demo backend (localStorage) ---------- */
  const KEY = 'barber_demo_v1';
  const seed = () => ({
    settings: { open: '09:00', close: '18:00', step: 15, closedDays: [0], bookingOpen: true, daysAhead: 14, loyaltyEvery: 10, cutoff: 60 },
    services: [
      { id: 'cut', name: 'Haircut', price: 0, minutes: 30 },
      { id: 'cutbeard', name: 'Haircut & Beard', price: 0, minutes: 45 },
      { id: 'beard', name: 'Beard Trim', price: 0, minutes: 20 }
    ],
    appts: [], queue: [], blocks: [], customers: {}
  });
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { return seed(); } };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };
  const cust = (d, phone, name) => d.customers[phone] || (d.customers[phone] = { name: name || '', stamps: 0, credits: 0, noShows: 0, visits: 0 });
  const qList = d => d.queue.filter(x => x.status === 'Waiting' || x.status === 'Serving');
  const qInfo = (d, phone) => { const q = qList(d), i = q.findIndex(x => x.phone === phone); return i < 0 ? null : { id: q[i].id, pos: i + 1, wait: q.slice(0, i).reduce((s, x) => s + x.minutes, 0), serving: q[i].status === 'Serving' }; };

  function slots(d, date, dur) {
    const s = d.settings, now = new Date(), t0 = dstr(now);
    if (!s.bookingOpen || date < t0 || s.closedDays.includes(new Date(date + 'T12:00:00').getDay())) return [];
    if (date > dstr(new Date(now.getTime() + s.daysAhead * 864e5))) return [];
    const busy = d.blocks.filter(b => b.date === date).map(b => [m(b.start), m(b.end)])
      .concat(d.appts.filter(a => a.date === date && a.status === 'Booked').map(a => [m(a.start), m(a.start) + a.minutes]));
    if (date === t0) d.queue.filter(q => q.status === 'Serving').forEach(q => busy.push([0, nowMin() + q.minutes]));
    const out = [];
    for (let t = m(s.open); t + dur <= m(s.close); t += s.step) {
      if (date === t0 && t < nowMin() + 15) continue;
      if (!busy.some(b => t < b[1] && t + dur > b[0])) out.push(hm(t));
    }
    return out;
  }
  function nextOpen(d) {
    const min = Math.min(...d.services.map(s => s.minutes));
    for (let i = 0; i < d.settings.daysAhead; i++) { const date = dstr(new Date(Date.now() + i * 864e5)), s = slots(d, date, min); if (s.length) return { date, time: s[0] }; }
    return null;
  }

  const demo = {
    init() {
      const d = load(), s = d.settings, q = qList(d);
      return { shop: { name: CONFIG.SHOP.name, open: s.open, close: s.close, closedDays: s.closedDays.join(','), bookingOpen: s.bookingOpen, daysAhead: s.daysAhead, loyaltyEvery: s.loyaltyEvery }, services: d.services, today: dstr(new Date()),
        live: { chair: q.some(x => x.status === 'Serving') ? 'busy' : 'free', waiting: q.filter(x => x.status === 'Waiting').length, wait: q.reduce((a, x) => a + x.minutes, 0), next: nextOpen(d) } };
    },
    slots(p) { return slots(load(), p.date, +p.minutes); },
    book(p) {
      const d = load(), phone = digits(p.phone), sv = d.services.find(s => s.id === p.service);
      if (!String(p.name || '').trim() || phone.length < 7) throw new Error('Enter your name and a valid phone number.');
      if (!sv || !slots(d, p.date, sv.minutes).includes(p.start)) throw new Error('That time was just taken. Please pick another.');
      const id = code(); d.appts.push({ id, date: p.date, start: p.start, minutes: sv.minutes, service: sv.name, name: p.name.trim(), phone, status: 'Booked' });
      cust(d, phone, p.name.trim()); save(d);
      return { id, date: p.date, start: p.start, service: sv.name, minutes: sv.minutes };
    },
    cancel(p) {
      const d = load(), a = d.appts.find(x => x.id === String(p.id).toUpperCase() && x.phone === digits(p.phone) && x.status === 'Booked');
      if (!a) throw new Error('Booking not found.');
      if (new Date(a.date + 'T' + a.start + ':00') - new Date() < d.settings.cutoff * 60000) throw new Error('Bookings can’t be changed within ' + d.settings.cutoff + ' minutes of the appointment. Please call the shop.');
      a.status = 'Cancelled'; save(d); return 1;
    },
    join(p) {
      const d = load(), phone = digits(p.phone), sv = d.services.find(s => s.id === p.service);
      if (!d.settings.bookingOpen) throw new Error('The queue is closed right now.');
      if (!String(p.name || '').trim() || phone.length < 7 || !sv) throw new Error('Enter your name, phone number and service.');
      if (qInfo(d, phone)) throw new Error('You’re already in the queue.');
      d.queue.push({ id: code(), name: p.name.trim(), phone, service: sv.name, minutes: sv.minutes, status: 'Waiting' });
      cust(d, phone, p.name.trim()); save(d); return qInfo(d, phone);
    },
    leave(p) { const d = load(), q = qList(d).find(x => x.phone === digits(p.phone) && x.status === 'Waiting'); if (!q) throw new Error('You’re not in the queue.'); q.status = 'Left'; save(d); return 1; },
    qstat(p) { return qInfo(load(), digits(p.phone)); },
    mine(p) {
      const d = load(), phone = digits(p.phone), c = d.customers[phone];
      return { known: !!c, name: c ? c.name : '', every: d.settings.loyaltyEvery, stamps: c ? c.stamps : 0, credits: c ? c.credits : 0, visits: c ? c.visits : 0,
        upcoming: d.appts.filter(a => a.phone === phone && a.status === 'Booked' && a.date >= dstr(new Date())).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
        queue: qInfo(d, phone) };
    },
    day(p) {
      if (String(p.pin) !== '1234') throw new Error('Wrong PIN.');
      const d = load(), t = dstr(new Date()), tag = x => Object.assign({}, x, { credits: (d.customers[x.phone] || {}).credits || 0, noShows: (d.customers[x.phone] || {}).noShows || 0, visits: (d.customers[x.phone] || {}).visits || 0 });
      const n = new Date();
      return { today: t, now: pad(n.getHours()) + ':' + pad(n.getMinutes()), bookingOpen: d.settings.bookingOpen,
        appts: d.appts.filter(a => a.date === t && (a.status === 'Booked' || a.status === 'Serving')).sort((a, b) => m(a.start) - m(b.start)).map(tag),
        queue: qList(d).map(tag), blocks: d.blocks.filter(b => b.date === t).map((b, i) => Object.assign({ row: i }, b)),
        stats: { done: d.appts.filter(a => a.date === t && a.status === 'Done').length + d.queue.filter(q => q.status === 'Done').length, noShows: d.appts.filter(a => a.date === t && a.status === 'NoShow').length } };
    },
    act(p) {
      demo.day(p);
      const d = load(), r = (p.kind === 'appt' ? d.appts : d.queue).find(x => x.id === p.id);
      if (!r) throw new Error('Not found.');
      r.status = { start: 'Serving', done: 'Done', noshow: 'NoShow' }[p.step];
      const c = cust(d, r.phone, r.name);
      if (p.step === 'noshow') c.noShows++;
      if (p.step === 'done') { c.visits++; if (p.free && c.credits > 0) c.credits--; else if (++c.stamps >= d.settings.loyaltyEvery) { c.stamps = 0; c.credits++; } }
      save(d); return 1;
    },
    block(p) {
      demo.day(p);
      if (!p.start || !p.end || m(p.end) <= m(p.start)) throw new Error('Choose a start time before the end time.');
      const d = load(); d.blocks.push({ date: dstr(new Date()), start: p.start, end: p.end, note: p.note || 'Break' }); save(d); return 1;
    },
    unblock(p) { demo.day(p); const d = load(), t = dstr(new Date()); const todays = d.blocks.filter(b => b.date === t); const b = todays[+p.row]; if (b) d.blocks.splice(d.blocks.indexOf(b), 1); save(d); return 1; },
    setopen(p) { demo.day(p); const d = load(); d.settings.bookingOpen = !!p.open; save(d); return 1; }
  };

  window.API = {
    demo: !CONFIG.API_URL,
    call: (action, payload) => CONFIG.API_URL ? remote(action, payload) : new Promise((ok, no) => setTimeout(() => { try { ok(demo[action](payload || {})); } catch (e) { no(e); } }, 140))
  };
})();
