/* =========================================================
   Las niñas también patinan: sitio + Taller 2D + lanzador del juego
   Sin librerías, sin cookies, sin peticiones externas.
   ========================================================= */

// iPad y iPhone con iOS 15 o anterior no tienen roundRect: sin esto el Taller no abre
if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 1. Header + menú móvil
const header = document.getElementById('siteHeader');
const navToggle = document.getElementById('navToggle');
const siteNav = document.getElementById('siteNav');

function updateHeaderState() {
  if (!header) return;
  if (document.querySelector('.familias-main')) {
    header.classList.add('is-scrolled');
    return;
  }
  header.classList.toggle('is-scrolled', window.scrollY > 24);
}
window.addEventListener('scroll', updateHeaderState, { passive: true });
updateHeaderState();

if (navToggle && siteNav) {
  const setNav = (open) => {
    siteNav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
  };
  navToggle.addEventListener('click', () => setNav(!siteNav.classList.contains('is-open')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && siteNav.classList.contains('is-open')) { setNav(false); navToggle.focus(); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (siteNav.classList.contains('is-open') && !header.contains(e.target)) setNav(false);
  });
  siteNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setNav(false));
  });
}

// 2. Puntos y flores distintos por sección (sobre el mismo fondo)
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Decoración: cada punto/flor se coloca COMPLETO dentro de la sección y solo en
// zonas libres (sin tocar textos, botones, imágenes ni lienzos). Si no hay hueco, no se dibuja.
const BLOCKERS = 'h1,h2,h3,h4,p,a,button,img,canvas,figure,li,dl,details,summary,label,svg,.swipe-track,.expo-panel,.dona-spotlight,.arco-panel,.lab-grid,.timeline,.video-feature,.filter-bar,.hero-stage,.editorial-compare,.product-showcase,.collection-group';

function buildDots(section) {
  const [seed, count, flowers] = section.dataset.dots.split(',').map(Number);
  const rnd = seeded(seed);
  section.querySelectorAll(':scope > .dots').forEach((old) => old.remove());

  const sr = section.getBoundingClientRect();
  const W = sr.width;
  const H = sr.height;
  const GAP = 14;
  const blocked = [];
  section.querySelectorAll(BLOCKERS).forEach((el) => {
    if (el.closest('.dots') || el.closest('.site-header')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    blocked.push({ l: r.left - sr.left - GAP, t: r.top - sr.top - GAP, r: r.right - sr.left + GAP, b: r.bottom - sr.top + GAP });
  });
  // El header fijo tapa los primeros ~84 px de la primera sección
  if (sr.top > -84 && sr.top < 84) blocked.push({ l: -1, t: -1, r: W + 1, b: 84 - sr.top + GAP });
  const placed = [];
  const hits = (x, y, w, h, list) => list.some((q) => x < q.r && x + w > q.l && y < q.b && y + h > q.t);

  const layer = document.createElement('div');
  layer.className = 'dots';
  layer.setAttribute('aria-hidden', 'true');
  const sizes = [14, 20, 30, 44];

  for (let i = 0; i < count; i++) {
    const isFlower = i < flowers;
    const isBoard = !isFlower && i < flowers + 3;
    const size = isFlower ? 34 + Math.round(rnd() * 20) : isBoard ? 54 + Math.round(rnd() * 18) : sizes[Math.floor(rnd() * sizes.length)];
    const w = size;
    const h = isBoard ? Math.round(size * 0.56) : size;
    let spot = null;
    for (let tries = 0; tries < 60 && !spot; tries++) {
      const x = 6 + rnd() * Math.max(0, W - w - 12);
      const y = 6 + rnd() * Math.max(0, H - h - 12);
      if (x + w > W - 4 || y + h > H - 4) continue;
      if (hits(x, y, w, h, blocked)) continue;
      if (hits(x - 8, y - 8, w + 16, h + 16, placed)) continue;
      spot = { x, y };
    }
    if (!spot) continue;
    placed.push({ l: spot.x, t: spot.y, r: spot.x + w, b: spot.y + h });
    const el = document.createElement('span');
    el.className = 'dot' + (isFlower ? ' is-flower' : isBoard ? ' is-board' : '');
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.left = `${spot.x}px`;
    el.style.top = `${spot.y}px`;
    el.style.animationDelay = `${(rnd() * 6).toFixed(2)}s`;
    layer.appendChild(el);
  }
  section.prepend(layer);
}

function buildAllDots() {
  document.querySelectorAll('[data-dots]').forEach(buildDots);
}
buildAllDots();
window.addEventListener('load', buildAllDots);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildAllDots);
let dotsResizeTimer = 0;
let dotsLastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === dotsLastWidth) return; // evita rehacer al ocultar la barra del navegador móvil
  dotsLastWidth = window.innerWidth;
  clearTimeout(dotsResizeTimer);
  dotsResizeTimer = setTimeout(buildAllDots, 200);
});

