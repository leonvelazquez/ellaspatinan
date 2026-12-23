/* =========================================================
   Juego: tu tabla en la pista (v0)
   Canvas 2D, JavaScript puro. Sin librerías, sin cookies, sin red.
   Teclado (computadora) + botones táctiles (iPad y teléfono).
   Siempre se avanza hacia la derecha.
   ========================================================= */
(function () {
  'use strict';

  let W = 960;             // ancho visible del mundo (se ajusta a la pantalla)
  let H = 540;             // borde inferior visible del mundo
  let TOP = 0;             // borde superior visible del mundo (negativo = más cielo)
  const G = 440;           // altura del piso base
  const MIN_X = 70;           // límite izquierdo en reversa
  const HW = 44;           // mitad de la distancia entre ruedas
  const BLOCK = 28;        // un escalón más alto que esto exige saltar
  const GRAV = 1800;
  const JUMP = 720;
  const STEP = 1 / 60;
  const FLIP_D = 0.5;
  const SPIN_D = 0.6;
  const DECK_W = 150;      // ancho de la tabla en la pista
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const COLORS = {
    mango: '#FFC847', dot: '#CA0069', tinta: '#1C1C1C', blanco: '#FFFFFF',
    rueda: '#A29EB4', tenis: '#7CCECE', coral: '#F6947A', casco: '#F7CB0D', tabla: '#E1503D'
  };

  // ---------- Pista ----------
  function buildLevel() {
    const pts = [[-600, G], [0, G]];
    let cx = 0;
    let cy = G;
    const marks = {};
    const flat = (l) => { cx += l; pts.push([cx, cy]); };
    const wall = (dy) => { cy += dy; pts.push([cx, cy]); };
    const slope = (l, dy) => { cx += l; cy += dy; pts.push([cx, cy]); };

    flat(1100);
    marks.reto = cx;
    for (let i = 0; i < 3; i++) { wall(-30); flat(90); }
    flat(220);
    for (let i = 0; i < 3; i++) { wall(30); flat(90); }
    flat(480);
    slope(230, -100); wall(100);
    flat(700);
    marks.panico = cx;
    slope(210, -100); flat(320); slope(210, 100);
    flat(560);
    slope(270, -130); wall(130);
    flat(900);
    const end = cx - 480;
    flat(900); // piso de sobra detrás de la meta para pantallas anchas
    return { pts, end, marks };
  }

  const level = buildLevel();

  function groundAt(x) {
    const pts = level.pts;
    const n = pts.length;
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let best = Infinity;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (b[0] === a[0]) continue;
      if (x >= a[0] && x <= b[0]) {
        const y = a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0]));
        if (y < best) best = y;
      }
    }
    return best === Infinity ? G : best;
  }

  // ---------- Estado ----------
  let els = null;
  let ctx = null;
  let scale = 1;
  let images = {};
  let deckArt = null;
  let underArt = null;
  let onCloseCb = null;
  let running = false;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let paused = false;
  let frames = 0;
  let msgTimer = 0;
  let hintTimer = 0;

  const input = { left: false, right: false, jump: false, trick: false, spin: false, roll: false };
  let jumpBuf = 0;
  let trickBuf = 0;
  let spinBuf = 0;
  let rollBuf = 0;

  let p = null;
  let st = null;
  let pickups = [];
  let particles = [];
  let bgDots = [];

  function newState() {
    p = {
      x: 140, y: G, vx: 0, vy: 0, grounded: true, ang: 0,
      flipping: false, flipT: 0, spinning: false, spinT: 0, rolling: false, rollT: 0,
      flipN: 0, spinN: 0, rollN: 0, // vueltas pedidas: 1 sencillo, 2 doble
      jumpCut: false, coyote: 0, air: 0, bail: 0, takeoffY: G
    };
    st = { got: 0, tricks: 0, done: false, hitShown: 0, started: false };
    particles = [];
    pickups = [];
    const keys = ['dona', 'patineta', 'tenis', 'trofeo', 'rayo'];
    const spots = [
      [500, 70], [760, 70], [1000, 70], [1300, 140], [1560, 190], [1800, 190],
      [2300, 70], [2850, 220], [3300, 70], [3700, 70], [4000, 190], [4400, 70],
      [4800, 230], [5150, 70]
    ];
    spots.forEach(([x, up], i) => {
      pickups.push({ x, y: groundAt(x) - up, key: keys[i % keys.length], got: false, ph: i });
    });
    updateHud();
  }

  function makeBgDots() {
    bgDots = [];
    let s = 11;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 42; i++) {
      bgDots.push({ x: rnd() * 3000, y: rnd(), r: 6 + rnd() * 16, f: 0.15 + rnd() * 0.35, flower: i % 9 === 0 });
    }
  }

  // ---------- Mensajes ----------
  function showMessage(text, ms) {
    if (!els) return;
    els.message.textContent = text;
    els.message.classList.add('is-on');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => els.message.classList.remove('is-on'), ms || 1300);
  }

  function updateHud() {
    if (!els) return;
    els.hudStickers.textContent = `Stickers ${st.got}/${pickups.length}`;
    els.hudTricks.textContent = `Trucos ${st.tricks}`;
  }

  function burst(x, y, color, n) {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 80 + Math.random() * 180;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.6, r: 3 + Math.random() * 4, color });
    }
  }

  // ---------- Física ----------
  function bailNow() {
    p.bail = 0.8;
    p.vx *= 0.25;
    showMessage('¡Se vale caer! Otra vez', 1500);
  }

  // Cada truco: su botón, cuánto dura una vuelta y sus variables
  const TRICKS = [
    { buf: 'trick', name: 'Kickflip', d: FLIP_D, on: 'flipping', t: 'flipT', n: 'flipN' },
    { buf: 'spin', name: '360 Shove it', d: SPIN_D, on: 'spinning', t: 'spinT', n: 'spinN' },
    { buf: 'roll', name: 'Marometa', d: SPIN_D, on: 'rolling', t: 'rollT', n: 'rollN' }
  ];

  function land(contact) {
    p.y = contact;
    p.grounded = true;
    p.vy = 0;
    p.jumpCut = false;
    const airTime = p.air;
    let bad = false;
    const done = [];
    let turns = 0;
    TRICKS.forEach((t) => {
      if (!p[t.on]) return;
      const n = p[t.n];
      if (p[t.t] >= n - 0.3) { done.push(n > 1 ? `Doble ${t.name.toLowerCase()}` : t.name); turns += n; } else bad = true;
      p[t.on] = false; p[t.t] = 0; p[t.n] = 0;
    });
    p.air = 0;
    if (bad) {
      bailNow();
    } else if (done.length) {
      st.tricks += turns;
      showMessage(`¡${done.join(' + ')}!`, 1400);
      burst(p.x, p.y - 20, COLORS.casco, 10 + turns * 4);
      updateHud();
    } else if (airTime > 0.45) {
      showMessage('¡Ollie!', 1000);
      burst(p.x, p.y - 10, COLORS.tenis, 8);
    }
  }

  function step(dt) {
    if (st.done) return;

    jumpBuf = Math.max(0, jumpBuf - dt);
    trickBuf = Math.max(0, trickBuf - dt);
    spinBuf = Math.max(0, spinBuf - dt);
    rollBuf = Math.max(0, rollBuf - dt);
    if (p.bail > 0) p.bail = Math.max(0, p.bail - dt);
    const control = p.bail < 0.45;
    const maxV = reduce ? 230 : 300;
    const maxRev = reduce ? 90 : 130;

    if (control) {
      if (input.right) {
        p.vx = Math.min(maxV, p.vx + (p.grounded ? 620 : 240) * dt);
        st.started = true;
      } else if (input.left) {
        // Frena si va hacia adelante; si ya está detenida, retrocede (reversa lenta)
        const pull = p.vx > 0 ? (p.grounded ? 1000 : 200) : (p.grounded ? 480 : 160);
        p.vx = Math.max(-maxRev, p.vx - pull * dt);
      } else if (p.grounded) {
        p.vx = p.vx > 0 ? Math.max(0, p.vx - 140 * dt) : Math.min(0, p.vx + 220 * dt);
      }
    } else {
      p.vx = p.vx > 0 ? Math.max(0, p.vx - 600 * dt) : Math.min(0, p.vx + 600 * dt);
    }

    // Salto (con tolerancia al borde). Los trucos desde el piso brincan solos.
    const wantsTrick = trickBuf > 0 || spinBuf > 0 || rollBuf > 0;
    if ((jumpBuf > 0 || wantsTrick) && control && (p.grounded || p.coyote > 0)) {
      p.vy = Math.min(p.vy, 0) * 0.3 - JUMP;
      p.grounded = false;
      p.coyote = 0;
      p.jumpCut = jumpBuf <= 0; // el brinco automático va a altura completa
      p.air = 0;
      p.takeoffY = p.y;
      jumpBuf = 0;
    }
    if (!p.grounded && !input.jump && p.vy < -220 && !p.jumpCut) {
      p.vy *= 0.6;
      p.jumpCut = true;
    }

    // Trucos en el aire. Tocar otra vez el mismo botón lo hace doble.
    if (!p.grounded && control) {
      const pressed = { trick: trickBuf > 0, spin: spinBuf > 0, roll: rollBuf > 0 };
      TRICKS.forEach((t) => {
        if (!pressed[t.buf] || p[t.n] >= 2) return;
        p[t.n] += 1;
        p[t.on] = true;
        // Impulso para que las vueltas que faltan alcancen antes de caer
        const need = (p[t.n] - p[t.t] - 0.2) * t.d * (p[t.n] > 1 ? 0.7 : 1);
        p.vy = Math.min(p.vy, -Math.max(430, (GRAV * need) / 2));
        p.jumpCut = true;
      });
      if (pressed.trick) trickBuf = 0;
      if (pressed.spin) spinBuf = 0;
      if (pressed.roll) rollBuf = 0;
    }
    TRICKS.forEach((t) => {
      // el doble gira más rápido
      if (p[t.on]) p[t.t] = Math.min(p[t.n], p[t.t] + dt / (t.d * (p[t.n] > 1 ? 0.7 : 1)));
    });

    // Movimiento horizontal con choque contra escalones altos
    let dx = p.vx * dt;
    // Reversa: se detiene ante escalones altos y en el borde izquierdo del nivel
    while (dx < 0) {
      const s = Math.min(-dx, 4);
      dx += s;
      const nx = p.x - s;
      if (nx < MIN_X || p.y - groundAt(nx - HW) > BLOCK) {
        p.vx = 0;
        break;
      }
      p.x = nx;
    }
    while (dx > 0) {
      const s = Math.min(dx, 4);
      dx -= s;
      const nx = p.x + s;
      if (p.y - groundAt(nx + HW) > BLOCK) {
        if (p.vx > 80 && st.hitShown < 3) {
          st.hitShown += 1;
          showMessage('¡Salta!', 1100);
        }
        p.vx = 0;
        break;
      }
      p.x = nx;
    }

    // Vertical
    const gr = groundAt(p.x - HW);
    const gf = groundAt(p.x + HW);
    if (p.grounded) {
      const ay = (gr + gf) / 2;
      if (ay - p.y > 14) {
        // el piso se acabó: despegue
        p.grounded = false;
        p.air = 0;
        p.takeoffY = p.y;
        // La rampa ya da su impulso: soltar Salto no debe recortarlo
        p.jumpCut = true;
        const launch = Math.tan(p.ang) * Math.max(0, p.vx) * 2.4;
        p.vy = Math.max(-520, Math.min(200, launch));
      } else {
        p.y = ay;
        const target = Math.max(-0.7, Math.min(0.7, Math.atan2(gf - gr, 2 * HW)));
        p.ang += (target - p.ang) * Math.min(1, 14 * dt);
        p.coyote = 0.1;
      }
    } else {
      p.coyote = Math.max(0, p.coyote - dt);
      p.vy += GRAV * dt;
      p.y += p.vy * dt;
      p.air += dt;
      p.ang += (0 - p.ang) * Math.min(1, 5 * dt);
      const contact = Math.min(gr, gf);
      if (p.y >= contact && p.vy >= 0) land(contact);
    }

    // Stickers por recoger
    for (const c of pickups) {
      if (c.got) continue;
      const dxp = c.x - p.x;
      const dyp = c.y - (p.y - 34);
      if (dxp * dxp + dyp * dyp < 60 * 60) {
        c.got = true;
        st.got += 1;
        burst(c.x, c.y, COLORS.dot, 10);
        updateHud();
      }
    }

    // Partículas
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.life -= dt;
      if (q.life <= 0) { particles.splice(i, 1); continue; }
      q.vy += 500 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }

    // Meta
    if (p.x >= level.end) {
      st.done = true;
      p.vx = 0;
      els.endText.textContent = `Stickers ${st.got}/${pickups.length}  ·  Trucos ${st.tricks}`;
      els.end.hidden = false;
      els.again.focus();
    }
  }

  // ---------- Dibujo ----------
  function daisy(c, x, y, size) {
    const k = size / 108;
    c.save();
    c.translate(x - size / 2, y - size / 2);
    c.scale(k, k);
    c.lineWidth = 8;
    c.lineJoin = 'round';
    c.strokeStyle = COLORS.tinta;
    c.fillStyle = COLORS.blanco;
    [[27, 32, 24, 18, 35], [70, 29, 25, 19, -25], [77, 62, 21, 17, 20], [36, 72, 17, 20, 25]].forEach(([cx, cy, rx, ry, r]) => {
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, (r * Math.PI) / 180, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    });
    c.fillStyle = COLORS.casco;
    c.beginPath();
    c.arc(52, 49, 13, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawSign(c, x, text, camX) {
    const sx = x - camX;
    if (sx < -300 || sx > W + 300) return;
    const gy = groundAt(x);
    c.save();
    c.lineWidth = 6;
    c.strokeStyle = COLORS.tinta;
    c.beginPath();
    c.moveTo(sx, gy);
    c.lineTo(sx, gy - 130);
    c.stroke();
    c.font = '800 26px Jost, Futura, sans-serif';
    c.textAlign = 'center';
    const tw = c.measureText(text).width + 40;
    c.fillStyle = COLORS.blanco;
    c.beginPath();
    c.roundRect(sx - tw / 2, gy - 190, tw, 62, 18);
    c.fill();
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = COLORS.tinta;
    c.fillText(text, sx, gy - 149);
    c.restore();
  }

  function drawBoard(c, camX) {
    const sx = p.x - camX;
    const gy = groundAt(p.x);
    const height = Math.max(0, gy - p.y);

    // sombra bajo la tabla cuando está en el aire
    if (!p.grounded) {
      c.save();
      c.fillStyle = 'rgba(28,28,28,0.18)';
      const sw = Math.max(30, 70 - height * 0.2);
      c.beginPath();
      c.ellipse(sx, gy + 4, sw, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Marometa: la tabla da la vuelta hacia adelante
    let rot = p.ang + (p.rolling ? p.rollT * Math.PI * 2 : 0);
    if (p.bail > 0) rot += Math.sin(p.bail * 28) * 0.35 * Math.min(1, p.bail * 2);

    c.save();
    c.translate(sx, p.y - 15);
    c.rotate(rot);

    // Giro (360 shove it): vista de lado, la tabla se acorta, se invierte y regresa
    if (p.spinning) {
      const turn = Math.cos(p.spinT * Math.PI * 2);
      c.scale((turn < 0 ? -1 : 1) * Math.max(0.2, Math.abs(turn)), 1);
    }

    // ruedas
    c.lineWidth = 5;
    c.strokeStyle = COLORS.tinta;
    c.fillStyle = COLORS.rueda;
    [-40, 40].forEach((wx) => {
      c.beginPath();
      c.arc(wx, 0, 15, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = COLORS.tinta;
      c.beginPath();
      c.arc(wx + 5, 0, 3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = COLORS.rueda;
    });

    // cubierta (en un truco se voltea y enseña el reverso con tus stickers)
    const phase = p.flipping ? p.flipT : 0;
    const sy = Math.cos(phase * Math.PI * 2);
    const art = sy >= 0 ? deckArt : underArt;
    c.translate(0, -31);
    c.scale(1, Math.max(0.06, Math.abs(sy)));
    const dh = (DECK_W * art.height) / art.width;
    c.drawImage(art, -DECK_W / 2, -dh / 2, DECK_W, dh);
    c.restore();
  }

  function draw() {
    if (!ctx) return;
    const camX = Math.max(0, Math.min(p.x - Math.min(300, W * 0.32), level.end + 460 - W * 0.5));
    ctx.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
    ctx.clearRect(0, TOP, W, H - TOP);

    // fondo mango con puntos suaves para que destaquen los stickers recolectables
    ctx.fillStyle = COLORS.mango;
    ctx.fillRect(0, TOP, W, H - TOP);
    const sky = 320 - TOP;
    bgDots.forEach((d) => {
      const x = ((d.x - camX * d.f) % (W + 240) + (W + 240)) % (W + 240) - 120;
      const dy = TOP + 20 + d.y * (sky - 20);
      if (d.flower) {
        ctx.globalAlpha = 0.72;
        daisy(ctx, x, dy, d.r * 3.0);
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = COLORS.dot;
        ctx.beginPath();
        ctx.arc(x, dy, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    });

    // piso
    const pts = level.pts;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      if (!started) { ctx.moveTo(x - camX, y); started = true; } else ctx.lineTo(x - camX, y);
    }
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = COLORS.tinta;
    ctx.stroke();
    const lastX = pts[pts.length - 1][0] - camX;
    ctx.lineTo(lastX, H + 40);
    ctx.lineTo(pts[0][0] - camX, H + 40);
    ctx.closePath();
    ctx.fillStyle = COLORS.rueda;
    ctx.fill();
    ctx.restore();

    // textura de puntos en el piso
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    const first = Math.floor((camX - 40) / 110);
    for (let i = first; i < first + Math.ceil(W / 110) + 2; i++) {
      const x = i * 110 + ((i * 53) % 40);
      const y = groundAt(x) + 34 + ((i * 37) % Math.max(44, H - G - 50));
      if (y < H) {
        ctx.beginPath();
        ctx.arc(x - camX, y, 5 + (i % 3) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // letreros de las zonas (confort, reto, pánico)
    drawSign(ctx, 260, 'ZONA DE CONFORT', camX);
    drawSign(ctx, level.marks.reto - 120, 'ZONA DE RETO', camX);
    drawSign(ctx, level.marks.panico - 120, 'ZONA DE PÁNICO: HAZLO CON MIEDO', camX);

    // meta
    const fx = level.end - camX;
    if (fx > -200 && fx < W + 200) {
      const gy = groundAt(level.end);
      ctx.save();
      ctx.lineWidth = 7;
      ctx.strokeStyle = COLORS.tinta;
      ctx.beginPath();
      ctx.moveTo(fx - 90, gy); ctx.lineTo(fx - 90, gy - 190);
      ctx.moveTo(fx + 90, gy); ctx.lineTo(fx + 90, gy - 190);
      ctx.stroke();
      ctx.fillStyle = COLORS.casco;
      ctx.beginPath();
      ctx.roundRect(fx - 110, gy - 230, 220, 60, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = COLORS.tinta;
      ctx.font = '800 30px Jost, Futura, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('¡META!', fx, gy - 190);
      ctx.restore();
    }

    // stickers por recoger
    pickups.forEach((cItem) => {
      if (cItem.got) return;
      const img = images[cItem.key];
      if (!img || !img.naturalWidth) return; // aún carga o falló: no detiene el juego
      const sx = cItem.x - camX;
      if (sx < -80 || sx > W + 80) return;
      const bob = reduce ? 0 : Math.sin(frames / 18 + cItem.ph) * 6;
      const h = 58;
      const w = (img.naturalWidth / img.naturalHeight) * h;
      ctx.drawImage(img, sx - w / 2, cItem.y - h / 2 + bob, w, h);
    });

    drawBoard(ctx, camX);

    // partículas
    particles.forEach((q) => {
      ctx.globalAlpha = Math.max(0, q.life / 0.6);
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(q.x - camX, q.y, q.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  // ---------- Bucle ----------
  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!last) last = t;
    let dt = (t - last) / 1000;
    last = t;
    if (dt > 0.1) dt = 0.1;
    if (!paused && !document.hidden) {
      acc += dt;
      while (acc >= STEP) {
        step(STEP);
        acc -= STEP;
      }
    }
    draw();
    frames += 1;
  }

  function resize() {
    if (!els) return;
    const r = els.wrap.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // El lienzo llena la pantalla. El piso reserva espacio para los botones táctiles
    // para que nunca tapen la tabla.
    const ctl = els.touch.offsetHeight ? els.touch.offsetHeight + 34 : 0;
    const minW = r.width < r.height ? 600 : 960;
    const css = Math.min(r.width / minW, (r.height - ctl) / 430);
    const floor = Math.max(100 * css, ctl, r.height > r.width ? r.height * 0.24 : 0);
    W = r.width / css;
    H = G + floor / css;
    TOP = H - r.height / css;
    els.canvas.width = Math.round(r.width * dpr);
    els.canvas.height = Math.round(r.height * dpr);
    scale = css * dpr;
    const px = Math.ceil(DECK_W * scale);
    if (!deckArt || deckArt.width !== px) {
      deckArt = window.EllasPatinanDeck.snapshot(px);
      underArt = window.EllasPatinanDeck.snapshot(px, '#FFFFFF');
    }
    draw();
  }

  // ---------- Entradas ----------
  const KEYMAP = {
    ArrowRight: 'right', KeyD: 'right',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
    ArrowDown: 'trick', KeyS: 'trick', KeyZ: 'trick',
    KeyX: 'spin', ShiftLeft: 'spin', ShiftRight: 'spin',
    KeyC: 'roll', KeyM: 'roll'
  };

  function press(name, down) {
    input[name] = down;
    if (down) {
      if (name === 'jump') jumpBuf = 0.14;
      if (name === 'trick') trickBuf = 0.18;
      if (name === 'spin') spinBuf = 0.18;
      if (name === 'roll') rollBuf = 0.18;
    }
  }

  function onKeyDown(e) {
    if (e.code === 'Escape') { close(); return; }
    if (e.code === 'Tab') { trapFocus(e); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyP') { if (!e.repeat) togglePause(); return; }
    // En pausa o en la meta el teclado opera los botones, no la tabla
    if (paused || st.done) return;
    const name = KEYMAP[e.code];
    if (!name) return;
    e.preventDefault();
    if (!e.repeat) press(name, true);
  }

  function onKeyUp(e) {
    const name = KEYMAP[e.code];
    if (!name) return;
    if (!paused && !st.done) e.preventDefault();
    press(name, false);
  }

  // El foco se queda dentro del juego mientras está abierto
  function trapFocus(e) {
    const list = [...els.overlay.querySelectorAll('button, a[href]')].filter((el) => el.offsetParent !== null
      && (els.end.hidden || els.end.contains(el) || el === els.exit));
    if (!list.length) return;
    e.preventDefault();
    const i = list.indexOf(document.activeElement);
    const next = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : (i + 1) % list.length;
    list[next].focus();
  }

  function releaseAll() {
    Object.keys(input).forEach((k) => { input[k] = false; });
    els.touch.querySelectorAll('.tc-btn').forEach((b) => b.classList.remove('is-down'));
  }

  const touchHandlers = [];
  function bindTouch() {
    els.touch.querySelectorAll('.tc-btn').forEach((btn) => {
      const name = btn.dataset.input;
      const down = (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch (_) { /* iOS antiguo */ }
        btn.classList.add('is-down');
        press(name, true);
      };
      const up = (e) => {
        e.preventDefault();
        btn.classList.remove('is-down');
        press(name, false);
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
      touchHandlers.push([btn, 'pointerdown', down], [btn, 'pointerup', up], [btn, 'pointercancel', up], [btn, 'lostpointercapture', up]);
    });
  }

  function preventTouchScroll(e) {
    // Si la pantalla quedó con zoom, se deja pellizcar para salir
    if (e.touches.length > 1 && window.visualViewport && window.visualViewport.scale > 1.01) return;
    if (e.touches.length === 1 && e.target.closest && e.target.closest('a, button')) return;
    e.preventDefault();
  }

  // iPad: dos toques seguidos hacen zoom. Se cancela en todo menos en los botones con clic.
  function preventDoubleTapZoom(e) {
    const clickable = e.target.closest && e.target.closest('a, button:not(.tc-btn)');
    if (!clickable && e.cancelable) e.preventDefault();
  }

  function togglePause() {
    if (st.done) return;
    paused = !paused;
    jumpBuf = trickBuf = spinBuf = rollBuf = 0;
    els.pause.textContent = paused ? 'Seguir' : 'Pausa';
    if (paused) {
      releaseAll();
      clearTimeout(msgTimer);
      els.message.textContent = 'En pausa';
      els.message.classList.add('is-on');
    } else {
      els.message.classList.remove('is-on');
      els.pause.blur();
    }
  }

  function onVisibility() {
    if (document.hidden && !paused) togglePause(); // al cambiar de app, la partida espera
  }

  // ---------- Abrir / cerrar ----------
  let exitHandler = null;
  let pauseHandler = null;
  let againHandler = null;
  let backHandler = null;
  let resizeObs = null;

  function restart() {
    newState();
    els.end.hidden = true;
    last = 0;
    acc = 0;
    paused = false;
    els.pause.textContent = 'Pausa';
    els.message.classList.remove('is-on');
    releaseAll();
    setHint();
    els.canvas.focus({ preventScroll: true });
  }

  function setHint() {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    els.hint.textContent = touch
      ? 'Truco, Giro y Marometa brincan solos · Toca dos veces para hacerlo doble'
      : 'Flechas → avanzar, ← frenar y reversa · ↑ o Espacio saltar · ↓ truco · X giro · C marometa · repite para doble';
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { els.hint.textContent = ''; }, 10000);
  }

  function open(opts) {
    onCloseCb = (opts && opts.onClose) || null;
    els = {
      overlay: document.getElementById('gameOverlay'),
      wrap: document.getElementById('gameWrap'),
      canvas: document.getElementById('gameCanvas'),
      message: document.getElementById('gameMessage'),
      hint: document.getElementById('gameHint'),
      end: document.getElementById('gameEnd'),
      endText: document.getElementById('gameEndText'),
      again: document.getElementById('gameAgain'),
      back: document.getElementById('gameBack'),
      exit: document.getElementById('gameExit'),
      pause: document.getElementById('gamePause'),
      hudStickers: document.getElementById('hudStickers'),
      hudTricks: document.getElementById('hudTricks'),
      touch: document.getElementById('touchControls')
    };
    ctx = els.canvas.getContext('2d');

    // imágenes de stickers y la tabla del jugador
    images = {};
    ['dona:assets/sticker-dona-limpia.png', 'patineta:assets/sticker-patineta.png', 'tenis:assets/sticker-tenis.png', 'trofeo:assets/sticker-trofeo.png', 'rayo:assets/sticker-rayo.png'].forEach((s) => {
      const [k, src] = s.split(':');
      const img = new Image();
      img.src = src;
      images[k] = img;
    });
    if (document.fonts && document.fonts.load) document.fonts.load('800 26px Jost');

    deckArt = null; // se dibuja en resize() con la resolución de la pantalla
    underArt = null;

    makeBgDots();
    newState();
    els.end.hidden = true;
    paused = false;
    els.pause.textContent = 'Pausa';
    frames = 0;
    last = 0;
    acc = 0;

    exitHandler = () => close();
    pauseHandler = () => togglePause();
    againHandler = () => restart();
    backHandler = () => close();
    els.exit.addEventListener('click', exitHandler);
    els.pause.addEventListener('click', pauseHandler);
    els.again.addEventListener('click', againHandler);
    els.back.addEventListener('click', backHandler);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisibility);
    els.overlay.addEventListener('touchmove', preventTouchScroll, { passive: false });
    els.overlay.addEventListener('touchend', preventDoubleTapZoom, { passive: false });
    els.overlay.addEventListener('dblclick', preventDoubleTapZoom);
    bindTouch();

    resizeObs = new ResizeObserver(resize);
    resizeObs.observe(els.wrap);
    resize();

    setHint();
    running = true;
    raf = requestAnimationFrame(frame);
    els.canvas.focus({ preventScroll: true });
  }

  function close() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    clearTimeout(msgTimer);
    clearTimeout(hintTimer);
    releaseAll();
    els.exit.removeEventListener('click', exitHandler);
    els.pause.removeEventListener('click', pauseHandler);
    els.again.removeEventListener('click', againHandler);
    els.back.removeEventListener('click', backHandler);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', releaseAll);
    document.removeEventListener('visibilitychange', onVisibility);
    els.overlay.removeEventListener('touchmove', preventTouchScroll);
    els.overlay.removeEventListener('touchend', preventDoubleTapZoom);
    els.overlay.removeEventListener('dblclick', preventDoubleTapZoom);
    touchHandlers.forEach(([el, ev, fn]) => el.removeEventListener(ev, fn));
    touchHandlers.length = 0;
    if (resizeObs) resizeObs.disconnect();
    els.message.classList.remove('is-on');
    if (onCloseCb) onCloseCb();
  }

  window.EllasPatinanGame = {
    open,
    close,
    debug: {
      state: () => ({
        x: p.x, y: p.y, vx: p.vx, vy: p.vy, grounded: p.grounded, bail: p.bail,
        done: st.done, tricks: st.tricks, got: st.got, total: pickups.length,
        frames, end: level.end, running
      }),
      press,
      groundAt,
      level
    }
  };
})();
