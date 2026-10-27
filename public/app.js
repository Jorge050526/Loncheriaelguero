const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canTransition = () => !!document.startViewTransition && !reduceMotion.matches;

// Transiciones dentro de la misma página: solo animan los elementos con nombre,
// el resto de la página sigue "vivo" (la clase quita el crossfade de toda la página).
let localTransitions = 0;
const transition = update => {
  const root = document.documentElement;
  localTransitions++;
  root.classList.add('vt-local');
  const vt = document.startViewTransition(update);
  vt.ready.catch(() => {}); // si otra transición la interrumpe, se salta sin errores
  vt.finished.finally(() => { if (--localTransitions === 0) root.classList.remove('vt-local'); });
  return vt;
};

// ── INDICADOR ABIERTO/CERRADO ──
// Días que no se abre aunque toque horario normal (formato 'AAAA-MM-DD': 'motivo').
// Ejemplo: '2026-12-25': 'Navidad'
const DIAS_CERRADO = {
};

(function() {
  const badges = document.querySelectorAll('[data-status]');
  if (!badges.length) return;

  // Horario en minutos desde medianoche, por día (0=Dom … 6=Sáb). null = cerrado.
  const HORARIO = [null, [420, 1020], [420, 1020], [420, 1020], [420, 1020], [420, 1020], [420, 960]];
  const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const fmt = min => {
    const h = Math.floor(min / 60), m = min % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  };

  // Hora de México Centro (UTC-6, sin horario de verano desde 2022)
  const ahora = new Date();
  const mx = new Date(ahora.getTime() + ahora.getTimezoneOffset() * 60000 - 6 * 3600000);
  const clave = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const horarioDe = d => DIAS_CERRADO[clave(d)] !== undefined ? null : HORARIO[d.getDay()];

  const minutos = mx.getHours() * 60 + mx.getMinutes();
  const hoy = horarioDe(mx);
  let abierto = false, texto;

  if (hoy && minutos >= hoy[0] && minutos < hoy[1]) {
    abierto = true;
    texto = `Abierto · Cierra a las ${fmt(hoy[1])}`;
  } else {
    let proxima = '';
    if (hoy && minutos < hoy[0]) {
      proxima = `Abre hoy ${fmt(hoy[0])}`;
    } else {
      for (let i = 1; i <= 14; i++) {
        const d = new Date(mx); d.setDate(mx.getDate() + i);
        const h = horarioDe(d);
        if (!h) continue;
        proxima = `Abre ${i === 1 ? 'mañana' : 'el ' + NOMBRES[d.getDay()]} ${fmt(h[0])}`;
        break;
      }
    }
    const motivo = DIAS_CERRADO[clave(mx)];
    texto = `Cerrado${motivo ? ' por ' + motivo : ''}${proxima ? ' · ' + proxima : ''}`;
  }

  badges.forEach(badge => {
    badge.classList.add(abierto ? 'abierto' : 'cerrado');
    badge.innerHTML = `<span class="status-dot" aria-hidden="true"></span> ${texto}`;
  });
})();

