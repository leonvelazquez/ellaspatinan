/* =========================================================
   Las niñas también patinan: sitio + Taller 2D + lanzador del juego
   Sin librerías, sin cookies, sin peticiones externas.
   ========================================================= */

// Configuración editable (usuarios de Instagram)
const SITE_CONFIG = {
  instagramLittleMiss: 'littlemiss.tictac', // tomado del sticker impreso; confirmar que es el usuario real
  instagramClub: ''                          // PENDIENTE: usuario de Instagram del Club Deportivo Nuevo León
};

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
  navToggle.addEventListener('click', () => {
    const open = siteNav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  siteNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      siteNav.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    });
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

document.querySelectorAll('[data-dots]').forEach((section) => {
  const [seed, count, flowers] = section.dataset.dots.split(',').map(Number);
  const rnd = seeded(seed);
  const layer = document.createElement('div');
  layer.className = 'dots';
  layer.setAttribute('aria-hidden', 'true');
  const sizes = [14, 20, 30, 44];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    const isFlower = i < flowers;
    const isBoard = !isFlower && i < flowers + 3;
    el.className = 'dot' + (isFlower ? ' is-flower' : isBoard ? ' is-board' : '');
    const size = isFlower ? 34 + Math.round(rnd() * 20) : isBoard ? 54 + Math.round(rnd() * 18) : sizes[Math.floor(rnd() * sizes.length)];
    const left = rnd() < 0.5 ? -1.5 + rnd() * 3.5 : 96.5 + rnd() * 3.5;
    el.style.width = `${size}px`;
    el.style.height = isBoard ? `${Math.round(size * 0.56)}px` : `${size}px`;
    el.style.left = `${left}%`;
    el.style.top = `${3 + rnd() * 92}%`;
    el.style.animationDelay = `${(rnd() * 6).toFixed(2)}s`;
    layer.appendChild(el);
  }
  section.prepend(layer);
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

// 5. Filtro de colección
const filterTabs = document.querySelectorAll('.filter-tab');
const pieces = document.querySelectorAll('.piece-item');
filterTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const filter = btn.dataset.filter;
    filterTabs.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    pieces.forEach((piece) => {
      const cats = (piece.dataset.categories || '').split(' ');
      piece.classList.toggle('is-hidden', !(filter === 'todos' || cats.includes(filter)));
    });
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
      c.shadowBlur = 20;
      c.shadowOffsetY = 12;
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
      c.shadowColor = 'rgba(28,28,28,0.22)';
      c.shadowBlur = 10;
      c.shadowOffsetY = 4;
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
  }

  function render(showSelection = true) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#F6F5F1';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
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
    else if (n === 1) labStatus.textContent = '1 sticker en la tabla. Arrástralo o ajústalo con los botones.';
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
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    let found = -1;
    for (let i = placed.length - 1; i >= 0; i--) {
      const s = placed[i];
      if (Math.abs(p.x - s.x) <= s.w / 2 + 8 && Math.abs(p.y - s.y) <= s.h / 2 + 8) { found = i; break; }
    }
    if (found !== -1) {
      const [pick] = placed.splice(found, 1);
      placed.push(pick);
      selected = placed.length - 1;
      dragging = selected;
      dragDX = p.x - pick.x;
      dragDY = p.y - pick.y;
      canvas.setPointerCapture(e.pointerId);
    } else {
      selected = -1;
    }
    render();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragging === -1) return;
    const p = pos(e);
    placed[dragging].x = p.x - dragDX;
    placed[dragging].y = p.y - dragDY;
    render();
  });

  const stopDrag = () => { dragging = -1; };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);

  // Escala uniforme: nunca se deforma; si crece de más, la tabla la recorta
  function rescale(factor) {
    if (selected < 0) return;
    const s = placed[selected];
    s.scale = Math.min(3.4, Math.max(0.3, s.scale * factor));
    s.w = s.bw * s.scale;
    s.h = s.bh * s.scale;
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
    link.download = 'mi-tabla-las-ninas-patinan.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    render(true);
  });

  render();

  // 8. Lanzador del juego (carga game.js solo al pulsar Siguiente)
  const overlay = document.getElementById('gameOverlay');
  const nextBtn = document.getElementById('labNext');
  let gameScriptPromise = null;

  function loadGameScript() {
    if (window.SBNLGame) return Promise.resolve();
    if (!gameScriptPromise) {
      gameScriptPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'game.js';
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
      document.documentElement.classList.add('game-open');
      window.SBNLGame.open({
        onClose: () => {
          overlay.hidden = true;
          document.documentElement.classList.remove('game-open');
          nextBtn.focus();
        }
      });
    } catch (err) {
      if (labStatus) labStatus.textContent = 'No se pudo cargar el juego. Intenta de nuevo.';
    } finally {
      nextBtn.disabled = false;
    }
  });
}