// 3. Aparición suave al desplazarse (CSS nativo + IntersectionObserver)
if (!reduceMotion && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.remove('is-waiting');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.06 });

  document.querySelectorAll('.reveal').forEach((el) => {
    if (el.getBoundingClientRect().top > window.innerHeight * 0.95) {
      el.classList.add('is-waiting');
      io.observe(el);
    }
  });
}

// 4. Flechas de carrusel Tu primer día (escritorio)
const swipeTrack = document.getElementById('swipeTrack');
const swipePrev = document.getElementById('swipePrev');
const swipeNext = document.getElementById('swipeNext');
if (swipeTrack && swipePrev && swipeNext) {
  const stepPx = 324;
  swipePrev.addEventListener('click', () => swipeTrack.scrollBy({ left: -stepPx, behavior: reduceMotion ? 'auto' : 'smooth' }));
  swipeNext.addEventListener('click', () => swipeTrack.scrollBy({ left: stepPx, behavior: reduceMotion ? 'auto' : 'smooth' }));
}

// 5. Filtro de colección (stickers disponibles vs. tablas y lijas en preventa)
const filterTabs = document.querySelectorAll('.filter-tab');
const pieces = document.querySelectorAll('.piece-item');
const groups = document.querySelectorAll('.collection-group');
const filterEmpty = document.getElementById('filterEmpty');
filterTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const filter = btn.dataset.filter;
    filterTabs.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    pieces.forEach((piece) => {
      const cats = (piece.dataset.categories || '').split(' ');
      piece.classList.toggle('is-hidden', !(filter === 'todos' || cats.includes(filter)));
    });
    let visible = 0;
    groups.forEach((g) => {
      const any = g.querySelector('.piece-item:not(.is-hidden)');
      g.hidden = !any;
      if (any) visible += 1;
    });
    if (filterEmpty) filterEmpty.hidden = visible > 0;
  });
});

// 6. YouTube facade (youtube-nocookie solo tras clic)
const ytFacade = document.getElementById('ytFacade');
const ytPlayBtn = document.getElementById('ytPlayBtn');
const ytNote = document.getElementById('ytNote');
if (ytFacade && ytPlayBtn) {
  ytPlayBtn.addEventListener('click', () => {
    const videoId = (ytFacade.dataset.youtubeId || '').trim();
    if (videoId) {
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
      iframe.title = 'La historia en video';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      ytFacade.innerHTML = '';
      ytFacade.appendChild(iframe);
      if (ytNote) ytNote.textContent = 'Reproduciendo desde youtube-nocookie.com.';
    } else {
      ytFacade.innerHTML = '<div class="yt-placeholder-msg"><strong>Video pendiente</strong><span>Cuando se publique, basta escribir el ID en <code>data-youtube-id</code>.</span></div>';
    }
  });
}