// ── PESTAÑAS DEL MENÚ (indicador con transform + entrada en cascada) ──
(function() {
  const tabs = [...document.querySelectorAll('.menu-tab')];
  if (!tabs.length) return;
  const indicator = document.querySelector('.tab-indicator');
  const slug = tab => tab.getAttribute('aria-controls').replace('tab-', '');
  const list = tabs[0].parentElement;
  const panels = document.querySelector('.menu-panels');
  let current = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');

  // Si el usuario ya bajó, regresa al inicio de la lista (las pestañas quedan fijas arriba)
  function scrollToPanels() {
    const stickyTop = parseFloat(getComputedStyle(list).top) || 0;
    const target = panels.getBoundingClientRect().top + scrollY - stickyTop - list.offsetHeight - 16;
    if (scrollY > target + 1) scrollTo({ top: target, behavior: 'instant' });
  }

  // Numera subtítulos y platillos para que entren en cascada (máx. 18 pasos)
  document.querySelectorAll('.menu-panel').forEach(panel => {
    panel.querySelectorAll('.menu-subcategory, .menu-list-item').forEach((el, n) => el.style.setProperty('--i', Math.min(n, 18)));
  });

  // Reinicia la animación de entrada del panel visible
  function enter(panel, first = false) {
    if (reduceMotion.matches) return;
    panel.classList.remove('is-entering', 'is-first');
    void panel.offsetWidth;
    panel.classList.add('is-entering');
    if (first) panel.classList.add('is-first');
  }

  // Mueve el indicador con transform (sin tocar el layout)
  function placeIndicator(i, animate = true) {
    const t = tabs[i];
    indicator.classList.toggle('no-anim', !animate);
    indicator.style.setProperty('--x', t.offsetLeft + 'px');
    indicator.style.setProperty('--s', t.offsetWidth / 100);
    if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => indicator.classList.remove('no-anim')));
  }
  placeIndicator(current, false);
  addEventListener('resize', () => placeIndicator(current, false));
  document.fonts?.ready.then(() => placeIndicator(current, false));

  function applyState(i) {
    tabs.forEach((tab, k) => {
      const on = k === i;
      tab.setAttribute('aria-selected', on);
      tab.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      panel.hidden = !on;
      if (on) enter(panel);
      else panel.classList.remove('is-entering', 'is-first');
    });
    placeIndicator(i);
    current = i;
    list.scrollTo({ left: tabs[i].offsetLeft - list.clientWidth / 2 + tabs[i].offsetWidth / 2 });
  }

  // Sin View Transitions: capturar el panel completo costaba ~45 % de cuadros trabados en celular.
  // El indicador viaja con transform y el contenido entra en cascada con CSS.
  function selectTab(i, { scroll = false } = {}) {
    if (i === current) return;
    applyState(i);
    if (scroll) scrollToPanels();
  }

  // Enlaces directos: menu.html#tortas, menu.html#bebidas…
  const indexFromHash = () => tabs.findIndex(t => location.hash === '#' + slug(t));
  const initial = indexFromHash();
  if (initial >= 0) { applyState(initial); placeIndicator(initial, false); }

  // Descarga y prepara las fotos de las otras categorías en segundo plano,
  // para que no haya pausa la primera vez que se abren
  const warm = () => document.querySelectorAll('.menu-panel[hidden] .menu-photo img').forEach(img => {
    img.loading = 'eager';
    img.decode?.().catch(() => {});
  });
  ('requestIdleCallback' in window) ? requestIdleCallback(warm, { timeout: 3000 }) : setTimeout(warm, 1500);
  // Entrada del primer panel, después de la animación del encabezado
  enter(document.getElementById(tabs[current].getAttribute('aria-controls')), true);
  const fromHash = () => { const i = indexFromHash(); if (i >= 0) selectTab(i); };
  addEventListener('hashchange', fromHash);
  addEventListener('popstate', fromHash);

  // Quita el desvanecido del borde cuando ya no hay más pestañas a la derecha
  const syncEdge = () => list.classList.toggle('at-end', list.scrollLeft + list.clientWidth >= list.scrollWidth - 8);
  list.addEventListener('scroll', syncEdge, { passive: true });
  addEventListener('resize', syncEdge);
  syncEdge();

  const goTo = i => {
    if (i === current) return;
    history.pushState(null, '', '#' + slug(tabs[i]));
    selectTab(i, { scroll: true });
  };

  // Botón "Siguiente categoría" al final de cada panel
  tabs.forEach((tab, i) => {
    const next = (i + 1) % tabs.length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-next';
    btn.innerHTML = `<span><span class="menu-next-label">${next === 0 ? 'Volver al inicio' : 'Siguiente'}</span>`
      + `<span class="menu-next-title">${tabs[next].textContent.trim()}</span></span>`
      + '<svg class="icon" aria-hidden="true"><use href="#i-next"/></svg>';
    btn.addEventListener('click', () => { goTo(next); tabs[next].focus({ preventScroll: true }); });
    document.getElementById(tab.getAttribute('aria-controls')).lastElementChild.append(btn);
  });

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => goTo(i));
    tab.addEventListener('keydown', e => {
      let next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      e.preventDefault();
      tabs[next].focus();
      history.replaceState(null, '', '#' + slug(tabs[next]));
      selectTab(next);
    });
  });
})();

