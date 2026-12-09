// Barber screen logic.
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ampm = t => { const [h, m] = t.split(':').map(Number); return ((h + 11) % 12 + 1) + ':' + ('0' + m).slice(-2) + ' ' + (h < 12 ? 'AM' : 'PM'); };
  let pin = '', timer, toastT, last = '';
  try { pin = sessionStorage.getItem('barber_pin') || ''; } catch (e) {}
  function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 4000); }
  const call = (a, p) => API.call(a, Object.assign({ pin }, p || {}));

  function tags(x) {
    return (x.noShows ? '<span class="tag warn">' + x.noShows + ' no-show' + (x.noShows > 1 ? 's' : '') + '</span>' : '') + (x.credits ? '<span class="tag gold">Free cut ready</span>' : '') + (x.visits ? '<span class="tag">' + x.visits + ' visits</span>' : '');
  }
  function job(kind, x, time) {
    const sv = x.status === 'Serving', btns = [];
    if (!sv) btns.push('<button class="btn btn-ink btn-sm" data-s="start">Start</button>');
    btns.push('<button class="btn btn-ok btn-sm" data-s="done">Done</button>');
    if (x.credits) btns.push('<button class="btn btn-ok btn-sm" data-s="done" data-f="1">Done, free cut</button>');
    btns.push('<button class="btn btn-ghost btn-sm" data-s="noshow">No-show</button>');
    return '<div class="job' + (sv ? ' serving' : '') + '" data-k="' + kind + '" data-id="' + esc(x.id) + '"><div class="top"><span class="nm">' + esc(x.name) + '</span><span class="tm">' + esc(time) + '</span></div><div><b>' + esc(x.service) + '</b> · <a href="tel:' + esc(x.phone) + '">' + esc(x.phone) + '</a></div><div class="tags">' + tags(x) + '</div><div class="acts">' + btns.join('') + '</div></div>';
  }
  function paint(d) {
    $('#stats').innerHTML = [[d.queue.filter(x => x.status === 'Waiting').length, 'waiting'], [d.appts.length, 'booked today'], [d.stats.done, 'done today'], [d.stats.noShows, 'no-shows']].map(s => '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>').join('');
    $('#q').innerHTML = d.queue.map((x, i) => job('queue', x, x.status === 'Serving' ? 'In chair' : '#' + (i + 1))).join('') || '<p class="mute">No one waiting.</p>';
    $('#a').innerHTML = d.appts.map(x => job('appt', x, ampm(x.start))).join('') || '<p class="mute">No bookings today.</p>';
    $('#blocks').innerHTML = d.blocks.length ? d.blocks.map(b => '<div class="appt"><span>' + ampm(b.start) + ' to ' + ampm(b.end) + ' <span class="mute">· ' + esc(b.note) + '</span></span><button class="btn btn-ghost btn-sm" data-u="' + b.row + '">Remove</button></div>').join('') : '<p class="mute">No blocked time today.</p>';
    $('#pause').textContent = d.bookingOpen ? 'Pause online booking' : 'Resume online booking'; $('#pause').dataset.open = d.bookingOpen ? '' : '1';
    $('#clock').textContent = 'Now ' + ampm(d.now);
    document.querySelectorAll('.job .acts button').forEach(b => b.onclick = async () => {
      const j = b.closest('.job'); b.disabled = true;
      try { await call('act', { kind: j.dataset.k, id: j.dataset.id, step: b.dataset.s, free: b.dataset.f ? 1 : 0 }); refresh(); } catch (e) { toast(e.message, 1); b.disabled = false; }
    });
    document.querySelectorAll('[data-u]').forEach(b => b.onclick = async () => { try { await call('unblock', { row: b.dataset.u }); refresh(); } catch (e) { toast(e.message, 1); } });
  }
  async function refresh() {
    try { const d = await call('day'); const sig = JSON.stringify(d); if (sig !== last) { last = sig; paint(d); } }
    catch (e) { if (/PIN/.test(e.message)) logout(e.message); else toast(e.message, 1); }
  }
  function enter() { $('#gate').hidden = true; $('#app').hidden = false; $('#topacts').hidden = false; refresh(); clearInterval(timer); timer = setInterval(refresh, 8000); }
  function logout(msg) { try { sessionStorage.removeItem('barber_pin'); } catch (e) {} pin = ''; clearInterval(timer); $('#app').hidden = true; $('#topacts').hidden = true; $('#gate').hidden = false; $('#perr').textContent = msg || ''; }
  $('#pgo').onclick = async () => {
    pin = $('#pin').value; $('#perr').textContent = '';
    try { await call('day'); try { sessionStorage.setItem('barber_pin', pin); } catch (e) {} last = ''; enter(); } catch (e) { $('#perr').textContent = e.message; pin = ''; }
  };
  $('#pin').addEventListener('keydown', e => { if (e.key === 'Enter') $('#pgo').click(); });
  $('#out').onclick = () => logout();
  $('#bk').onclick = async () => { try { await call('block', { start: $('#b1').value, end: $('#b2').value, note: $('#bnote').value }); toast('Time blocked.'); $('#b1').value = $('#b2').value = $('#bnote').value = ''; refresh(); } catch (e) { toast(e.message, 1); } };
  $('#pause').onclick = async () => { try { await call('setopen', { open: !!$('#pause').dataset.open }); refresh(); } catch (e) { toast(e.message, 1); } };
  if (API.demo) $('#demo').hidden = false;
  if (pin) { call('day').then(enter).catch(() => logout()); }
})();
