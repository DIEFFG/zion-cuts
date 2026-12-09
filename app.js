// Customer site logic.
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => ('0' + n).slice(-2);
  const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ampm = t => { const [h, m] = t.split(':').map(Number); return ((h + 11) % 12 + 1) + ':' + pad(m) + ' ' + (h < 12 ? 'AM' : 'PM'); };
  const longDate = s => { const d = new Date(s + 'T12:00:00'); return DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; };
  const money = p => +p ? '$' + (+p % 1 ? (+p).toFixed(2) : +p) : null;
  let toastT; function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 4200); }
  const busy = (b, on, txt) => { if (!b) return; if (on) { b.dataset.t = b.textContent; b.textContent = txt || 'Please wait…'; } else if (b.dataset.t) b.textContent = b.dataset.t; b.disabled = on; };

  const st = { shop: null, services: [], svc: null, date: null, time: null, qTimer: null, qPhone: '' };
  const CFG = window.CONFIG.SHOP;
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  /* ---------- init ---------- */
  function paintShop(name) {
    document.title = name + ' | Book a cut or join the queue';
    $('#brand').textContent = name; $('#fname').textContent = name;
    const w = name.split(/\s+/); $('#h1').innerHTML = esc(w[0]) + (w.length > 1 ? '<span>' + esc(w.slice(1).join(' ')) + '</span>' : '');
  }
  function paintLive(l, open) {
    const dot = $('#dot');
    if (!open) { dot.className = 'dot off'; $('#chair').textContent = 'Bookings are paused'; $('#nextbig').textContent = 'Back soon'; $('#nextsub').textContent = 'Please check again later'; }
    else {
      dot.className = 'dot' + (l.chair === 'busy' ? ' busy' : ''); $('#chair').textContent = l.chair === 'busy' ? 'Barber is with a customer' : 'Chair is free';
      const n = l.next; const today = dstr(new Date());
      $('#nextbig').textContent = n ? ampm(n.time) : 'Fully booked'; $('#nextsub').textContent = n ? 'Next opening ' + (n.date === today ? 'today' : longDate(n.date)) : 'No openings in the next two weeks';
    }
    $('#lw').textContent = l.waiting; $('#lm').textContent = l.wait;
  }
  function paintVisit(shop) {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], closed = String(shop.closedDays).split(',').map(s => s.trim());
    $('#hrs').innerHTML = days.map((d, i) => '<span>' + d + '</span><b>' + (closed.includes(String(i)) ? 'Closed' : ampm(shop.open) + ' to ' + ampm(shop.close)) + '</b>').join('');
    $('#addr').textContent = CFG.address || ''; $('#tel').innerHTML = CFG.phone ? '<a href="tel:' + esc(CFG.phone.replace(/[^\d+]/g, '')) + '">' + esc(CFG.phone) + '</a>' : '';
    $('#every').textContent = shop.loyaltyEvery;
  }
  function paintServices() {
    $('#svcs').innerHTML = st.services.map((s, i) => {
      const p = money(s.price);
      return '<button class="svc tilt reveal" data-i="' + i + '"><div><div class="t">' + esc(s.name) + '</div><div class="d">About ' + s.minutes + ' minutes</div></div><div class="f">' + (p ? '<span class="price">' + p + '</span>' : '<span class="price tba">Ask in shop</span>') + '<span class="go">Book this ›</span></div></button>';
    }).join('');
    $('#chips').innerHTML = st.services.map((s, i) => '<button class="chip" data-i="' + i + '" aria-pressed="false">' + esc(s.name) + '<small>' + s.minutes + ' min' + (money(s.price) ? ' · ' + money(s.price) : '') + '</small></button>').join('');
    $('#qs').innerHTML = st.services.map(s => '<option value="' + esc(s.id) + '">' + esc(s.name) + ' (' + s.minutes + ' min)</option>').join('');
    document.querySelectorAll('.svc').forEach(b => b.onclick = () => { pickService(+b.dataset.i); $('#book').scrollIntoView({ behavior: 'smooth' }); });
    document.querySelectorAll('.chip').forEach(b => b.onclick = () => pickService(+b.dataset.i));
    FX.refresh($('#svcs'));
  }
  function paintDays() {
    const closed = String(st.shop.closedDays).split(',').map(s => s.trim()), out = [];
    for (let i = 0; i <= st.shop.daysAhead; i++) { const d = new Date(Date.now() + i * 864e5), c = closed.includes(String(d.getDay())); out.push('<button class="day" data-d="' + dstr(d) + '" aria-pressed="false"' + (c ? ' disabled title="Closed"' : '') + '><small>' + (i === 0 ? 'Today' : DAY[d.getDay()]) + '</small><b>' + d.getDate() + '</b><small>' + MON[d.getMonth()] + '</small></button>'); }
    $('#days').innerHTML = out.join('');
    document.querySelectorAll('.day').forEach(b => b.onclick = () => pickDay(b.dataset.d));
  }
  const unlock = (id, on) => $(id).classList.toggle('locked', !on);

  function pickService(i) {
    st.svc = st.services[i]; st.time = null;
    document.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
    unlock('#s2', true); $('#bdone').hidden = true; $('#steps').hidden = false;
    if (st.date) loadTimes(); else { unlock('#s3', false); unlock('#s4', false); }
  }
  function pickDay(d) {
    st.date = d; st.time = null;
    document.querySelectorAll('.day').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === d));
    loadTimes();
  }
  async function loadTimes() {
    unlock('#s3', true); unlock('#s4', false); $('#times').innerHTML = '<div class="skeleton" style="grid-column:1/-1"></div>';
    try {
      const t = await API.call('slots', { date: st.date, minutes: st.svc.minutes });
      $('#times').innerHTML = t.length ? t.map(x => '<button class="time" aria-pressed="false" data-t="' + x + '">' + ampm(x) + '</button>').join('') : '<span class="empty">No openings that day. Try another day.</span>';
      document.querySelectorAll('.time').forEach(b => b.onclick = () => { st.time = b.dataset.t; document.querySelectorAll('.time').forEach(x => x.setAttribute('aria-pressed', x === b)); unlock('#s4', true); });
    } catch (e) { $('#times').innerHTML = '<span class="err">' + esc(e.message) + '</span>'; }
  }

  /* ---------- booking ---------- */
  function icsFile(b) {
    const s = b.date.replace(/-/g, '') + 'T' + b.start.replace(':', '') + '00', e0 = new Date(b.date + 'T' + b.start + ':00'); e0.setMinutes(e0.getMinutes() + b.minutes);
    const e = dstr(e0).replace(/-/g, '') + 'T' + pad(e0.getHours()) + pad(e0.getMinutes()) + '00';
    const t = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Barber//EN', 'BEGIN:VEVENT', 'UID:' + b.id + '@barber', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + s, 'DTEND:' + e, 'SUMMARY:' + b.service + ' at ' + $('#brand').textContent, 'DESCRIPTION:Booking code ' + b.id, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    return URL.createObjectURL(new Blob([t], { type: 'text/calendar' }));
  }
  $('#bgo').onclick = async () => {
    $('#berr').textContent = ''; const b = $('#bgo'); busy(b, true, 'Booking…');
    try {
      const r = await API.call('book', { service: st.svc.id, date: st.date, start: st.time, name: $('#bn').value, phone: $('#bp').value });
      LS.set('barber_phone', $('#bp').value); LS.set('barber_name', $('#bn').value);
      $('.steps').hidden = true; const d = $('#bdone'); d.hidden = false;
      d.innerHTML = '<div class="ticket"><div class="pole-strip"></div><div class="k">You’re booked</div><div class="time-big">' + ampm(r.start) + '</div><div>' + esc(r.service) + ' · ' + longDate(r.date) + '</div><div class="code"><div><div class="k">Booking code</div><b>' + esc(r.id) + '</b></div><div class="acts" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-brass btn-sm" download="booking.ics" href="' + icsFile(r) + '">Add to calendar</a><button class="btn btn-line btn-sm" id="again">Book another</button></div></div></div><p class="hint" style="margin-top:14px">Take a screenshot of this. To change or cancel, use <b>My visits</b> with your phone number, at least 1 hour before.</p>';
      $('#again').onclick = () => { d.hidden = true; $('.steps').hidden = false; st.time = null; loadTimes(); };
      d.scrollIntoView({ behavior: 'smooth', block: 'center' }); refreshLive();
    } catch (e) { $('#berr').textContent = e.message; loadTimes(); } finally { busy(b, false); }
  };

  /* ---------- queue ---------- */
  function showQueue(r) {
    clearInterval(st.qTimer);
    if (!r) { $('#qform').hidden = false; $('#qlive').hidden = true; return; }
    $('#qform').hidden = true; const e = $('#qlive'); e.hidden = false;
    e.innerHTML = r.serving ? '<div class="qnum" style="font-size:72px">You’re up</div><p style="margin-top:10px">Head to the chair now.</p>'
      : '<div class="mute">Your place in line</div><div class="qnum">#' + r.pos + '</div><p>' + (r.wait ? 'About <b>' + r.wait + ' min</b> wait.' : '<b>You’re next.</b>') + ' This page updates by itself.</p><div class="note">Aim to arrive 10 minutes before your turn. If you’re not here when called, the next person goes ahead.</div><button class="btn btn-ghost btn-sm" id="leave" style="margin-top:16px">Leave the queue</button>';
    const lv = $('#leave'); if (lv) lv.onclick = async () => { try { await API.call('leave', { phone: st.qPhone }); toast('You left the queue.'); showQueue(null); refreshLive(); } catch (x) { toast(x.message, 1); } };
    st.qTimer = setInterval(async () => { try { const n = await API.call('qstat', { phone: st.qPhone }); if (!n) { showQueue(null); toast('Your turn in the queue has finished.'); } else showQueue(n); } catch (x) {} }, 15000);
  }
  $('#qgo').onclick = async () => {
    $('#qerr').textContent = ''; const b = $('#qgo'); busy(b, true, 'Joining…');
    try { st.qPhone = $('#qp').value; const r = await API.call('join', { service: $('#qs').value, name: $('#qn').value, phone: st.qPhone }); LS.set('barber_phone', st.qPhone); showQueue(r); refreshLive(); }
    catch (e) { $('#qerr').textContent = e.message; } finally { busy(b, false); }
  };
  $('#qchk').onclick = async () => {
    $('#qerr').textContent = ''; st.qPhone = $('#qp').value;
    if (!st.qPhone) { $('#qerr').textContent = 'Enter your phone number above.'; return; }
    try { const r = await API.call('qstat', { phone: st.qPhone }); if (r) showQueue(r); else $('#qerr').textContent = 'That number isn’t in the queue.'; } catch (e) { $('#qerr').textContent = e.message; }
  };

  /* ---------- my visits ---------- */
  async function loadMine() {
    $('#merr').textContent = ''; const b = $('#mgo'); busy(b, true, 'Looking…');
    try {
      const phone = $('#mp').value, r = await API.call('mine', { phone });
      if (!r.known) { $('#mres').innerHTML = '<div class="note">No visits yet for this number. Your first stamp comes after your first cut.</div>'; return; }
      const n = r.every, filled = r.stamps, left = n - filled;
      let h = '<p style="margin-top:20px"><b>' + (r.name ? 'Hi ' + esc(r.name.split(' ')[0]) : 'Welcome back') + '</b> · ' + r.visits + ' visit' + (r.visits === 1 ? '' : 's') + '</p><div class="stamps" aria-label="' + filled + ' of ' + n + ' stamps">';
      for (let i = 0; i < n; i++) h += '<div class="stamp' + (i < filled ? ' on' : '') + (r.credits && i === n - 1 ? ' free' : '') + '">' + (i < filled ? '✓' : i + 1) + '</div>';
      h += '</div>' + (r.credits ? '<div class="note"><b>You have ' + r.credits + ' free cut' + (r.credits > 1 ? 's' : '') + '.</b> Tell your barber to apply it.</div>' : '<p>' + left + ' more visit' + (left === 1 ? '' : 's') + ' until your free cut.</p>');
      if (r.queue) h += '<div class="appt"><span>In the queue: <b>#' + r.queue.pos + '</b>, about ' + r.queue.wait + ' min</span></div>';
      h += r.upcoming.map(a => '<div class="appt"><div><b>' + esc(a.service) + '</b><br>' + longDate(a.date) + ' at ' + ampm(a.start) + ' <span class="mute">· code ' + esc(a.id) + '</span></div><button class="btn btn-ghost btn-sm" data-c="' + esc(a.id) + '">Cancel booking</button></div>').join('');
      $('#mres').innerHTML = h;
      document.querySelectorAll('[data-c]').forEach(x => x.onclick = async () => { try { await API.call('cancel', { id: x.dataset.c, phone }); toast('Booking cancelled.'); refreshLive(); loadMine(); } catch (e) { toast(e.message, 1); } });
    } catch (e) { $('#merr').textContent = e.message; } finally { busy(b, false); }
  }
  $('#mgo').onclick = loadMine;

  /* ---------- boot ---------- */
  async function refreshLive() { try { const d = await API.call('init'); paintLive(d.live, d.shop.bookingOpen); } catch (e) {} }
  async function boot() {
    $('#yr').textContent = new Date().getFullYear(); if (API.demo) $('#demo').hidden = false;
    const p = LS.get('barber_phone'); if (p) { $('#bp').value = p; $('#qp').value = p; $('#mp').value = p; } const n = LS.get('barber_name'); if (n) { $('#bn').value = n; $('#qn').value = n; }
    paintShop(CFG.name); $('#tag').textContent = CFG.tagline;
    try {
      const d = await API.call('init'); st.shop = d.shop; st.services = d.services;
      paintShop(d.shop.name || CFG.name); paintVisit(d.shop); paintServices(); paintDays(); paintLive(d.live, d.shop.bookingOpen);
      if (!d.shop.bookingOpen) { document.querySelectorAll('#bgo,#qgo').forEach(b => b.disabled = true); }
      setInterval(refreshLive, 30000);
    } catch (e) { $('#svcs').innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
  }
  boot();
})();