// ── TRANSICIÓN ENTRE PÁGINAS: saliendo de inicio hacia el menú ──
// La foto de la tarjeta "Recomendados" se convierte en la foto del menú (shared element).
// El regreso (pagereveal) está en un script dentro del <head> de index.html.
addEventListener('pageswap', e => {
  const to = e.activation?.entry?.url;
  if (!e.viewTransition || !to || !new URL(to).pathname.endsWith('/menu.html')) return;
  const img = document.querySelector(`.reco-card[href="menu.html${new URL(to).hash}"] img`);
  if (!img) return;
  img.style.viewTransitionName = 'menu-photo';
  e.viewTransition.finished.catch(() => {}).finally(() => { img.style.viewTransitionName = ''; });
});

// ── GALERÍA · CARRUSEL (flechas, puntos, arrastre y avance automático) ──
(function() {
  const track = document.getElementById('galeriaTrack');
  if (!track) return;
  const prev = document.getElementById('galeriaPrev');
  const next = document.getElementById('galeriaNext');
  const dotsBox = document.getElementById('galeriaDots');
  const cards = [...track.querySelectorAll('.galeria-item')];

  // Ancho de una tarjeta + separación
  const cardStep = () => cards[0].offsetWidth + (parseFloat(getComputedStyle(track).columnGap) || 0);
  const maxScroll = () => track.scrollWidth - track.clientWidth;
  // Las flechas avanzan lo que se ve en pantalla (mínimo una tarjeta)
  const pageStep = () => { const w = cardStep(); return Math.max(w, Math.floor(track.clientWidth / w) * w); };
  const goTo = i => track.scrollTo({ left: Math.min(i * cardStep(), maxScroll()) });

  // Un punto por cada posición alcanzable (no por foto: al final varias se ven juntas)
  let dots = [];
  function buildDots() {
    const count = Math.round(maxScroll() / cardStep()) + 1;
    if (count === dots.length) return;
    dotsBox.textContent = '';
    dots = count < 2 ? [] : Array.from({ length: count }, (_, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'galeria-dot';
      b.setAttribute('aria-label', `Ir a la posición ${i + 1} de ${count}`);
      b.addEventListener('click', () => { stopAuto(); goTo(i); });
      dotsBox.append(b);
      return b;
    });
  }

  function update() {
    const max = maxScroll();
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
    const active = track.scrollLeft >= max - 2 ? dots.length - 1 : Math.round(track.scrollLeft / cardStep());
    dots.forEach((d, i) => d.setAttribute('aria-current', i === active ? 'true' : 'false'));
  }

  prev.addEventListener('click', () => { stopAuto(); track.scrollBy({ left: -pageStep() }); });
  next.addEventListener('click', () => { stopAuto(); track.scrollBy({ left: pageStep() }); });
  track.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => { buildDots(); update(); });
  buildDots(); update();

  // Flechas del teclado cuando el carrusel tiene el foco
  track.addEventListener('keydown', e => {
    if (e.target !== track) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev.click(); }
  });

  // Arrastrar con el mouse (en pantallas táctiles el navegador ya lo hace solo)
  let drag = null, justDragged = false;
  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: track.scrollLeft, moved: false };
  });
  track.addEventListener('dragstart', e => e.preventDefault()); // evita arrastrar la imagen como archivo
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) { drag.moved = true; stopAuto(); track.classList.add('is-dragging'); }
    track.scrollLeft = drag.left - dx;
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) {
      justDragged = true;
      setTimeout(() => { justDragged = false; }, 0);
      const i = Math.round(track.scrollLeft / cardStep());
      track.classList.remove('is-dragging');
      goTo(i); // se acomoda en la tarjeta más cercana
    }
    drag = null;
  });
  // Si fue arrastre, al soltar no se abre el visor
  track.addEventListener('click', e => { if (justDragged) { e.preventDefault(); e.stopPropagation(); } }, true);

  // Avance automático: solo si está en pantalla, sin mouse encima ni visor abierto,
  // y hasta que la persona lo use por su cuenta. Se omite con "reducir movimiento".
  let timer = null, visible = false, hovering = false, stopped = reduceMotion.matches;
  const lightbox = document.getElementById('lightbox');
  function tick() {
    if (stopped || !visible || hovering || document.hidden || lightbox?.open || track.contains(document.activeElement)) return;
    if (track.scrollLeft >= maxScroll() - 2) track.scrollTo({ left: 0 });
    else track.scrollBy({ left: cardStep() });
  }
  function stopAuto() { stopped = true; clearInterval(timer); }
  if (!stopped) {
    timer = setInterval(tick, 4500);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.6 }).observe(track);
    track.addEventListener('mouseenter', () => { hovering = true; });
    track.addEventListener('mouseleave', () => { hovering = false; });
    ['touchstart', 'wheel'].forEach(t => track.addEventListener(t, stopAuto, { passive: true }));
  }
})();