// 7. Taller 2D
const canvas = document.getElementById('deckCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

if (canvas && ctx) {
  // Medidas lógicas del lienzo; la resolución real se duplica para que se vea nítido
  const CW = 760, CH = 440, RES = 2;
  canvas.width = CW * RES;
  canvas.height = CH * RES;
  const labStatus = document.getElementById('labStatus');
  const stickerSources = {
    ltt: 'assets/ltt-sticker.webp',
    sello: 'assets/sticker-sello.png',
    dona: 'assets/sticker-dona.png',
    piramide: 'assets/sticker-piramide.png',
    flexible: 'assets/sticker-flexible.png'
  };

  const BOARD_COLORS = [
    ['Tenis', '#7CCECE'], ['Casco', '#F7CB0D'], ['Tabla rojo', '#E1503D'], ['Coral', '#F6947A'],
    ['Fucsia', '#E40068'], ['Lavanda', '#DE8FE6'], ['Menta', '#7ED0A0'], ['Alberca', '#0898F0'],
    ['Chicle', '#F581AC'], ['Uva', '#AE0087'], ['Pasto', '#57B734'], ['Tinta', '#1C1C1C']
  ];

  const spawnSlots = [
    { x: 380, y: 215 }, { x: 195, y: 220 }, { x: 565, y: 220 }, { x: 288, y: 245 },
    { x: 472, y: 195 }, { x: 145, y: 220 }, { x: 615, y: 220 }
  ];

  const loadedImages = {};
  let deckColor = BOARD_COLORS[0][1];
  const placed = [];
  let selected = -1;
  let dragging = -1;
  let dragDX = 0;
  let dragDY = 0;
  let spawnCounter = 0;

  // Geometría de la tabla (coordenadas del lienzo)
  const DX = 56, DY = 105, DW = 648, DH = 230, DR = 115;

  function traceDeck(c) {
    c.beginPath();
    c.moveTo(DX + DR, DY);
    c.lineTo(DX + DW - DR, DY);
    c.arcTo(DX + DW, DY, DX + DW, DY + DR, DR);
    c.arcTo(DX + DW, DY + DH, DX + DW - DR, DY + DH, DR);
    c.lineTo(DX + DR, DY + DH);
    c.arcTo(DX, DY + DH, DX, DY + DR, DR);
    c.arcTo(DX, DY, DX + DR, DY, DR);
    c.closePath();
  }

  function paintWheels(c) {
    [212, 548].forEach((bx) => {
      [DY - 4, DY + DH + 4].forEach((wy) => {
        c.save();
        c.beginPath();
        c.roundRect(bx - 30, wy - 11, 60, 22, 10);
        c.fillStyle = '#A29EB4';
        c.fill();
        c.lineWidth = 4;
        c.strokeStyle = '#1C1C1C';
        c.stroke();
        c.restore();
      });
    });
  }

  function paintDeck(c, color, opts) {
    const o = Object.assign({ selection: true, wheels: true, shadow: true }, opts || {});
    if (o.wheels) paintWheels(c);

    c.save();
    if (o.shadow) {
      c.shadowColor = 'rgba(28, 28, 28, 0.16)';
      c.shadowBlur = 20 * RES;
      c.shadowOffsetY = 12 * RES;
    }
    traceDeck(c);
    c.fillStyle = color;
    c.fill();
    c.restore();

    c.save();
    traceDeck(c);
    c.lineWidth = 6;
    c.strokeStyle = '#1C1C1C';
    c.stroke();

    c.fillStyle = color === '#1C1C1C' ? 'rgba(255,255,255,0.45)' : 'rgba(28,28,28,0.5)';
    [212, 548].forEach((bx) => {
      [[bx - 14, 204], [bx + 14, 204], [bx - 14, 236], [bx + 14, 236]].forEach(([px, py]) => {
        c.beginPath();
        c.arc(px, py, 3.8, 0, Math.PI * 2);
        c.fill();
      });
    });

    traceDeck(c);
    c.clip();
    placed.forEach((st, idx) => {
      const img = loadedImages[st.key];
      if (!img) return;
      c.save();
      c.translate(st.x, st.y);
      c.rotate(st.rot);
      if (o.shadow) {
        c.shadowColor = 'rgba(28,28,28,0.22)';
        c.shadowBlur = 10 * RES;
        c.shadowOffsetY = 4 * RES;
      }
      c.drawImage(img, -st.w / 2, -st.h / 2, st.w, st.h);
      if (o.selection && idx === selected) {
        c.shadowColor = 'transparent';
        c.strokeStyle = '#E1503D';
        c.lineWidth = 3;
        c.setLineDash([7, 4]);
        c.strokeRect(-st.w / 2 - 4, -st.h / 2 - 4, st.w + 8, st.h + 8);
      }
      c.restore();
    });
    c.restore();

    // Tirador de tamaño (fuera del recorte para que nunca quede cortado)
    if (o.selection && selected >= 0 && placed[selected]) {
      const h = handleGeom(placed[selected]);
      c.save();
      c.beginPath();
      c.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      c.fillStyle = '#E1503D';
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = '#fff';
      c.stroke();
      c.strokeStyle = '#fff';
      c.lineWidth = 2.5;
      c.lineCap = 'round';
      const a = h.r * 0.42;
      c.beginPath();
      c.moveTo(h.x - a, h.y + a); c.lineTo(h.x + a, h.y - a);
      c.moveTo(h.x + a, h.y - a); c.lineTo(h.x + a * 0.2, h.y - a);
      c.moveTo(h.x + a, h.y - a); c.lineTo(h.x + a, h.y - a * 0.2);
      c.stroke();
      c.restore();
    }
  }

  // Posición del tirador: esquina inferior derecha del sticker (con su giro)
  function handleGeom(st) {
    const css = canvas.getBoundingClientRect().width / CW || 1;
    const cos = Math.cos(st.rot), sin = Math.sin(st.rot);
    const ox = st.w / 2 + 4, oy = st.h / 2 + 4;
    return {
      x: st.x + ox * cos - oy * sin,
      y: st.y + ox * sin + oy * cos,
      r: Math.max(13, 13 / css),
      hit: Math.max(26, 24 / css)
    };
  }

  function render(showSelection = true) {
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    ctx.fillStyle = '#F6F5F1';
    ctx.fillRect(0, 0, CW, CH);
    paintDeck(ctx, deckColor, { selection: showSelection });
  }

  // Exportado para el juego: la misma tabla, recortada y en el tamaño pedido
  window.SBNLDeck = {
    color: () => deckColor,
    snapshot(width, colorOverride) {
      const pad = 6;
      const k = width / (DW + pad * 2);
      const out = document.createElement('canvas');
      out.width = Math.round(width);
      out.height = Math.round((DH + pad * 2) * k);
      const c = out.getContext('2d');
      c.scale(k, k);
      c.translate(-(DX - pad), -(DY - pad));
      paintDeck(c, colorOverride || deckColor, { selection: false, wheels: false, shadow: false });
      return out;
    },
    stickers: () => placed.map((s) => s.key)
  };

  function updateStatus() {
    if (!labStatus) return;
    const n = placed.length;
    if (n === 0) labStatus.textContent = 'Tabla limpia. Toca un sticker para pegarlo.';
    else if (n === 1) labStatus.textContent = '1 sticker en la tabla. Arrástralo, pellizca o usa el tirador rojo para cambiar su tamaño.';
    else labStatus.textContent = `${n} stickers en la tabla. Toca cualquiera para moverlo o quitarlo.`;
  }

  function addSticker(key) {
    const img = loadedImages[key];
    if (!img) return;
    const maxDim = key === 'sello' ? 165 : key === 'ltt' ? 130 : 115;
    const ratio = img.naturalWidth / img.naturalHeight;
    const bw = ratio >= 1 ? maxDim : maxDim * ratio;
    const bh = ratio >= 1 ? maxDim / ratio : maxDim;
    const slot = spawnSlots[spawnCounter % spawnSlots.length];
    spawnCounter += 1;
    placed.push({ key, x: slot.x, y: slot.y, bw, bh, scale: 1, w: bw, h: bh, rot: 0 });
    selected = placed.length - 1;
    render();
    updateStatus();
  }

  Object.entries(stickerSources).forEach(([key, src]) => {
    const img = new Image();
    img.src = src;
    img.onload = () => {
      loadedImages[key] = img;
      if (key === 'sello' && placed.length === 0) addSticker('sello');
    };
  });

  // Colores
  const swatchRow = document.getElementById('swatchRow');
  BOARD_COLORS.forEach(([name, hex], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (i === 0 ? ' is-active' : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(i === 0));
    b.setAttribute('aria-label', name);
    b.style.setProperty('--swatch', hex);
    b.dataset.color = hex;
    b.addEventListener('click', () => {
      swatchRow.querySelectorAll('.swatch').forEach((s) => {
        s.classList.remove('is-active');
        s.setAttribute('aria-checked', 'false');
      });
      b.classList.add('is-active');
      b.setAttribute('aria-checked', 'true');
      deckColor = hex;
      render();
    });
    swatchRow.appendChild(b);
  });

  document.querySelectorAll('.sticker-pick').forEach((btn) => {
    btn.addEventListener('click', () => addSticker(btn.dataset.sticker));
  });

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * CW, y: ((e.clientY - r.top) / r.height) * CH };
  }

  // Punteros activos (pellizco con dos dedos) y tirador de esquina
  const pointers = new Map();
  let pinch = null;
  let resizing = null;

  function applyScale(st, value) {
    st.scale = Math.min(3.4, Math.max(0.3, value));
    st.w = st.bw * st.scale;
    st.h = st.bh * st.scale;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    pointers.set(e.pointerId, p);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }

    // Segundo dedo: pellizco sobre el sticker seleccionado
    if (pointers.size === 2 && selected >= 0) {
      const [a, b] = [...pointers.values()];
      pinch = { start: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: placed[selected].scale };
      dragging = -1;
      resizing = null;
      return;
    }

    // Tirador de tamaño
    if (selected >= 0) {
      const st = placed[selected];
      const h = handleGeom(st);
      if (Math.hypot(p.x - h.x, p.y - h.y) <= h.hit) {
        resizing = { id: e.pointerId, start: Math.hypot(p.x - st.x, p.y - st.y) || 1, scale: st.scale };
        dragging = -1;
        e.preventDefault();
        return;
      }
    }

    let found = -1;
    for (let i = placed.length - 1; i >= 0; i--) {
      const s = placed[i];
      // Se compara en los ejes del sticker para que también acierte cuando está girado
      const ddx = p.x - s.x, ddy = p.y - s.y;
      const lx = ddx * Math.cos(s.rot) + ddy * Math.sin(s.rot);
      const ly = ddy * Math.cos(s.rot) - ddx * Math.sin(s.rot);
      if (Math.abs(lx) <= s.w / 2 + 8 && Math.abs(ly) <= s.h / 2 + 8) { found = i; break; }
    }
    if (found !== -1) {
      const [pick] = placed.splice(found, 1);
      placed.push(pick);
      selected = placed.length - 1;
      dragging = selected;
      dragDX = p.x - pick.x;
      dragDY = p.y - pick.y;
    } else {
      selected = -1;
    }
    render();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = pos(e);
    pointers.set(e.pointerId, p);

    if (pinch && pointers.size >= 2 && selected >= 0) {
      const [a, b] = [...pointers.values()];
      applyScale(placed[selected], pinch.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.start));
      render();
      return;
    }
    if (resizing && resizing.id === e.pointerId && selected >= 0) {
      const st = placed[selected];
      applyScale(st, resizing.scale * (Math.hypot(p.x - st.x, p.y - st.y) / resizing.start));
      render();
      return;
    }
    if (dragging === -1) return;
    moveTo(placed[dragging], p.x - dragDX, p.y - dragDY);
    render();
  });

  // El centro del sticker nunca sale de la tabla: así no se pierde de vista
  function moveTo(s, x, y) {
    const left = DX + DR, right = DX + DW - DR, mid = DY + DR, max = DR - 14;
    const cx = Math.min(right, Math.max(left, x));
    const d = Math.hypot(x - cx, y - mid);
    const k = d > max ? max / d : 1;
    s.x = cx + (x - cx) * k;
    s.y = mid + (y - mid) * k;
  }

  // Con teclado: flechas mueven el sticker elegido; Suprimir lo quita
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (selected < 0) return;
    if (step) {
      e.preventDefault();
      moveTo(placed[selected], placed[selected].x + step[0], placed[selected].y + step[1]);
      render();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      document.getElementById('labDelete').click();
    }
  });

  const stopDrag = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (resizing && resizing.id === e.pointerId) resizing = null;
    if (pointers.size === 0) dragging = -1;
  };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);

  // Escala uniforme: nunca se deforma; si crece de más, la tabla la recorta
  function rescale(factor) {
    if (selected < 0) return;
    applyScale(placed[selected], placed[selected].scale * factor);
    render();
  }

  document.getElementById('labScaleUp').addEventListener('click', () => rescale(1.15));
  document.getElementById('labScaleDown').addEventListener('click', () => rescale(0.87));
  document.getElementById('labRotate').addEventListener('click', () => {
    if (selected < 0) return;
    placed[selected].rot += Math.PI / 12;
    render();
  });
  document.getElementById('labDelete').addEventListener('click', () => {
    if (selected < 0) return;
    placed.splice(selected, 1);
    selected = placed.length - 1;
    render();
    updateStatus();
  });
  document.getElementById('labClear').addEventListener('click', () => {
    placed.length = 0;
    selected = -1;
    spawnCounter = 0;
    render();
    updateStatus();
  });
  document.getElementById('labDownload').addEventListener('click', () => {
    render(false);
    const link = document.createElement('a');
    link.download = 'mi-tabla-ellas-patinan.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    render(true);
  });

  render();

  // 8. Lanzador del juego (carga game.js solo al pulsar Siguiente)
  const overlay = document.getElementById('gameOverlay');
  const nextBtn = document.getElementById('labNext');
  const background = [...document.body.children].filter((el) => el !== overlay && el.tagName !== 'SCRIPT');
  let gameScriptPromise = null;

  function loadGameScript() {
    if (window.SBNLGame) return Promise.resolve();
    if (!gameScriptPromise) {
      gameScriptPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'game.js?v=6.2';
        s.onload = resolve;
        s.onerror = () => { gameScriptPromise = null; reject(new Error('No se pudo cargar el juego')); };
        document.head.appendChild(s);
      });
    }
    return gameScriptPromise;
  }

  nextBtn.addEventListener('click', async () => {
    nextBtn.disabled = true;
    try {
      await loadGameScript();
      overlay.hidden = false;
      background.forEach((el) => { el.inert = true; });
      document.documentElement.classList.add('game-open');
      window.SBNLGame.open({
        onClose: () => {
          overlay.hidden = true;
          background.forEach((el) => { el.inert = false; });
          document.documentElement.classList.remove('game-open');
          nextBtn.focus({ preventScroll: true });
        }
      });
    } catch (err) {
      if (labStatus) labStatus.textContent = 'No se pudo cargar el juego. Intenta de nuevo.';
    } finally {
      nextBtn.disabled = false;
    }
  });
}
