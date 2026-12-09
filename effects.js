// UI effects: tilt cards, magnetic buttons, cursor spotlight, scroll reveal, sticky header, back to top.
// Pointer effects only run with a mouse; motion is skipped when the visitor prefers reduced motion.
(function () {
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  function reveal(root) {
    const els = (root || document).querySelectorAll('.reveal:not(.in)');
    if (calm || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
    els.forEach(e => io.observe(e));
  }

  function bind(root) {
    if (!fine || calm) return;
    (root || document).querySelectorAll('.tilt:not([data-fx])').forEach(el => {
      el.dataset.fx = 1;
      el.addEventListener('pointermove', ev => {
        const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width - .5, y = (ev.clientY - r.top) / r.height - .5;
        el.style.transform = 'perspective(800px) rotateX(' + (-y * 8).toFixed(2) + 'deg) rotateY(' + (x * 8).toFixed(2) + 'deg) translateZ(0)';
        el.style.setProperty('--gx', (x + .5) * 100 + '%'); el.style.setProperty('--gy', (y + .5) * 100 + '%');
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
    (root || document).querySelectorAll('.magnet:not([data-fx])').forEach(el => {
      el.dataset.fx = 1;
      el.addEventListener('pointermove', ev => {
        const r = el.getBoundingClientRect();
        el.style.transform = 'translate(' + ((ev.clientX - r.left - r.width / 2) * .22).toFixed(1) + 'px,' + ((ev.clientY - r.top - r.height / 2) * .3).toFixed(1) + 'px)';
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  function spotlight() {
    if (!fine || calm) return;
    document.querySelectorAll('[data-spot]').forEach(el => {
      el.addEventListener('pointermove', ev => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--sx', ev.clientX - r.left + 'px'); el.style.setProperty('--sy', ev.clientY - r.top + 'px');
      });
    });
  }

  function chrome() {
    const hd = document.querySelector('.site-head'), up = document.getElementById('up');
    const on = () => { const y = scrollY; if (hd) hd.classList.toggle('stuck', y > 24); if (up) up.classList.toggle('show', y > 700); };
    addEventListener('scroll', on, { passive: true }); on();
    if (up) up.onclick = () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    const nav = document.getElementById('nav'), burger = document.getElementById('burger');
    if (burger) {
      burger.onclick = () => { const o = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', o); };
      nav.addEventListener('click', e => { if (e.target.closest('a')) { nav.classList.remove('open'); burger.setAttribute('aria-expanded', false); } });
    }
  }

  window.FX = { reveal, bind, refresh: root => { reveal(root); bind(root); } };
  document.addEventListener('DOMContentLoaded', () => { FX.refresh(); spotlight(); chrome(); });
})();