// ── VISOR DE FOTOS (shared element: miniatura ↔ pantalla completa) ──
(function() {
  const dialog = document.getElementById('lightbox');
  if (!dialog) return;
  const big = document.getElementById('lightboxImg');
  const bigVideo = document.getElementById('lightboxVideo');
  const caption = document.getElementById('lightboxCaption');
  const count = document.getElementById('lightboxCount');
  const items = [...document.querySelectorAll('.galeria-item')].map(fig => ({
    fig,
    img: fig.querySelector('img, video'), // miniatura (foto o video)
    label: fig.querySelector('.galeria-label')?.textContent || '',
    title: fig.querySelector('.galeria-caption')?.textContent || ''
  }));
  let index = -1;
  // Para precargar: la foto grande, o el póster si es video
  const srcOf = el => el.tagName === 'VIDEO' ? el.poster : el.src;

  function fill(i) {
    const it = items[i];
    const isVideo = it.img.tagName === 'VIDEO';
    big.hidden = isVideo; bigVideo.hidden = !isVideo;
    if (isVideo) {
      bigVideo.poster = it.img.poster;
      if (bigVideo.getAttribute('src') !== it.img.getAttribute('src')) bigVideo.src = it.img.getAttribute('src');
      bigVideo.width = +it.img.getAttribute('width'); bigVideo.height = +it.img.getAttribute('height');
      bigVideo.muted = true; // autoplay en móvil requiere silencio; los controles permiten activar el audio
      bigVideo.play().catch(() => {});
    } else {
      bigVideo.pause();
      big.src = it.img.src; // siempre la versión grande
      big.alt = it.img.alt;
      big.width = +it.img.getAttribute('width'); big.height = +it.img.getAttribute('height');
    }
    caption.innerHTML = `<small>${it.label}</small>${it.title}`;
    count.textContent = `${i + 1} / ${items.length}`;
    index = i;
  }

  // Precarga la foto grande para que la transición no espere a la red
  const ready = src => new Promise(res => { const im = new Image(); im.onload = im.onerror = res; im.src = src; if (im.complete) res(); });

  async function open(i) {
    const thumb = items[i].img;
    await ready(srcOf(thumb));
    if (!canTransition()) {
      fill(i); dialog.showModal();
      dialog.classList.remove('is-opening'); void dialog.offsetWidth; dialog.classList.add('is-opening');
      return;
    }
    thumb.style.viewTransitionName = 'lightbox-img';
    const vt = transition(() => {
      thumb.style.viewTransitionName = '';
      fill(i);
      dialog.showModal();
    });
    vt.finished.finally(() => { thumb.style.viewTransitionName = ''; });
  }

  function close() {
    if (!dialog.open) return;
    bigVideo.pause();
    const thumb = items[index].img;
    const done = () => items[index].fig.querySelector('.galeria-open').focus({ preventScroll: true });
    if (!canTransition()) { dialog.close(); done(); return; }
    const vt = transition(() => {
      dialog.close();
      thumb.style.viewTransitionName = 'lightbox-img';
    });
    vt.finished.finally(() => { thumb.style.viewTransitionName = ''; done(); });
  }

  async function go(step) {
    const i = (index + step + items.length) % items.length;
    await ready(srcOf(items[i].img));
    if (!canTransition()) { fill(i); return; }
    transition(() => fill(i));
  }

  items.forEach((it, i) => it.fig.querySelector('.galeria-open').addEventListener('click', () => open(i)));
  document.getElementById('lightboxClose').addEventListener('click', close);
  document.getElementById('lightboxPrev').addEventListener('click', () => go(-1));
  document.getElementById('lightboxNext').addEventListener('click', () => go(1));

  // Esc: animar en lugar de cerrar de golpe
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  // Clic fuera de la foto cierra
  dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  });

  // Si el diálogo se cierra por otra vía, detener el video
  dialog.addEventListener('close', () => bigVideo.pause());

  // Videos de la galería: se reproducen solos (sin sonido) solo mientras están en pantalla.
  // Con movimiento reducido o ahorro de datos se queda la imagen fija (póster).
  const saveData = navigator.connection?.saveData;
  const thumbs = items.map(it => it.img).filter(el => el.tagName === 'VIDEO');
  if (thumbs.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting && !reduceMotion.matches && !saveData) target.play().catch(() => {});
      else target.pause();
    }), { threshold: 0.5 });
    thumbs.forEach(v => io.observe(v));
  }

  // Swipe en móvil
  let startX = 0;
  dialog.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  dialog.addEventListener('touchend', e => {
    const diff = startX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) go(diff > 0 ? 1 : -1);
  });
})();

// ── MENÚ HAMBURGUESA ──
(function() {
  const menu = document.getElementById('mobileMenu');
  const btn = document.getElementById('hamburger');
  const setOpen = open => {
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
  };
  btn.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
  menu.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { setOpen(false); btn.focus(); }
  });
})();

// ── NAV: SECCIÓN ACTIVA (solo enlaces dentro de la misma página) ──
(function() {
  const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
  if (!links.length) return;
  const byId = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      links.forEach(a => a.removeAttribute('aria-current'));
      byId.get(entry.target.id)?.setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  byId.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
})();

// ── APARICIÓN AL HACER SCROLL ──
(function() {
  const items = document.querySelectorAll('.reveal');
  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    items.forEach(el => el.classList.add('is-visible'));
    return;
  }
  // Escalonado: cada .reveal hermano de otro entra un poco después (máx. 6 pasos)
  items.forEach(el => {
    let i = 0, prev = el.previousElementSibling;
    while (prev) { if (prev.classList.contains('reveal')) i++; prev = prev.previousElementSibling; }
    if (i) el.style.setProperty('--i', Math.min(i, 6));
  });
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      el.classList.add('is-visible');
      io.unobserve(el);
      // Quita el retraso al terminar, para que el hover responda al instante
      if (el.style.getPropertyValue('--i')) setTimeout(() => el.style.removeProperty('--i'), 1400);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach(el => io.observe(el));
})();

// ── CONTADORES (4.7 sube desde 0 al aparecer) ──
(function() {
  const els = document.querySelectorAll('[data-count]');
  if (reduceMotion.matches || !('IntersectionObserver' in window)) return;
  const run = el => {
    const target = parseFloat(el.dataset.count);
    const decimals = (el.dataset.count.split('.')[1] || '').length;
    const dur = 1400, start = performance.now();
    const tick = now => {
      const t = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = (target * eased).toFixed(decimals);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    io.unobserve(target);
    run(target);
  }), { threshold: 0.6 });
  els.forEach(el => io.observe(el));
})();

// ── MENÚ SUPERIOR: sombra al hacer scroll ──
(function() {
  const nav = document.querySelector('nav');
  if (!nav) return;
  const update = () => nav.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', update, { passive: true });
  update();
})();

document.getElementById('year').textContent = new Date().getFullYear();
