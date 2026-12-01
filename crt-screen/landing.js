/* ============================================================
   Minsky — cards, wind, sound, menu
   Cards are drawn on a 2D canvas under the CRT glass.
   ============================================================ */
(function () {
  'use strict';

  var canvas   = document.getElementById('cards');
  var ctx      = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'low';
  var heroEl   = document.querySelector('.hero');
  var topEl    = document.querySelector('.hud__top');
  var soundBtn = document.getElementById('soundToggle');
  var menuEl   = document.getElementById('menu');
  var menuBtn  = document.getElementById('menuOpen');
  var ctaBtn   = document.getElementById('cta');
  var indexEl  = document.getElementById('shelfIndex');

  /* the hero CTA is the shortest path to a conversation: open Marvin on the
     project-brief mission instead of leaving the visitor to find the bot */
  if (ctaBtn) ctaBtn.addEventListener('click', function () {
    if (window.__marvin) window.__marvin.open({ intent: 'brief' });
  });

  /* on a phone the hero CTA sits high, out of thumb reach, so the same action
     is offered as a fixed button in the bottom corner (see .cta--float) */
  var ctaFloat = document.getElementById('ctaFloat');
  if (ctaFloat) ctaFloat.addEventListener('click', function () {
    if (window.__marvin) window.__marvin.open({ intent: 'brief' });
  });

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var WORKS = [
    {
      about: true, art: -1, img: 'works/marvin.svg?v=2',
      title: 'Minsky', year: 'About', kind: 'Product studio \u00b7 Tamil Nadu',
      blurb: 'Minsky is a product studio building simple, thoughtful tech systems for your ideas. We design, develop and deploy web apps \u2014 small team, long engagements, and a bias for the tactile detail.'
    },
    {
      img: 'works/ai-readiness.webp',
      title: 'AI Readiness', year: '2026', kind: 'AI Platform \u00b7 StartupTN',
      blurb: 'Building AI-assisted workflows for smarter government programs.'
    },
    {
      img: 'works/fametn-crm.webp',
      title: 'FaMeTN CRM', year: '2026', kind: 'CRM \u00b7 FaMeTN',
      blurb: 'A centralised CRM for managing MSME engagement and business facilitation.'
    },
    {
      img: 'works/coord.webp',
      title: 'COORD', year: '2026', kind: 'CRM \u00b7 COORD',
      blurb: 'A dynamic website and a simple CRM for a craft community platform.'
    },
    {
      img: 'works/petition.webp',
      title: 'Petition Management', year: '2026', kind: 'Grievance Redressal',
      blurb: 'An AI-assisted petition management platform for citizen grievances.'
    },
    {
      img: 'works/filmster.webp',
      title: 'Filmster', year: '2026', kind: 'Digital ID System',
      blurb: 'A digital identity platform for the film industry.'
    },
    {
      img: 'works/tngss.webp',
      title: 'TNGSS', year: '2026', kind: 'Mobile App',
      blurb: 'A sleek summit app for networking, scheduling, and startup discovery.'
    }
  ];

  /* ------------------------------------------------------------
     page context for Marvin — the assistant is allowed to know
     which print the visitor is reading and what is in the well
     ------------------------------------------------------------ */
  var pageContext = {
    project: null, lastProject: null, kind: null, year: null,
    about: false, blurb: null
  };
  window.__minskyContext = pageContext;

  /* ------------------------------------------------------------
     helpers
     ------------------------------------------------------------ */
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  /* the site's custom ease: slow to leave, quick through the middle,
     soft on arrival. Used for the drop settle. */
  function thomasEase(t) {
    t = clamp(t, 0, 1);
    if (t === 0 || t === 1) return t;
    var low = 0, high = 1, mid = t;
    for (var i = 0; i < 16; i += 1) {
      var inv = 1 - mid;
      var x = 3 * inv * inv * mid * 0.625 + mid * mid * mid;
      if (x < t) low = mid; else high = mid;
      mid = (low + high) / 2;
    }
    var u = 1 - mid;
    return 3 * u * u * mid * 0.05 + 3 * u * mid * mid + mid * mid * mid;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a += 0x6D2B79F5;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------
     placeholder artwork — one hue, six compositions
     ------------------------------------------------------------ */
  var grain = (function () {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 160;
    var g = c.getContext('2d');
    var img = g.createImageData(128, 160);
    var rnd = mulberry32(7);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = (rnd() * 255) | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  })();

  function light(a) { return 'rgba(234,229,219,' + a + ')'; }

  function finish(g, W, H) {
    var v = g.createRadialGradient(W * 0.5, H * 0.44, Math.min(W, H) * 0.18, W * 0.5, H * 0.44, Math.max(W, H) * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.58)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);

    var s = g.createLinearGradient(0, 0, W * 0.7, H * 0.7);
    s.addColorStop(0, 'rgba(255,248,236,0.10)');
    s.addColorStop(0.55, 'rgba(255,248,236,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);

    g.save();
    g.globalAlpha = 0.06;
    g.globalCompositeOperation = 'overlay';
    g.drawImage(grain, 0, 0, W, H);
    g.restore();
  }

  function artwork(index, W, H, rnd) {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#17140f';
    g.fillRect(0, 0, W, H);

    var i, k, x, y, d, r, rg;

    if (index === -1) {
      /* portrait — a soft head-and-shoulders silhouette in the tube light */
      var px = W * 0.5, py = H * 0.39, pr = W * 0.17;
      rg = g.createRadialGradient(W * 0.5, H * 0.28, 0, W * 0.5, H * 0.44, W * 0.78);
      rg.addColorStop(0, light(0.20));
      rg.addColorStop(0.55, light(0.07));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, W, H);

      g.fillStyle = 'rgba(7,6,5,0.74)';
      g.beginPath();
      g.ellipse(W * 0.5, H * 1.02, W * 0.48, H * 0.40, 0, Math.PI, 0, false);
      g.fill();

      g.fillStyle = 'rgba(10,9,7,0.86)';
      g.beginPath();
      g.ellipse(px, py, pr * 0.82, pr, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(px - pr * 0.30, py + pr * 0.52, pr * 0.60, pr * 0.92);

      g.strokeStyle = light(0.36);
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(px, py, pr * 0.82, pr, 0, Math.PI * 0.70, Math.PI * 1.30);
      g.stroke();

      g.fillStyle = light(0.18);
      g.fillRect(W * 0.18, H * 0.70, W * 0.64, 1);
      g.font = '500 ' + (W * 0.034).toFixed(1) + 'px "JetBrains Mono", ui-monospace, monospace';
      g.fillStyle = light(0.42);
      g.textAlign = 'center';
      g.fillText('MINSKY', W * 0.5, H * 0.78);
    } else if (index === 0) {
      /* arcs */
      var cx = W * (0.14 + rnd() * 0.3);
      var cy = H * (0.74 + rnd() * 0.22);
      for (k = 16; k >= 1; k -= 1) {
        g.beginPath();
        g.arc(cx, cy, k * W * 0.052, Math.PI * 1.02, Math.PI * 1.98);
        g.lineWidth = W * 0.013;
        g.strokeStyle = light(0.05 + k * 0.016);
        g.stroke();
      }
    } else if (index === 1) {
      /* bars */
      x = -W * 0.1;
      while (x < W * 1.1) {
        var bw = W * (0.015 + rnd() * 0.085);
        g.fillStyle = light(0.03 + rnd() * 0.24);
        g.fillRect(x, 0, bw, H);
        x += bw + W * (0.008 + rnd() * 0.05);
      }
    } else if (index === 2) {
      /* sphere */
      var sx = W * 0.5, sy = H * 0.44, sr = W * 0.33;
      rg = g.createRadialGradient(sx - sr * 0.42, sy - sr * 0.46, sr * 0.06, sx, sy, sr);
      rg.addColorStop(0, light(0.62));
      rg.addColorStop(0.5, light(0.26));
      rg.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = light(0.34);
      g.lineWidth = 1.2;
      g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.stroke();
    } else if (index === 3) {
      /* lattice */
      g.strokeStyle = light(0.12);
      g.lineWidth = 1;
      for (d = -H; d < W + H; d += 17) {
        g.beginPath(); g.moveTo(d, 0); g.lineTo(d + H, H); g.stroke();
        g.beginPath(); g.moveTo(d, H); g.lineTo(d + H, 0); g.stroke();
      }
      rg = g.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, W * 0.85);
      rg.addColorStop(0, light(0.26));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, W, H);
    } else if (index === 4) {
      /* halftone */
      var step = W * 0.042;
      for (y = step / 2; y < H; y += step) {
        for (x = step / 2; x < W; x += step) {
          var dx = (x - W * 0.46) / W;
          var dy = (y - H * 0.42) / H;
          d = Math.sqrt(dx * dx + dy * dy);
          r = Math.max(0, (0.6 - d) * step * 0.95);
          if (r > 0.2) {
            g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
            g.fillStyle = light(0.38);
            g.fill();
          }
        }
      }
    } else {
      /* bands */
      var freq = 3 + rnd() * 3;
      var phase = rnd() * 6.28;
      for (y = 0; y < H; y += 2) {
        var t = y / H;
        var a = 0.05 + 0.2 * (0.5 + 0.5 * Math.sin(t * Math.PI * freq + phase));
        g.fillStyle = light(a);
        g.fillRect(0, y, W, 2);
      }
      g.fillStyle = light(0.62);
      g.fillRect(0, H * 0.53, W, 1.4);
    }

    finish(g, W, H);
    return c;
  }

  /* ------------------------------------------------------------
     card surface: paper, photo, caption
     ------------------------------------------------------------ */
  var DPR_CAP = 1.5;
  var DPR = Math.min(DPR_CAP, window.devicePixelRatio || 1);

  var IMG_CACHE = {};
  function artworkImage(src, w, h, fit) {
    var img = IMG_CACHE[src];
    if (!img || !img.complete || !img.naturalWidth) return null;
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var g = c.getContext('2d');
    var s = (fit === 'contain' ? Math.min : Math.max)(w / img.naturalWidth, h / img.naturalHeight);
    var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return c;
  }

  function preloadImages() {
    WORKS.forEach(function (work) {
      if (!work.img || IMG_CACHE[work.img]) return;
      var img = new Image();
      IMG_CACHE[work.img] = img;
      img.onload = rebuildCards;
      img.src = work.img;
    });
  }

  function rebuildCards() {
    if (!cards.length) return;
    cards.forEach(function (c) { c.canvas = buildCard(c.work, c.i, c.w, c.h); });
    kick();
  }

  function buildCard(work, index, cw, ch) {
    var c = document.createElement('canvas');
    c.width = Math.round(cw * 2);
    c.height = Math.round(ch * 2);
    var g = c.getContext('2d');
    g.scale(2, 2);

    /* stock is never a flat fill: it falls warm to cool, and it has a fibre */
    var paper = g.createLinearGradient(0, 0, 0, ch);
    paper.addColorStop(0, '#f3eee5');
    paper.addColorStop(0.55, '#e9e4da');
    paper.addColorStop(1, '#ddd7ca');
    g.fillStyle = paper;
    g.fillRect(0, 0, cw, ch);

    var fib = mulberry32(77 + index * 131);
    g.globalAlpha = 0.05;
    for (var f = 0; f < 1100; f += 1) {
      g.fillStyle = fib() > 0.5 ? '#ffffff' : '#3a342b';
      g.fillRect(fib() * cw, fib() * ch, 0.7, 0.7);
    }
    g.globalAlpha = 1;

    g.strokeStyle = 'rgba(0,0,0,0.10)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, cw - 1, ch - 1);

    var pad = cw * 0.055;
    var pw = cw - pad * 2;
    var ph = ch - pad - cw * 0.215;

    var rnd = mulberry32(1013 + index * 7919);
    var artW = 640, artH = Math.round(640 * ph / pw);
    var art = (work.img && artworkImage(work.img, artW, artH, work.about ? 'contain' : 'cover')) ||
              artwork(work.art === undefined ? index : work.art, artW, artH, rnd);

    g.save();
    g.beginPath();
    g.rect(pad, pad, pw, ph);
    g.clip();
    if (work.about) {
      g.fillStyle = '#0b0a08';
      g.fillRect(pad, pad, pw, ph);
    }
    g.drawImage(art, pad, pad, pw, ph);
    g.restore();

    g.strokeStyle = 'rgba(0,0,0,0.16)';
    g.lineWidth = 0.8;
    g.strokeRect(pad, pad, pw, ph);

    /* the print sits a hair below the surface, so the paper shades it */
    var well = g.createLinearGradient(0, pad, 0, pad + ch * 0.045);
    well.addColorStop(0, 'rgba(12,10,8,0.34)');
    well.addColorStop(1, 'rgba(12,10,8,0)');
    g.fillStyle = well;
    g.fillRect(pad, pad, pw, ch * 0.045);

    var lip = g.createLinearGradient(0, pad + ph - ch * 0.03, 0, pad + ph);
    lip.addColorStop(0, 'rgba(255,250,240,0)');
    lip.addColorStop(1, 'rgba(255,250,240,0.20)');
    g.fillStyle = lip;
    g.fillRect(pad, pad + ph - ch * 0.03, pw, ch * 0.03);

    /* the cut edge, and the shade under it */
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(0, ch - 1.6, cw, 1.6);

    var baseY = ch - cw * 0.105;
    g.textBaseline = 'middle';
    g.font = '500 ' + Math.max(7.5, cw * 0.05).toFixed(1) + 'px "JetBrains Mono", ui-monospace, monospace';
    g.fillStyle = '#2b2721';
    g.textAlign = 'left';
    g.fillText(work.title.toUpperCase(), pad, baseY);
    g.textAlign = 'right';
    g.fillStyle = 'rgba(43,39,33,0.5)';
    g.fillText(work.year, cw - pad, baseY);

    return c;
  }

  /* ------------------------------------------------------------
     cards
     ------------------------------------------------------------ */
  var cards = [];
  var BIRTH_ENABLED = false; /* card birth parked — client feedback */
  var cardCount = 7;
  var zTop = 20;
  var heroRect = null;
  var safe = null;
  var W = 0, H = 0;

  function makeCards(cw, count) {
    cards = WORKS.slice(0, count).map(function (work, i) {
      var ch = cw * 1.25;
      return {
        work: work, i: i, w: cw, h: ch,
        canvas: buildCard(work, i, cw, ch),
        shadowSoft: softRect(cw, ch, 9),
        shadowCast: softRect(cw, ch, 26),
        x: 0, y: 0, hx: 0, hy: 0,
        tx: 0, ty: 0, hrot: 0, trot: 0,
        rot: 0, tilt: 0,
        vx: 0, vy: 0, vrot: 0,
        lift: 0, liftV: 0, ax: 0, ay: 0, asway: 0, lx: 0, ly: 0, lxT: 0, lyT: 0,
        bend: 0, bendV: 0, yaw: 0, pitch: 0,
        yaw0: ((i % 3) - 1) * 0.035 + (i % 2 ? 0.012 : -0.012),
        pitch0: ((i % 4) - 1.5) * 0.018,
        hover: false, drag: false, home: true, flying: false, free: false,
        about: !!work.about,
        grabX: 0, grabY: 0,
        rx: 0, ry: 0, restRot: 0,
        windMotion: createWindMotion(),
        windTiltX: 0, windTiltZ: 0, windLift: 0, windTwist: 0,
        z: i + 1, stackLift: 0, locked: false,
        settleLift: null, returnAt: 0, prevVy: 0,
        bendX: 0, bendXV: 0,
        reveal: 1, placed: false, hide: false, flyOut: null
      };
    });
    if (BIRTH_ENABLED) cards.forEach(function (c) { CardBirth.init(c); });
  }

  var ANCHORS = {
    desktop: [
      [-0.76, -0.74, -8], [-0.20, -0.90, 7], [ 0.74, -0.78, -6],
      [-0.80,  0.52,  8], [-0.36,  0.02, -4], [ 0.82,  0.16,  9],
      [ 0.18,  0.82, -7]
    ],
    tablet: [
      [-0.78, -0.62, -7], [ 0.00, -0.88, 6], [ 0.78, -0.60, -5],
      [-0.78,  0.38,  7], [-0.04,  0.00, -4], [ 0.78,  0.42,  8],
      [-0.06,  0.84, -6]
    ],
    mobile: [
      [-0.66, -0.72, -6], [ 0.66, -0.74, 6],
      [-0.68,  0.50,  7], [ 0.58,  0.64, -5]
    ]
  };

  function aabb(c) {
    var co = Math.abs(Math.cos(c.hrot)), si = Math.abs(Math.sin(c.hrot));
    var hw = (c.w * co + c.h * si) / 2;
    var hh = (c.w * si + c.h * co) / 2;
    return { left: c.hx - hw, right: c.hx + hw, top: c.hy - hh, bottom: c.hy + hh, cx: c.hx, cy: c.hy, hw: hw, hh: hh };
  }

  /* the headline is a DOM layer above the canvas, so a print that settles
     under it cannot be tapped. When a pushed-out print still overlaps the
     hero, lift it fully above or below the type — whichever is closer and
     stays on screen. */
  function escapeHero(c) {
    var b = aabb(c);
    if (b.right <= heroRect.left || b.left >= heroRect.right ||
        b.bottom <= heroRect.top || b.top >= heroRect.bottom) return;
    var upY = heroRect.top - b.hh - 4;
    var downY = heroRect.bottom + b.hh + 4;
    var upOk = upY - b.hh >= safe.top;
    var downOk = downY + b.hh <= safe.bottom;
    if (upOk && (!downOk || Math.abs(upY - c.hy) <= Math.abs(downY - c.hy))) {
      c.hy = upY;
    } else if (downOk) {
      c.hy = downY;
    }
  }

  function rectOf(el, grow) {
    var r = el.getBoundingClientRect();
    return { left: r.left - grow, top: r.top - grow, right: r.right + grow, bottom: r.bottom + grow };
  }

  var lastMode = '';

  /* Phones and tablets cannot hold a centred headline and floating prints at
     once: the prints end up behind the type and out of reach. So on those
     sizes the stage splits into a headline band and a straight shelf of
     prints. Portrait stacks them (headline on top, shelf below); landscape
     sets the headline on the left and the shelf on the right. The shelf is a
     real grid — upright, evenly spaced, every print reachable. Only the wide
     desktop keeps the free-floating scatter. */

  function gridBand(mode) {
    var gap = Math.max(10, Math.min(W, H) * 0.03);
    if (mode === 'side') {
      return {
        left: Math.round(W * 0.5) + gap, right: safe.right,
        top: safe.top + gap, bottom: safe.bottom - gap, gap: gap
      };
    }
    var dock = Math.min(72, H * 0.10);
    return {
      left: safe.left, right: safe.right,
      top: Math.max(heroRect.bottom + gap * 1.5, safe.top),
      bottom: safe.bottom - dock, gap: gap
    };
  }

  /* pick the column count that lets the prints grow largest in the band */
  function chooseCols(count, g) {
    var best = { cols: 2, size: 0 };
    for (var cols = 2; cols <= count; cols += 1) {
      var rows = Math.ceil(count / cols);
      var cellW = (g.right - g.left - g.gap * (cols - 1)) / cols;
      var cellH = (g.bottom - g.top - g.gap * (rows - 1)) / rows;
      if (cellW <= 0 || cellH <= 0) continue;
      var size = Math.min(cellW, cellH / 1.25);
      if (size > best.size) best = { cols: cols, size: size };
    }
    return best;
  }

  function placeGrid(count, mode) {
    var g = gridBand(mode);
    var cols = chooseCols(count, g).cols;
    var cw = cards[0].w, ch = cards[0].h;
    var rows = Math.ceil(count / cols);
    var totalH = rows * ch + (rows - 1) * g.gap;
    var startY = g.top + Math.max(0, (g.bottom - g.top - totalH) / 2);
    cards.forEach(function (c, i) {
      var row = Math.floor(i / cols), col = i - row * cols;
      /* centre each row on its own width so a partial last row (e.g. 7 prints
         in 3 columns) sits balanced instead of hugging the left edge */
      var rowN = Math.min(cols, count - row * cols);
      var rowW = rowN * cw + (rowN - 1) * g.gap;
      var rowStartX = g.left + Math.max(0, (g.right - g.left - rowW) / 2);
      c.hrot = 0;
      c.hx = rowStartX + cw / 2 + col * (cw + g.gap);
      c.hy = startY + ch / 2 + row * (ch + g.gap);
      if (c.home) {
        c.tx = c.hx; c.ty = c.hy; c.trot = 0;
        c.rx = c.hx; c.ry = c.hy; c.restRot = 0;
      }
      if (!c.placed) { c.x = c.rx; c.y = c.ry; c.rot = 0; c.placed = true; }
    });
  }

  function layout() {
    W = window.innerWidth;
    H = window.innerHeight;

    var m = (window.crtScreen && window.crtScreen.metrics()) || { corner: 38 };
    var pad = Math.max(34, Math.min(W, H) * 0.052);
    safe = {
      left: m.corner + pad,
      top: m.corner + pad,
      right: W - m.corner - pad,
      bottom: H - m.corner - pad
    };

    var short = H < 560;
    var landscape = W > H * 1.05;
    var tier = (W < 620 || (short && W < 1024)) ? 'mobile'
             : W < 1024 ? 'tablet' : 'desktop';
    var mode = tier === 'desktop' ? 'desktop' : (landscape ? 'side' : 'stack');
    var modeChanged = mode !== lastMode;
    if (modeChanged) {
      document.documentElement.setAttribute('data-layout', mode);
      lastMode = mode;
    }

    /* on a stacked layout the headline sits below the HUD, not in the middle;
       measure the HUD so the headline band starts clear of it */
    if (mode !== 'desktop') {
      var topRect = topEl.getBoundingClientRect();
      document.documentElement.style.setProperty(
        '--hero-top', Math.round(topRect.bottom + Math.max(14, H * 0.022)) + 'px');
    }

    /* measure the settled hero, not a mid-transition frame: on a mode change
       the hero transform retargets and its rect lags by the .8s transition,
       which would mis-seat the prints. Pin the target transform for the
       measurement, then hand control back to CSS. */
    if (modeChanged) {
      heroEl.style.transition = 'none';
      heroEl.style.transform =
        mode === 'desktop' ? 'translate(-50%, -53%)' : 'translateX(-50%)';
    }
    var hRaw = heroEl.getBoundingClientRect();
    heroRect = { left: hRaw.left - 14, top: hRaw.top - 14, right: hRaw.right + 14, bottom: hRaw.bottom + 14 };
    var reserved = [
      { left: hRaw.left - 28, top: hRaw.top - 28, right: hRaw.right + 28, bottom: hRaw.bottom + 28 },
      rectOf(topEl, 16)
    ];
    if (modeChanged) { heroEl.style.transform = ''; heroEl.style.transition = ''; }

    var count = tier === 'mobile' ? 4 : 7;
    var cw;
    if (mode === 'desktop') {
      cw = clamp(132, Math.min(W, H) * 0.148, 172);
    } else {
      /* keep the prints compact on phones/tablets so the shelf reads as a
         shelf, not a wall of posters */
      var cap = mode === 'side' ? 124 : 112;
      cw = clamp(58, chooseCols(count, gridBand(mode)).size, cap);
    }

    document.documentElement.style.setProperty('--card-w', cw + 'px');
    document.documentElement.style.setProperty('--card-h', (cw * 1.25) + 'px');

    cardCount = count;

    var reshaped = !cards.length || Math.abs(cards[0].w - cw) > 3 || cards.length !== count;
    if (reshaped) {
      var old = cards;
      makeCards(cw, count);
      buildIndex();
      cards.forEach(function (c, i) {
        var o = old[i];
        if (o && o.placed) {
          c.x = o.x; c.y = o.y; c.rot = o.rot;
          c.home = o.home; c.reveal = o.reveal;
          c.placed = true;
        }
      });
    }

    if (mode !== 'desktop') {
      if (reshaped || modeChanged) {
        cards.forEach(function (c) { c.home = true; c.placed = false; });
      }
      placeGrid(count, mode);
      return;
    }

    var anchors = ANCHORS.desktop;

    cards.forEach(function (c, i) {
      var a = anchors[i % anchors.length];
      c.hrot = (a[2] || 0) * Math.PI / 180;
      c.hx = safe.left + ((a[0] + 1) / 2) * (safe.right - safe.left);
      c.hy = safe.top + ((a[1] + 1) / 2) * (safe.bottom - safe.top);

      for (var pass = 0; pass < 6; pass += 1) {
        var b = aabb(c);
        c.hx = clamp(c.hx, safe.left + b.hw, safe.right - b.hw);
        c.hy = clamp(c.hy, safe.top + b.hh, safe.bottom - b.hh);

        for (var r = 0; r < reserved.length; r += 1) {
          var q = reserved[r];
          b = aabb(c);
          var ox = Math.min(b.right, q.right) - Math.max(b.left, q.left);
          var oy = Math.min(b.bottom, q.bottom) - Math.max(b.top, q.top);
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) {
            c.hx += (b.cx < (q.left + q.right) / 2 ? -1 : 1) * (ox + 3);
          } else {
            c.hy += (b.cy < (q.top + q.bottom) / 2 ? -1 : 1) * (oy + 3);
          }
        }
      }

      /* a push-out can end outside the safe area; settle it back inside */
      var bb = aabb(c);
      c.hx = clamp(c.hx, safe.left + bb.hw, safe.right - bb.hw);
      c.hy = clamp(c.hy, safe.top + bb.hh, safe.bottom - bb.hh);
      escapeHero(c);

      if (c.home) {
        c.tx = c.hx; c.ty = c.hy; c.trot = c.hrot;
        c.rx = c.hx; c.ry = c.hy;
        c.restRot = c.hrot;
      }

      if (!c.placed) {
        c.x = c.rx; c.y = c.ry; c.rot = c.trot;
        c.placed = true;
      }
    });

  }

  function resizeCanvas() {
    DPR = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    makeMotes();
  }

  /* ------------------------------------------------------------
     pointer + wind
     ------------------------------------------------------------ */
  var pointer = { x: -9999, y: -9999, vx: 0, vy: 0, t: 0 };
  var active = null;
  var K = 90, D = 8.0;
  var KR = 105, DR = 13;

  /* polaroid interaction — mirrors the reference card behaviour:
     hover lifts and tilts toward the cursor; a grab holds a fixed
     tilt; a release carries momentum; the plate magnetises. */
  var HOVER_LIFT = 0.16, HOVER_TILT = 0.32;
  var HOLD_TILT_X = 0.36, HOLD_TILT_Z = -0.2;

  /* ------------------------------------------------------------
     wind — the reference model: a gust sampled from the pointer's
     speed, an impulse per stroke, and a damped sheet that keeps the
     displacement after the air has passed.
     ------------------------------------------------------------ */
  var WIND = {
    enabled: true, strength: 6.26, dragStrength: 0.3, radius: 340,
    minSpeed: 120, maxSpeed: 2600, speedCurve: 1.6, strokePause: 220,
    impulse: 0.2, drift: 1, mass: 0.7, friction: 2.75, spin: 0.5,
    lift: 0.9, tilt: 0.85, tiltX: 0.18, tiltZ: 0.12,
    response: 7, decay: 1.25, variation: 0.76
  };
  var windSample = createWindSample();
  var windState = {
    x: 0, z: 0, amount: 0, pointerX: -9999, pointerY: -9999,
    directionX: 0, directionY: 0, strokeId: 0, active: false
  };
  var windLastInput = performance.now();
  var stage = { open: false, card: null, origin: null };
  var lastBreeze = -1e9;

  function createWindSample(strokeId) {
    return {
      x: 0, y: 0, time: null, vx: 0, vy: 0,
      gustX: 0, gustY: 0, gustTime: null,
      strokeId: strokeId || 0, strokeArmed: true, moveTime: null, dragging: false
    };
  }

  function setWindDragging(sample, dragging, strength) {
    if (dragging && !sample.dragging) {
      var scale = clamp(strength, 0, 1);
      sample.gustX *= scale;
      sample.gustY *= scale;
    }
    sample.dragging = dragging;
  }

  function sampleWindPointer(sample, x, y, time, controls, strengthScale) {
    if (sample.time === null) {
      sample.x = x; sample.y = y; sample.time = time;
      return;
    }
    var seconds = Math.max(0.008, (time - sample.time) / 1000);
    /* low-pass the pointer velocity: raw per-event deltas spike on fast
       flicks and jitter at high pointer rates, which reads as random wind */
    var rawVx = (x - sample.x) / seconds;
    var rawVy = (y - sample.y) / seconds;
    var blend = 1 - Math.exp(-seconds / 0.055);
    sample.vx += (rawVx - sample.vx) * blend;
    sample.vy += (rawVy - sample.vy) * blend;
    var speed = Math.hypot(sample.vx, sample.vy);
    if (speed > 5200) {
      sample.vx *= 5200 / speed;
      sample.vy *= 5200 / speed;
      speed = 5200;
    }
    if (x !== sample.x || y !== sample.y) {
      if (sample.moveTime !== null && time - sample.moveTime >= (controls.strokePause || 220)) {
        sample.strokeArmed = true;
        sample.gustX = 0;
        sample.gustY = 0;
        sample.gustTime = null;
      }
      sample.moveTime = time;
    }
    var speed = Math.hypot(sample.vx, sample.vy);
    var threshold = Math.max(0, controls.minSpeed || 0);
    var range = Math.max(1, controls.maxSpeed - threshold);
    var normalized = Math.min(1, Math.max(0, speed - threshold) / range);
    var incoming = Math.pow(normalized, Math.max(1, controls.speedCurve || 2)) * Math.max(0, Math.min(1, strengthScale === undefined ? 1 : strengthScale));
    if (incoming > 0) {
      if (sample.strokeArmed) {
        sample.strokeId += 1;
        sample.strokeArmed = false;
      }
      var retained = windEnvelope(sample, time, controls.decay, 1);
      var amount = Math.max(incoming, retained);
      sample.gustX = sample.vx / speed * amount;
      sample.gustY = sample.vy / speed * amount;
      sample.gustTime = time;
    }
    sample.x = x;
    sample.y = y;
    sample.time = time;
  }

  function windEnvelope(sample, time, decay, strength) {
    if (sample.gustTime === null) return 0;
    var age = Math.max(0, (time - sample.gustTime) / 1000);
    return Math.hypot(sample.gustX, sample.gustY) * strength * Math.exp(-decay * age);
  }

  function windFalloff(distance, radius) {
    if (radius <= 0 || distance >= radius) return 0;
    var t = Math.max(0, distance / radius);
    return 1 - t * t * (3 - 2 * t);
  }

  function createWindMotion() {
    return { vx: 0, vz: 0, spinVelocity: 0, dx: 0, dz: 0, dyaw: 0, strokeId: 0, exposure: 0 };
  }

  function applyWindStroke(state, strokeId, x, z, torque, amount, controls) {
    if (strokeId <= 0 || amount <= 0) return;
    if (state.strokeId !== strokeId) {
      state.strokeId = strokeId;
      state.exposure = 0;
    }
    var added = Math.max(0, amount - state.exposure);
    state.exposure = Math.max(state.exposure, amount);
    if (added === 0) return;
    var mass = Math.max(0.001, controls.mass || 0.7);
    var impulse = Math.max(0, controls.impulse || 0.08) * added / mass;
    state.vx += x * impulse * (controls.drift || 0.45) * 24;
    state.vz += z * impulse * (controls.drift || 0.45) * 24;
    state.spinVelocity += torque * impulse * (controls.spin || 0.65) * 24;
  }

  function advanceWindMotion(state, forceX, forceZ, torque, delta, controls) {
    var dt = Math.min(0.05, Math.max(0, delta));
    var mass = Math.max(0.001, controls.mass || 0.7);
    var damping = Math.max(0, controls.friction || 2.75) / mass;
    var decay = Math.exp(-damping * dt);
    var velocityTime = damping > 0 ? -Math.expm1(-damping * dt) / damping : dt;
    var accelerationTime = damping > 0 ? (dt - velocityTime) / damping : dt * dt * 0.5;
    var forceGain = (controls.drift || 0.2) * 24 / mass;
    var torqueGain = (controls.spin || 0.2) * 24 / mass;
    var ax = forceX * forceGain;
    var az = forceZ * forceGain;
    var angularAcceleration = torque * torqueGain;
    state.dx = state.vx * velocityTime + ax * accelerationTime;
    state.dz = state.vz * velocityTime + az * accelerationTime;
    state.dyaw = state.spinVelocity * velocityTime + angularAcceleration * accelerationTime;
    state.vx = state.vx * decay + ax * velocityTime;
    state.vz = state.vz * decay + az * velocityTime;
    state.spinVelocity = state.spinVelocity * decay + angularAcceleration * velocityTime;
    if (forceX === 0 && Math.abs(state.vx) < 1e-5) state.vx = 0;
    if (forceZ === 0 && Math.abs(state.vz) < 1e-5) state.vz = 0;
    if (torque === 0 && Math.abs(state.spinVelocity) < 1e-5) state.spinVelocity = 0;
  }

  function stopWindMotion(state) {
    state.vx = 0; state.vz = 0; state.spinVelocity = 0;
    state.dx = 0; state.dz = 0; state.dyaw = 0;
  }

  function settleWind(current, target, delta, response) {
    var next = current + (target - current) * (1 - Math.exp(-response * delta));
    return target === 0 && Math.abs(next) < 1e-5 ? 0 : next;
  }

  function windTiltClearance(width, height, tiltX, tiltZ, yaw, lift) {
    var sx = Math.sin(tiltX), cx = Math.cos(tiltX);
    var sz = Math.sin(tiltZ), cy = Math.cos(yaw), sy = Math.sin(yaw);
    var edgeDrop = Math.abs(cx * sz * cy + sx * sy) * width * 0.5 +
                   Math.abs(cx * sz * sy - sx * cy) * height * 0.5;
    return Math.max(0, edgeDrop - Math.max(0, lift) * cx * Math.cos(tiltZ));
  }

  function clampCard(x, y, c) {
    var hw = c.w / 2, hh = c.h / 2;
    x = clamp(x, safe.left + hw, safe.right - hw);
    y = clamp(y, safe.top + hh, safe.bottom - hh);
    [heroRect].forEach(function (r) {
      if (!r) return;
      var ox = Math.min(x + hw, r.right) - Math.max(x - hw, r.left);
      var oy = Math.min(y + hh, r.bottom) - Math.max(y - hh, r.top);
      if (ox > 0 && oy > 0 && (ox * oy) / (c.w * c.h) > 0.12) {
        var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        if (ox < oy) x += (x < cx ? -1 : 1) * (ox + 2);
        else y += (y < cy ? -1 : 1) * (oy + 2);
        x = clamp(x, safe.left + hw, safe.right - hw);
        y = clamp(y, safe.top + hh, safe.bottom - hh);
      }
    });
    return { x: x, y: y };
  }

  function windBlocked() {
    return reduceMotion.matches || storyOpen || stage.open || document.hidden;
  }

  function resetWind() {
    windSample = createWindSample(windSample.strokeId);
    windState.amount = 0;
    windState.active = false;
    cards.forEach(function (c) { stopWindMotion(c.windMotion); });
  }

  function stepWind(dt, now) {
    windEnergy = 0;
    windPan = 0;
    var active = !windBlocked() && WIND.enabled;
    windState.active = active;
    var amount = active ? windEnvelope(windSample, now, WIND.decay, WIND.strength) : 0;
    if (amount < 1e-4) amount = 0;
    var speed = Math.hypot(windSample.gustX, windSample.gustY);
    var dirX = speed > 0 ? windSample.gustX / speed : 0;
    var dirY = speed > 0 ? windSample.gustY / speed : 0;
    windState.amount = amount;
    windState.pointerX = windSample.x;
    windState.pointerY = windSample.y;
    windState.directionX = dirX;
    windState.directionY = dirY;
    windState.strokeId = windSample.strokeId;
    windState.x = dirX * amount;
    windState.z = dirY * amount;

    var heading = Math.atan2(dirX, dirY);

    cards.forEach(function (c) {
      var motion = c.windMotion;
      var canMove = active && amount > 0 && c.home && !c.drag && !c.locked && !c.flying && !c.settleLift && !c.breeze;

      if (!canMove) {
        stopWindMotion(motion);
        c.windTiltX = settleWind(c.windTiltX, 0, dt, WIND.response);
        c.windTiltZ = settleWind(c.windTiltZ, 0, dt, WIND.response);
        c.windLift = settleWind(c.windLift, 0, dt, WIND.response);
        c.windTwist = settleWind(c.windTwist, 0, dt, WIND.response);
        return;
      }

      var cx = c.x + c.ax;
      var cy = c.y + c.ay;
      var offsetX = cx - windState.pointerX;
      var offsetY = cy - windState.pointerY;
      var distance = Math.hypot(offsetX, offsetY);
      var variation = 1 - WIND.variation * (0.5 + Math.sin(c.i * 2.39996) * 0.5);
      var exposure = 1 - clamp(c.lift + Math.abs(c.bend) / (c.h * 2), 0, 1);
      var mobility = 0.12 + exposure * 0.88;
      var influence = windFalloff(distance, WIND.radius);
      var push = (amount / WIND.strength) * influence * variation;
      var cardRadius = Math.max(1, Math.hypot(c.w, c.h) * 0.25);
      var glancing = clamp((offsetX * dirY - offsetY * dirX) / cardRadius, -1, 1);
      var alignment = Math.sin(2 * (heading - c.rot)) * 0.25;
      var unitTorque = clamp(glancing + alignment, -1, 1);
      var canAdd = windState.strokeId !== motion.strokeId || push > motion.exposure;

      if (canAdd && push > 0) {
        applyWindStroke(motion, windState.strokeId, dirX * mobility, dirY * mobility, unitTorque * mobility, push, WIND);
      }
      advanceWindMotion(motion, 0, 0, 0, dt, WIND);

      if (c.drag) {
        c.windTwist = settleWind(c.windTwist, clamp(motion.spinVelocity * 0.06, -0.12, 0.12), dt, WIND.response);
      } else {
        var dx = motion.dx, dy = motion.dz;
        var windScale = c.w / 0.58;
        if (dx || dy || motion.dyaw) {
          var nx = c.rx + dx * windScale;
          var ny = c.ry + dy * windScale;
          var cl = clampCard(nx, ny, c);
          if (Math.abs(cl.x - nx) > 1e-6) motion.vx = 0;
          if (Math.abs(cl.y - ny) > 1e-6) motion.vz = 0;
          c.rx = cl.x;
          c.ry = cl.y;
          c.x = cl.x;
          c.y = cl.y;
          var dyaw = clamp(motion.dyaw, -0.03, 0.03);
          c.restRot += dyaw;
          c.rot += dyaw;
          c.vx = 0;
          c.vy = 0;
        }

        var travelSpeed = Math.max(0.01, WIND.drift * 24 / WIND.friction);
        var momentumScale = Math.max(travelSpeed, Math.hypot(motion.vx, motion.vz));
        var mx = motion.vx / momentumScale;
        var my = motion.vz / momentumScale;
        var flutter = 0.08 + exposure * 0.92;
        var airborne = Math.hypot(mx, my) * 0.45 * flutter;
        var tipScale = WIND.tilt * flutter;
        c.windTiltX = settleWind(c.windTiltX, my * tipScale, dt, WIND.response);
        c.windTiltZ = settleWind(c.windTiltZ, -mx * tipScale, dt, WIND.response);
        var clearance = windTiltClearance(c.w, c.h, c.windTiltX * WIND.tiltX, c.windTiltZ * WIND.tiltZ, c.rot + c.windTwist, c.lift);
        c.windLift = Math.max(clearance / c.h, settleWind(c.windLift, airborne * WIND.lift, dt, WIND.response));
        c.windTwist = settleWind(c.windTwist, 0, dt, WIND.response);
        windEnergy = Math.max(windEnergy, Math.hypot(motion.vx, motion.vz) * 600);
        windPan = clamp((cx - W * 0.5) / (W * 0.5), -1, 1);
      }
    });
  }

  function toLocal(c, px, py) {
    var dx = px - c.x, dy = py - c.y;
    var co = Math.cos(-c.rot), si = Math.sin(-c.rot);
    return { x: dx * co - dy * si, y: dx * si + dy * co };
  }

  function hit(c, px, py) {
    var p = toLocal(c, px, py);
    return Math.abs(p.x) <= c.w / 2 && Math.abs(p.y) <= c.h / 2;
  }

  function pick(px, py) {
    var order = cards.slice().sort(function (a, b) { return (b.z || 0) - (a.z || 0); });
    for (var i = 0; i < order.length; i += 1) {
      if (order[i].hide) continue;
      if (hit(order[i], px, py)) return order[i];
    }
    return null;
  }

  function bringToFront(c) { c.z = ++zTop; }

  function edgeFade(c) {
    var inside = Math.min(c.x + c.w / 2, W + c.w / 2 - c.x);
    return clamp(inside / (W * 0.12), 0, 1);
  }

  /* a print dissolves as it slides behind the headline, so the type never
     has to compete with it, then re-forms on the far side */
  function clearFade(c, r, gain) {
    if (!r) return 1;
    var ox = Math.min(c.x + c.w / 2, r.right) - Math.max(c.x - c.w / 2, r.left);
    var oy = Math.min(c.y + c.h / 2, r.bottom) - Math.max(c.y - c.h / 2, r.top);
    if (ox <= 0 || oy <= 0) return 1;
    return clamp(1 - (ox * oy) / (c.w * c.h) * gain, 0, 1);
  }

  function heroFade(c) { return clearFade(c, heroRect, 1.6); }

  function buildIndex() {
    if (!indexEl) return;
    indexEl.textContent = '';
    cards.forEach(function (c) {
      var work = WORKS[c.i];
      if (!work) return;
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = work.title + ' \u2014 ' + work.year + '. ' +
        (work.about ? 'About the studio.' : 'Read the project.');
      btn.addEventListener('click', function () { openStage(c); });
      li.appendChild(btn);
      indexEl.appendChild(li);
    });
  }

  function sendHome(c) {
    bringToFront(c);
    c.settleLift = { from: c.lift, to: 0, t: 0, dur: 0.4 };
    c.liftV = 0;
    c.home = true;
    c.flying = false;
    c.free = false;
    c.hide = false;
    c.flyOut = null;
    c.rx = c.hx; c.ry = c.hy;
    c.restRot = c.hrot;
    c.tx = c.hx; c.ty = c.hy; c.trot = c.hrot;
    c.reveal = 1;
    CardBirth.resume(c);
  }

  /* ------------------------------------------------------------
     reading — a click lifts one print out of the field.
     The rest of the shelf clears off the glass, the headline steps
     back, and the print travels to the left of the stage to be read.
     ------------------------------------------------------------ */
  function flyOut(c, delay) {
    var dx = c.x - W / 2, dy = c.y - H / 2;
    var len = Math.hypot(dx, dy) || 1;
    var reach = Math.hypot(W, H) * 0.9;
    c.flyOut = {
      at: performance.now() + delay,
      dur: 620,
      hideAtEnd: true,
      fromX: c.x, fromY: c.y, fromRot: c.rot,
      toX: W / 2 + (dx / len) * reach,
      toY: H / 2 + (dy / len) * reach,
      toRot: c.rot + (dx >= 0 ? 0.55 : -0.55)
    };
    c.drag = false;
    c.locked = false;
    c.breeze = null;
    c.settleLift = null;
  }

  function flyBack(c, delay) {
    c.flyOut = {
      at: performance.now() + delay,
      dur: 760,
      hideAtEnd: false,
      fromX: c.x, fromY: c.y, fromRot: c.rot,
      toX: c.hx, toY: c.hy, toRot: c.hrot
    };
    c.hide = false;
    c.drag = false;
    c.locked = false;
  }

  function openStage(c) {
    if (!c || stage.open) return;

    /* where the print is right now: the plate starts exactly there */
    var origin = {
      x: c.x + (c.ax || 0),
      y: c.y + (c.ay || 0) - (c.stackLift || 0),
      w: c.w, h: c.h,
      rot: c.rot + (c.asway || 0) + (c.windTwist || 0) - (c.windTiltZ || 0) * 0.10
    };

    stage.open = true;
    stage.card = c;
    stage.origin = origin;
    storyOpen = true;

    /* the DOM plate takes over from the canvas print on this frame */
    c.hide = true;
    c.flyOut = null;
    c.breeze = null;
    c.drag = false;
    c.free = false;
    c.home = true;
    c.lift = 0; c.liftV = 0;
    c.vx = 0; c.vy = 0; c.vrot = 0;
    c.x = c.hx; c.y = c.hy; c.rot = c.hrot;
    c.rx = c.hx; c.ry = c.hy; c.restRot = c.hrot;
    CardBirth.freeze(c);

    var n = 0;
    cards.forEach(function (o) {
      if (o === c) return;
      flyOut(o, n * 55);
      n += 1;
    });
    if (n) Sound.shuffle();

    document.documentElement.classList.add('is-reading');
    Story.open(c, origin);
    Sound.story();
    kick();
  }

  /* the plate has landed back on the shelf: the canvas print takes over */
  function closeStage() {
    if (!stage.open) return;
    var c = stage.card;
    stage.open = false;
    stage.origin = null;
    stage.card = null;
    storyOpen = false;
    document.documentElement.classList.remove('is-reading');

    var n = 0;
    cards.forEach(function (o) {
      if (o === c) return;
      if (!o.flyOut && !o.hide) return;
      flyBack(o, n * 45);
      n += 1;
    });

    if (c) {
      c.hide = false;
      c.flyOut = null;
      c.x = c.hx; c.y = c.hy; c.rot = c.hrot;
      c.rx = c.hx; c.ry = c.hy; c.restRot = c.hrot;
      c.vx = 0; c.vy = 0; c.vrot = 0;
      c.lift = 0.8; c.liftV = 0;
      c.settleLift = { from: 0.8, to: 0, t: 0, dur: 0.5 };
      CardBirth.resume(c);
    }
    kick();
  }

  var downX = 0, downY = 0, moved = false, down = false;
  var hoverCard = null, lastTick = 0;

  function onMove(e) {
    var now = performance.now();
    var dt = Math.max(0.008, (now - pointer.t) / 1000);
    var nx = e.clientX, ny = e.clientY;

    if (pointer.t) {
      pointer.vx = clamp((nx - pointer.x) / dt, -3000, 3000);
      pointer.vy = clamp((ny - pointer.y) / dt, -3000, 3000);
    }
    pointer.x = nx; pointer.y = ny; pointer.t = now;

    windLastInput = now;
    if (e.pointerType === 'mouse' && (e.buttons === 0 || (down && e.buttons === 1)) && !windBlocked()) {
      sampleWindPointer(windSample, nx, ny, now, WIND, down ? WIND.dragStrength : 1);
    }

    if (down) {
      if (!moved && Math.abs(nx - downX) + Math.abs(ny - downY) > 5) moved = true;
      kick();
      return;
    }

    var c = pick(nx, ny);
    if (c !== hoverCard) {
      hoverCard = c;
      if (c) {
        var cl = cardLocal(c, nx, ny);
        CardBirth.hover(c, cl.x, cl.y);
      }
      if (c && !down && !stage.open && !storyOpen && e.pointerType !== 'touch' && now - lastTick > 45) {
        lastTick = now;
        Sound.tick();
      }
    }
    var hoverLocal = c ? cardLocal(c, nx, ny) : null;
    cards.forEach(function (card) {
      card.hover = card === c;
      card.tilt = card === c ? clamp((nx - card.x) * 0.0006, -0.075, 0.075) : 0;
      card.lxT = (card === c && hoverLocal) ? clamp(hoverLocal.x / (card.w * 0.5), -1, 1) : 0;
      card.lyT = (card === c && hoverLocal) ? clamp(hoverLocal.y / (card.h * 0.5), -1, 1) : 0;
    });
    kick();
  }

  function onDown(e) {
    windLastInput = performance.now();
    var c = pick(e.clientX, e.clientY);
    if (!c || c.locked) return;
    down = true;
    active = c;
    downX = e.clientX; downY = e.clientY;
    moved = false;
    c.drag = true;
    c.free = true;
    c.flyOut = null;
    c.hide = false;
    bringToFront(c);
    c.grabX = c.x - e.clientX;
    c.grabY = c.y - e.clientY;
    /* the pickup: a small upward pop and a jiggle, as if pinched by a corner */
    c.liftV += 1.7;
    c.vrot += (Math.random() - 0.5) * 1.3;
    canvas.style.cursor = 'grabbing';
    try { if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); } catch (err) {}
    Sound.pickup();
    kick();
  }

  function onUp(e) {
    windLastInput = performance.now();
    if (!down) return;
    down = false;
    var c = active;
    active = null;
    canvas.style.cursor = 'default';
    if (canvas.hasPointerCapture && e && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    if (!c) return;

    c.drag = false;

    /* a click, not a drag: read the print */
    if (!moved) {
      openStage(c);
      return;
    }

    /* otherwise it keeps the hand's momentum, then settles where it lands */
    c.x = clamp(c.x, safe.left + c.w / 2, safe.right - c.w / 2);
    c.y = clamp(c.y, safe.top + c.h / 2, safe.bottom - c.h / 2);

    /* the headline is a DOM layer over the canvas, so a sheet dropped under
       it would vanish and stop responding. Nudge it to the nearer clear
       side of the hero and settle it there, in place. */
    var dropped = cardRectOf(c);
    var nudged = false;
    if (heroRect && dropped.right > heroRect.left && dropped.left < heroRect.right &&
        dropped.bottom > heroRect.top && dropped.top < heroRect.bottom) {
      var upY = heroRect.top - (dropped.bottom - c.y) - 6;
      var downY = heroRect.bottom + (c.y - dropped.top) + 6;
      var upOk = upY - (c.y - dropped.top) >= safe.top;
      var downOk = downY + (dropped.bottom - c.y) <= safe.bottom;
      if (downOk && (!upOk || Math.abs(downY - c.y) <= Math.abs(upY - c.y))) c.y = downY;
      else if (upOk) c.y = upY;
      if (upOk || downOk) {
        c.y = clamp(c.y, safe.top + c.h / 2, safe.bottom - c.h / 2);
        nudged = true;
      }
    }

    c.vx = clamp(c.vx, -2000, 2000);
    c.vy = clamp(c.vy, -2000, 2000);
    if (nudged) { c.vx *= 0.25; c.vy = 0; }
    c.rx = clamp(c.x + c.vx * 0.14, safe.left + c.w / 2, safe.right - c.w / 2);
    c.ry = clamp(c.y + c.vy * 0.14, safe.top + c.h / 2, safe.bottom - c.h / 2);
    c.restRot = c.rot + clamp(c.vrot * 0.05, -0.08, 0.08);
    c.vrot = clamp(c.vrot, -5, 5);
    c.settleLift = { from: c.lift, to: 0, t: 0, dur: 0.4 };
    c.liftV = 0;
    c.free = true;
    Sound.drop();
    kick();
  }

  function onLeave() {
    hoverCard = null;
    resetWind();
    pointer.vx = 0; pointer.vy = 0;
    if (!down) {                /* a held card must not be thrown off-screen */
      pointer.x = -9999; pointer.y = -9999;
      pointer.t = 0;            /* no gust when the cursor re-enters */
    }
    kick();
  }

  /* ------------------------------------------------------------
     simulate
     ------------------------------------------------------------ */
  var windEnergy = 0;
  var windPan = 0;

  /* ------------------------------------------------------------
     paper physics

     Each print is a sheet lying on the floor of the tube. Moving the
     cursor moves air over it, a grab lifts it off the surface, and a drop
     lets gravity take it back down with a bounce. Nothing scrolls on its
     own: a sheet stays exactly where it was put.
     ------------------------------------------------------------ */
  var storyOpen = false;

  var frameNow = 0;
  var calmNow = false;

  function simulate(dt, now) {
    frameNow = now;
    stepBreeze(dt, now);
    var decay = Math.exp(-11 * dt);
    pointer.vx *= decay;
    pointer.vy *= decay;

    var calm = reduceMotion.matches;
    calmNow = calm;
    stepWind(dt, now);

    cards.forEach(function (c) {
      if (c.flyOut) {
        var fo = c.flyOut;
        var fu = clamp((now - fo.at) / fo.dur, 0, 1);
        var fe = 1 - Math.pow(1 - fu, 3);
        c.x = fo.fromX + (fo.toX - fo.fromX) * fe;
        c.y = fo.fromY + (fo.toY - fo.fromY) * fe;
        c.rot = fo.fromRot + (fo.toRot - fo.fromRot) * fe;
        c.vx = 0; c.vy = 0; c.vrot = 0;
        if (fu >= 1) {
          c.rx = fo.toX; c.ry = fo.toY; c.restRot = fo.toRot;
          if (fo.hideAtEnd) c.hide = true;
          c.flyOut = null;
        }
        return;
      }

      if (c.breeze) {
        var b = c.breeze;
        b.t += dt;
        var bu = clamp((b.t - b.delay) / b.dur, 0, 1);
        var be = thomasEase(bu);
        var bdx = b.toX - b.fromX, bdy = b.toY - b.fromY;
        var blen = Math.hypot(bdx, bdy) || 1;
        var barc = Math.sin(Math.PI * bu) * b.curve;
        c.rx = b.fromX + bdx * be - (bdy / blen) * barc;
        c.ry = b.fromY + bdy * be + (bdx / blen) * barc;
        c.x = c.rx;
        c.y = c.ry;
        c.vx = 0;
        c.vy = 0;
        if (bu >= 1) {
          c.rx = b.toX;
          c.ry = b.toY;
          c.x = c.rx;
          c.y = c.ry;
          c.breeze = null;
        }
      }

      if (c.drag) {
        /* held by the cursor: it follows with a little weight, so the hand
           leads the paper rather than the paper snapping to the hand */
        var tx = pointer.x + c.grabX;
        var ty = pointer.y + c.grabY;

        var f = 1 - Math.exp(-17 * dt);
        var nx = c.x + (tx - c.x) * f;
        var ny = c.y + (ty - c.y) * f;
        nx = clamp(nx, safe.left + c.w / 2, safe.right - c.w / 2);
        ny = clamp(ny, safe.top + c.h / 2, safe.bottom - c.h / 2);
        c.vx = (nx - c.x) / Math.max(dt, 0.001);
        c.vy = (ny - c.y) / Math.max(dt, 0.001);
        c.x = nx;
        c.y = ny;
      } else {
        /* on the floor: it sits where the air left it */
        c.vx += (c.rx - c.x) * K * dt;
        c.vy += (c.ry - c.y) * K * dt;
        c.vx *= Math.exp(-D * dt);
        c.vy *= Math.exp(-D * dt);
        c.x += c.vx * dt;
        c.y += c.vy * dt;

        /* never let a sheet slide under the bezel */
        c.x = clamp(c.x, safe.left + c.w / 2, safe.right - c.w / 2);
        c.y = clamp(c.y, safe.top + c.h * 0.5, safe.bottom - c.h * 0.5);

        if (Math.abs(c.rx - c.x) < 1.2 && Math.abs(c.ry - c.y) < 1.2 &&
            Math.abs(c.vx) < 12 && Math.abs(c.vy) < 12) {
          c.x = c.rx; c.y = c.ry; c.vx = 0; c.vy = 0;
        }
      }

      if (c.reveal < 1) c.reveal = Math.min(1, c.reveal + dt / 0.9);

      /* rotation: the hand tips a held sheet, the floor settles a dropped one */
      var rotTarget = c.drag ? c.restRot + clamp(c.vx * 0.00018, -0.12, 0.12)
                    : (c.hover && c.home) ? c.restRot + c.tilt
                    : c.restRot;
      c.vrot += (rotTarget - c.rot) * KR * dt;
      c.vrot *= Math.exp(-DR * dt);
      c.rot += c.vrot * dt;
      if (Math.abs(rotTarget - c.rot) < 0.0015 && Math.abs(c.vrot) < 0.02) {
        c.rot = rotTarget; c.vrot = 0;
      }

      /* elevation: the hand lifts it; letting go settles it back in 0.4s */
      if (c.drag) {
        c.liftV += (1.15 - c.lift) * 260 * dt;
        c.liftV *= Math.exp(-18 * dt);
        c.lift += c.liftV * dt;
        if (c.lift > 1.4) { c.lift = 1.4; if (c.liftV > 0) c.liftV = 0; }
        c.settleLift = null;
      } else if (c.settleLift) {
        var sl = c.settleLift;
        sl.t += dt;
        var k = clamp(sl.t / sl.dur, 0, 1);
        c.lift = sl.from + (sl.to - sl.from) * thomasEase(k);
        c.liftV = 0;
        if (k >= 1) { c.lift = sl.to; c.settleLift = null; }
      } else {
        var hoverLift = (c.hover && c.home && !calm) ? HOVER_LIFT : 0;
        c.lift += (hoverLift - c.lift) * (1 - Math.exp(-12 * dt));
        c.liftV = 0;
      }

      /* paper flex: the near edge lags the sheet's motion */
      var windVx = c.windMotion.vx * (c.w / 0.58);
      var windVy = c.windMotion.vz * (c.w / 0.58);
      var bendTarget = clamp(-(c.vy + windVy) * 0.045 - c.liftV * 2.0, -c.h * 0.085, c.h * 0.085);
      c.bendV += ((bendTarget - c.bend) * 170 - c.bendV * 15) * dt;
      c.bend += c.bendV * dt;
      if (Math.abs(c.bend) < 0.05 && Math.abs(c.bendV) < 0.05) { c.bend = 0; c.bendV = 0; }
      var bendXTarget = clamp(-(c.vx + windVx) * 0.03, -c.w * 0.055, c.w * 0.055);
      c.bendXV += ((bendXTarget - c.bendX) * 150 - c.bendXV * 13) * dt;
      c.bendX += c.bendXV * dt;
      if (Math.abs(c.bendX) < 0.05 && Math.abs(c.bendXV) < 0.05) { c.bendX = 0; c.bendXV = 0; }

      var lean = 1 - Math.exp(-10 * dt);
      c.lx += (c.lxT - c.lx) * lean;
      c.ly += (c.lyT - c.ly) * lean;

      var yawT, pitchT;
      if (c.drag) {
        yawT = HOLD_TILT_Z + clamp(c.vx * 0.00020, -0.12, 0.12);
        pitchT = HOLD_TILT_X + clamp(c.vy * 0.00014, -0.08, 0.08);
      } else if (c.hover && c.home) {
        yawT = c.yaw0 + c.lx * HOVER_TILT;
        pitchT = c.pitch0 - c.ly * HOVER_TILT;
      } else if (calm) {
        yawT = c.yaw0;
        pitchT = c.pitch0;
      } else {
        yawT = c.yaw0 + c.windTiltZ * WIND.tiltZ + Math.sin(now * 0.00043 + c.i * 1.9) * 0.02;
        pitchT = c.pitch0 + c.windTiltX * WIND.tiltX;
      }
      var poseEase = 1 - Math.exp(-10 * dt);
      c.yaw += (yawT - c.yaw) * poseEase;
      c.pitch += (pitchT - c.pitch) * poseEase;

      /* a sheet at rest is still: the floor does not breathe */
      c.ax = 0; c.ay = 0; c.asway = 0;
    });

    computeStack();
    stepMotes(dt, now);
  }

  function cardRectOf(c) {
    var co = Math.abs(Math.cos(c.rot)), si = Math.abs(Math.sin(c.rot));
    var hw = (c.w * co + c.h * si) / 2;
    var hh = (c.w * si + c.h * co) / 2;
    return { left: c.x - hw, right: c.x + hw, top: c.y - hh, bottom: c.y + hh };
  }

  function cardLocal(c, x, y) {
    var dx = x - c.x, dy = y - c.y;
    var co = Math.cos(-c.rot), si = Math.sin(-c.rot);
    return { x: dx * co - dy * si, y: dx * si + dy * co };
  }

  /* a sheet dropped across another rests on it: rank decides who is on
     top, and each sheet above gets a small visual lift and a stronger
     shadow, so the pile reads as a pile. */
  function computeStack() {
    var list = cards.filter(function (c) {
      return c.home && !c.drag && !c.flying && !c.locked;
    });
    list.sort(function (a, b) { return (a.z || 0) - (b.z || 0); });
    list.forEach(function (c) { c.stackLift = 0; });
    for (var i = 0; i < list.length; i += 1) {
      var a = cardRectOf(list[i]);
      for (var j = i + 1; j < list.length; j += 1) {
        var b = cardRectOf(list[j]);
        var ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        var oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) {
          list[j].stackLift = Math.max(list[j].stackLift, list[i].stackLift + 3.5);
        }
      }
    }
    list.forEach(function (c) { c.stackLift = Math.min(c.stackLift, 14); });
  }

  /* ------------------------------------------------------------
     returning breeze + well hint — the page tidies itself
     ------------------------------------------------------------ */
  function stepBreeze(dt, now) {
    /* the drift is an ambient desktop touch; on phones/tablets the shelf is a
       deliberate grid, so nothing should wander off on its own */
    if (lastMode !== 'desktop') return;
    if (reduceMotion.matches || storyOpen || stage.open || down || document.hidden) return;
    if (now - windLastInput < 5000) return;
    if (now - lastBreeze < 18000) return;
    lastBreeze = now;

    var selected = [];
    cards.forEach(function (c) {
      if (!c.home || c.free || c.drag || c.locked || c.breeze || c.settleLift || c.flying) return;
      var r = cardRectOf(c);
      var edge = Math.min(c.x - safe.left, safe.right - c.x, c.y - safe.top, safe.bottom - c.y);
      var hidden = false;
      if (heroRect) {
        var hx = Math.min(r.right, heroRect.right) - Math.max(r.left, heroRect.left);
        var hy = Math.min(r.bottom, heroRect.bottom) - Math.max(r.top, heroRect.top);
        if (hx > 2 && hy > 2) hidden = true;
      }
      if (edge < c.w * 0.8 || hidden) selected.push(c);
    });
    if (!selected.length) return;

    selected.sort(function (a, b) { return a.x - b.x; });
    selected = selected.slice(0, 2);
    var launched = 0;

    selected.forEach(function (c, i) {
      var target = null;
      for (var tries = 0; tries < 28 && !target; tries += 1) {
        var tx = safe.left + c.w / 2 + Math.random() * (safe.right - safe.left - c.w);
        var ty = safe.top + c.h / 2 + Math.random() * (safe.bottom - safe.top - c.h);
        var rr = { left: tx - c.w / 2, right: tx + c.w / 2, top: ty - c.h / 2, bottom: ty + c.h / 2 };
        var ok = true;
        if (heroRect) {
          var hx = Math.min(rr.right, heroRect.right) - Math.max(rr.left, heroRect.left);
          var hy = Math.min(rr.bottom, heroRect.bottom) - Math.max(rr.top, heroRect.top);
          if (hx > -4 && hy > -4) ok = false;
        }
        cards.forEach(function (o) {
          if (o === c || o.hide) return;
          var oq = cardRectOf(o);
          var ox = Math.min(rr.right, oq.right) - Math.max(rr.left, oq.left);
          var oy = Math.min(rr.bottom, oq.bottom) - Math.max(rr.top, oq.top);
          if (ox > 4 && oy > 4) ok = false;
        });
        if (ok) target = { x: tx, y: ty };
      }
      if (!target) return;
      var dx = target.x - c.rx, dy = target.y - c.ry;
      var dist = Math.hypot(dx, dy);
      if (dist < 8) return;
      c.breeze = {
        fromX: c.rx, fromY: c.ry, toX: target.x, toY: target.y,
        t: 0, dur: 1.8, delay: launched * 0.18,
        curve: (Math.random() < 0.5 ? -1 : 1) * Math.min(c.w * 0.25, dist * 0.14)
      };
      launched += 1;
    });

    if (launched) Sound.breeze();
  }

  /* ------------------------------------------------------------
     dust — specks suspended in the tube, lit and drifting
     ------------------------------------------------------------ */
  var motes = [];

  function makeMotes() {
    motes = [];
    var n = Math.round(clamp((W * H) / 24000, 34, 120));
    for (var i = 0; i < n; i += 1) {
      var z = 0.3 + Math.random() * 0.7;
      motes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        z: z,
        r: 0.6 + z * 1.7,
        a: 0.03 + Math.random() * 0.20,
        ph: Math.random() * Math.PI * 2,
        sp: 5 + Math.random() * 22,
        vx: 0, vy: 0
      });
    }
  }

  function stepMotes(dt, now) {
    if (reduceMotion.matches) return;
    var damp = Math.exp(-2.4 * dt);
    for (var i = 0; i < motes.length; i += 1) {
      var m = motes[i];
      var dx = m.x - pointer.x;
      var dy = m.y - pointer.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 300) {
        var f = 1 - d / 300;
        m.vx += pointer.vx * f * f * 0.22 * m.z * dt;
        m.vy += pointer.vy * f * f * 0.22 * m.z * dt;
      }
      m.vx *= damp;
      m.vy *= damp;
      m.x += m.vx * dt + Math.sin(now * 0.0004 + m.ph) * 7 * dt * m.z;
      m.y += m.vy * dt - m.sp * m.z * dt;
      if (m.y < -14) { m.y = H + 14; m.x = Math.random() * W; m.vx = 0; m.vy = 0; }
      if (m.x < -14) m.x = W + 14;
      else if (m.x > W + 14) m.x = -14;
    }
  }

  var MOTE_STEPS = 48, MOTE_MAX = 0.24, MOTE_COLS = [];
  for (var mi = 0; mi < MOTE_STEPS + 1; mi += 1) {
    MOTE_COLS.push('rgba(246,240,230,' + ((mi / MOTE_STEPS) * MOTE_MAX).toFixed(3) + ')');
  }

  function drawMotes(now) {
    for (var i = 0; i < motes.length; i += 1) {
      var m = motes[i];
      var tw = 0.55 + 0.45 * Math.sin(now * 0.0009 * (0.5 + m.z) + m.ph);
      var step = Math.round((m.a * tw / MOTE_MAX) * MOTE_STEPS);
      ctx.fillStyle = MOTE_COLS[step < 0 ? 0 : step > MOTE_STEPS ? MOTE_STEPS : step];
      ctx.fillRect(m.x, m.y, m.r, m.r);
    }
  }

  /* ------------------------------------------------------------
     draw
     ------------------------------------------------------------ */
  /* ------------------------------------------------------------
     the print as a sheet in space

     His cards are planes under a perspective camera with a shadow map
     and a clearcoat material. This is the 2D equivalent: the sheet is a
     projected quad, it casts its own silhouette, and the gloss moves
     with the turn.
     ------------------------------------------------------------ */
  var FOCAL = 1600, CAM = 1600;

  /* soft silhouette, built once — a cast shadow is the shape of the thing */
  function softRect(cw, ch, softness) {
    var pad = Math.ceil(softness * 2.2);
    var w = cw + pad * 2, h = ch + pad * 2;
    var k = Math.max(3, Math.round(softness * 0.75));

    var small = document.createElement('canvas');
    small.width = Math.max(4, Math.round(w / k));
    small.height = Math.max(4, Math.round(h / k));
    var sg = small.getContext('2d');
    sg.fillStyle = '#000';
    sg.fillRect(pad / k, pad / k, cw / k, ch / k);

    var mid = document.createElement('canvas');
    mid.width = Math.max(8, Math.round(w / 2));
    mid.height = Math.max(8, Math.round(h / 2));
    var mg = mid.getContext('2d');
    mg.imageSmoothingEnabled = true;
    mg.imageSmoothingQuality = 'high';
    mg.drawImage(small, 0, 0, mid.width, mid.height);

    var cv = document.createElement('canvas');
    cv.width = Math.round(w * 2);
    cv.height = Math.round(h * 2);
    var g = cv.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.scale(2, 2);
    g.drawImage(mid, 0, 0, w, h);
    return cv;
  }

  /* one point on the sheet, projected. Local units are unscaled;
     the sheet's scale is applied here. */
  function cardPoint(c, cx, cy, rot, s, lx, ly) {
    var x = lx * s, y = ly * s;
    var cyaw = Math.cos(c.yaw), syaw = Math.sin(c.yaw);
    var cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    var cr = Math.cos(rot), sr = Math.sin(rot);
    var x1 = x * cyaw;
    var z1 = -x * syaw;
    var y2 = y * cp - z1 * sp;
    var z2 = y * sp + z1 * cp;
    var k = FOCAL / (CAM + z2);
    var px = x1 * k, py = y2 * k;
    return [cx + px * cr - py * sr, cy + px * sr + py * cr];
  }

  /* four corners of the sheet, projected. The near edge carries the
     paper's flex; the far edge carries a quarter of it. */
  function cardQuad(c, cx, cy, rot, s) {
    var hw = c.w / 2, hh = c.h / 2;
    var b = c.bend || 0, bx = c.bendX || 0;
    return [
      cardPoint(c, cx, cy, rot, s, -hw + bx * 0.25, -hh + b * 0.25),
      cardPoint(c, cx, cy, rot, s,  hw + bx * 0.25, -hh + b * 0.25),
      cardPoint(c, cx, cy, rot, s,  hw + bx,        hh + b),
      cardPoint(c, cx, cy, rot, s, -hw + bx,        hh + b)
    ];
  }

  function pathQuad(q) {
    ctx.beginPath();
    ctx.moveTo(q[0][0], q[0][1]);
    ctx.lineTo(q[1][0], q[1][1]);
    ctx.lineTo(q[2][0], q[2][1]);
    ctx.lineTo(q[3][0], q[3][1]);
    ctx.closePath();
  }

  /* affine map taking a source triangle onto a destination triangle */
  function triMap(g, sx0, sy0, sx1, sy1, sx2, sy2, u0, u1, u2) {
    var den = (sx1 - sx2) * (sy0 - sy2) - (sx0 - sx2) * (sy1 - sy2);
    if (!den) return false;
    var a = ((u1[0] - u2[0]) * (sy0 - sy2) - (u0[0] - u2[0]) * (sy1 - sy2)) / den;
    var cc = ((u0[0] - u2[0]) * (sx1 - sx2) - (u1[0] - u2[0]) * (sx0 - sx2)) / den;
    var b = ((u1[1] - u2[1]) * (sy0 - sy2) - (u0[1] - u2[1]) * (sy1 - sy2)) / den;
    var d = ((u0[1] - u2[1]) * (sx1 - sx2) - (u1[1] - u2[1]) * (sx0 - sx2)) / den;
    g.transform(a, b, cc, d, u0[0] - a * sx0 - cc * sy0, u0[1] - b * sx0 - d * sy0);
    return true;
  }

  /* a projective warp, done as two affine halves. The first half is clipped
     to the whole sheet so the diagonal can never show a hairline */
  function warpQuad(img, q) {
    var w = img.width, h = img.height;

    ctx.save();
    pathQuad(q);
    ctx.clip();
    if (triMap(ctx, 0, 0, w, 0, 0, h, q[0], q[1], q[3])) ctx.drawImage(img, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(q[1][0], q[1][1]);
    ctx.lineTo(q[2][0], q[2][1]);
    ctx.lineTo(q[3][0], q[3][1]);
    ctx.closePath();
    ctx.clip();
    if (triMap(ctx, w, 0, w, h, 0, h, q[1], q[2], q[3])) ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  function warpStrip(img, q, u0, u1) {
    var w = img.width, h = img.height;
    var s0 = u0 * w, s1 = u1 * w;

    ctx.save();
    pathQuad(q);
    ctx.clip();
    if (triMap(ctx, s0, 0, s1, 0, s0, h, q[0], q[1], q[3])) ctx.drawImage(img, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(q[1][0], q[1][1]);
    ctx.lineTo(q[2][0], q[2][1]);
    ctx.lineTo(q[3][0], q[3][1]);
    ctx.closePath();
    ctx.clip();
    if (triMap(ctx, s1, 0, s1, h, s0, h, q[1], q[2], q[3])) ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  /* A flat sheet is one quad. A moving sheet is six vertical strips whose
     near edge follows a sine, so the paper bends instead of moving as a
     rigid card. */
  function drawCardSurface(c, cx, cy, rot, s) {
    var bend = c.bend || 0, bendX = c.bendX || 0;
    if (Math.abs(bend) < 0.8 && Math.abs(bendX) < 0.8) {
      if (Math.abs(c.yaw) < 0.085 && Math.abs(c.pitch) < 0.085) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(s, s);
        ctx.drawImage(c.tex || c.canvas, -c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      } else {
        warpQuad(c.tex || c.canvas, cardQuad(c, cx, cy, rot, s));
      }
      return;
    }

    var N = 12;
    var hw = c.w / 2, hh = c.h / 2;
    /* each strip overlaps its neighbour by a couple of pixels so the clip
       edge of one is painted over by the next; without this the anti-aliased
       clip seams read as cut lines across a flexing print */
    var overlap = 6;
    for (var i = 0; i < N; i += 1) {
      var um = (i + 0.5) / N;
      var b = bend * Math.sin(Math.PI * um);
      var bx = bendX * Math.sin(Math.PI * um);
      var lx0 = -hw + (i / N) * c.w - (i > 0 ? overlap : 0);
      var lx1 = -hw + ((i + 1) / N) * c.w + (i < N - 1 ? overlap : 0);
      var u0 = Math.max(0, (lx0 + hw) / c.w);
      var u1 = Math.min(1, (lx1 + hw) / c.w);
      var q = [
        cardPoint(c, cx, cy, rot, s, lx0 + bx * 0.25, -hh + b * 0.25),
        cardPoint(c, cx, cy, rot, s, lx1 + bx * 0.25, -hh + b * 0.25),
        cardPoint(c, cx, cy, rot, s, lx1 + bx, hh + b),
        cardPoint(c, cx, cy, rot, s, lx0 + bx, hh + b)
      ];
      warpStrip(c.tex || c.canvas, q, u0, u1);
    }
  }

  function expandQuad(q, fx, fy, cx, cy) {
    return q.map(function (p) {
      return [cx + (p[0] - cx) * fx, cy + (p[1] - cy) * fy];
    });
  }

  function drawCastShadow(c, liftN, rot, cx, cy, s) {
    var baseA = ctx.globalAlpha;
    var bs = c.birthPaper === undefined ? 1 : c.birthPaper;
    var off = 3 + liftN * 52;
    var ox = off * 0.55, oy = off * 0.95;
    var wide = clamp(liftN + Math.abs(c.bend || 0) / (c.h * 1.4), 0, 1);
    var q = cardQuad(c, cx + ox, cy + oy, rot, s * (1 + wide * 0.02));

    if (wide > 0.02) {
      var qc = expandQuad(q, (c.shadowCast.width / 2) / c.w, (c.shadowCast.height / 2) / c.h, cx + ox, cy + oy);
      ctx.globalAlpha = baseA * bs * wide * 0.30;
      warpQuad(c.shadowCast, qc);
    }

    var qs = expandQuad(q, (c.shadowSoft.width / 2) / c.w, (c.shadowSoft.height / 2) / c.h, cx + ox, cy + oy);
    ctx.globalAlpha = baseA * bs * 0.48 * (1 - wide * 0.55);
    warpQuad(c.shadowSoft, qs);
    ctx.globalAlpha = baseA;
  }

  function drawCard(c) {
    if (c.hide) return;
    var lifted = c.drag || c.lift > 0.18 || c.windLift > 0.12;
    var fade = c.home && !c.free && !lifted ? Math.min(edgeFade(c), heroFade(c)) : 1;
    /* a home print stays readable even when it overlaps the headline */
    if (fade < 1) fade = Math.max(fade, 0.26);
    if (fade < 1) ctx.globalAlpha = fade;

    var stack = c.stackLift || 0;
    var liftN = clamp(c.lift + (c.windLift || 0) + stack / c.h, 0, 1.2);
    var s = 1 + liftN * 0.075;
    var rot = c.rot + (c.asway || 0) + (c.windTwist || 0) - (c.windTiltZ || 0) * 0.10;
    var cx = c.x + (c.ax || 0);
    var cy = c.y + (c.ay || 0) - stack;
    var shadowY = c.y + (c.ay || 0);

    drawCastShadow(c, liftN, rot, cx, shadowY, s);

    drawCardSurface(c, cx, cy, rot, s);
    var q = cardQuad(c, cx, cy, rot, s);

    /* everything that lies on the sheet shares a single clip */
    var turn = clamp(Math.abs(c.yaw) * 3.4 + liftN * 0.55, 0, 1);
    var paperA = c.birthPaper === undefined ? 1 : c.birthPaper;
    var revealing = c.reveal < 1;
    if (turn > 0.02 || !calmNow || revealing) {
      ctx.save();
      pathQuad(q);
      ctx.clip();

      /* clearcoat: the edge turning away catches the tube, the other falls
         into shade */
      if (turn > 0.02 && paperA > 0.02) {
        var dir = c.yaw >= 0 ? 1 : -1;
        var gl = ctx.createLinearGradient(
          cx - c.w * 0.62 * dir, cy - c.h * 0.62,
          cx + c.w * 0.62 * dir, cy + c.h * 0.62
        );
        gl.addColorStop(0, 'rgba(255,250,240,' + (0.13 * turn * paperA).toFixed(3) + ')');
        gl.addColorStop(0.40, 'rgba(255,250,240,' + (0.03 * turn * paperA).toFixed(3) + ')');
        gl.addColorStop(0.62, 'rgba(0,0,0,' + (0.04 * turn * paperA).toFixed(3) + ')');
        gl.addColorStop(1, 'rgba(0,0,0,' + (0.18 * turn * paperA).toFixed(3) + ')');
        ctx.fillStyle = gl;
        ctx.fillRect(cx - c.w, cy - c.h, c.w * 2, c.h * 2);
      }

      /* a slow rake of tube light travels across the gloss */
      if (!calmNow && paperA > 0.02) {
        var sweep = ((frameNow * 0.00006 + c.i * 0.17) % 1 + 1) % 1;
        var bx = cx - c.w * 0.7 + sweep * c.w * 1.4;
        var rake = ctx.createLinearGradient(bx - c.w * 0.30, cy - c.h * 0.5, bx + c.w * 0.30, cy + c.h * 0.5);
        rake.addColorStop(0, 'rgba(255,250,240,0)');
        rake.addColorStop(0.5, 'rgba(255,250,240,' + (0.055 * paperA).toFixed(3) + ')');
        rake.addColorStop(1, 'rgba(255,250,240,0)');
        ctx.fillStyle = rake;
        ctx.fillRect(cx - c.w, cy - c.h, c.w * 2, c.h * 2);
      }

      /* reveal — a scan line develops the print as it lands */
      if (revealing) {
        var bandY = cy - c.h / 2 + c.reveal * c.h;
        ctx.fillStyle = 'rgba(6,5,4,0.84)';
        ctx.fillRect(cx - c.w, bandY, c.w * 2, c.h);
        var bg = ctx.createLinearGradient(0, bandY - c.h * 0.14, 0, bandY + c.h * 0.02);
        bg.addColorStop(0, 'rgba(255,250,240,0)');
        bg.addColorStop(0.72, 'rgba(255,250,240,0.30)');
        bg.addColorStop(1, 'rgba(255,250,240,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(cx - c.w, bandY - c.h * 0.14, c.w * 2, c.h * 0.16);
      }

      ctx.restore();
    }

    /* the cut edge of the paper, catching the light */
    ctx.save();
    ctx.strokeStyle = 'rgba(255,250,240,' + ((0.06 + liftN * 0.16) * paperA).toFixed(3) + ')';
    ctx.lineWidth = 1;
    pathQuad(q);
    ctx.stroke();
    ctx.restore();

    if (fade < 1) ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------
     card birth — a print shop on the shelf.
     Agents (ink dabs with trails) arrive, align to the crop marks,
     stamp the halftone in patches, the press fuses it to the print,
     and the print is handled. The human is the loupe: hovering
     erases the print from the pointer and the shop rebuilds it.
     ------------------------------------------------------------ */
  var CardBirth = (function () {
    var ARRIVE = 1.2, ALIGN = 0.75, STAMP = 1.1, PRESS = 0.7;
    var HOLD_MIN = 8, HOLD_MAX = 12;
    var DISSOLVE = 0.55;
    var COLS = 10, ROWS = 8, LINES = 3;
    var active = null;
    var sprites = null;

    function lean() {
      return calmNow || document.documentElement.classList.contains('is-lean');
    }

    function smooth(x) {
      x = clamp(x, 0, 1);
      return x * x * (3 - 2 * x);
    }

    function paper(g, w, h) {
      g.fillStyle = '#e9e4da';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(0,0,0,0.10)';
      g.lineWidth = 1;
      g.strokeRect(0.5, 0.5, w - 1, h - 1);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(0, h - 1.2, w, 1.2);
    }

    function geom(c) {
      var w = c.w, h = c.h;
      var pad = w * 0.055;
      return {
        w: w, h: h, pad: pad,
        pw: w - pad * 2,
        ph: h - pad - w * 0.215,
        capY: h - w * 0.105,
        m: Math.max(4, w * 0.045)
      };
    }

    function makeSprite(rgb) {
      var s = document.createElement('canvas');
      s.width = s.height = 32;
      var g = s.getContext('2d');
      var grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(' + rgb + ',1)');
      grd.addColorStop(0.42, 'rgba(' + rgb + ',0.62)');
      grd.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 32, 32);
      return s;
    }

    function spriteSet() {
      if (!sprites) sprites = { ink: makeSprite('24,20,16') };
      return sprites;
    }

    function buildField(c) {
      var G = geom(c);
      var sw = 84, sh = 102;
      var tmp = document.createElement('canvas');
      tmp.width = sw; tmp.height = sh;
      var tg = tmp.getContext('2d');
      tg.drawImage(c.canvas, 0, 0, sw, sh);
      var data = tg.getImageData(0, 0, sw, sh).data;
      var cell = Math.max(2.6, G.w / 42);
      var cols = Math.ceil(G.w / cell), rows = Math.ceil(G.h / cell);
      var pw = G.w / COLS, ph = G.h / ROWS, lh = ph / LINES;
      var dots = [];
      for (var y = 0; y < rows; y += 1) {
        for (var x = 0; x < cols; x += 1) {
          var sx = Math.min(sw - 1, Math.floor((x + 0.5) / cols * sw));
          var sy = Math.min(sh - 1, Math.floor((y + 0.5) / rows * sh));
          var k = (sy * sw + sx) * 4;
          var lum = (data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114) / 255;
          if (lum > 0.80) continue;
          var hx = x * cell + cell / 2, hy = y * cell + cell / 2;
          var pi = Math.min(COLS - 1, Math.floor(hx / pw));
          var pj = Math.min(ROWS - 1, Math.floor(hy / ph));
          var li = Math.max(0, Math.min(LINES - 1, Math.floor((hy - pj * ph) / lh)));
          var f = Math.max(0, Math.min(1, (hx - pi * pw) / pw));
          dots.push({
            hx: hx, hy: hy,
            r: 0.5 + (1 - lum) * 1.0,
            pi: pi, pj: pj,
            u0: (li + (li % 2 ? 1 - f : f)) / LINES,
            dep: 0, dist: 0, lift: 0
          });
        }
      }
      return { G: G, dots: dots, cell: cell, cols: cols, rows: rows, pw: pw, ph: ph, lh: lh };
    }

    function buildAgents(c, f) {
      var G = f.G, agents = [];
      for (var pj = 0; pj < ROWS; pj += 1) {
        for (var pi = 0; pi < COLS; pi += 1) {
          var x0 = pi * f.pw, y0 = pj * f.ph;
          var cxp = x0 + f.pw / 2, cyp = y0 + f.ph / 2;
          var dl = cxp, dr = G.w - cxp, dtp = cyp, db = G.h - cyp;
          var m = Math.min(dl, dr, dtp, db);
          var sx, sy, cx, cy;
          if (m === dl) { sx = -26 - Math.random() * 34; sy = cyp + (Math.random() - 0.5) * 26; cx = x0 - 14; cy = cyp; }
          else if (m === dr) { sx = G.w + 26 + Math.random() * 34; sy = cyp + (Math.random() - 0.5) * 26; cx = x0 + f.pw + 14; cy = cyp; }
          else if (m === dtp) { sx = cxp + (Math.random() - 0.5) * 26; sy = -26 - Math.random() * 34; cx = cxp; cy = y0 - 14; }
          else { sx = cxp + (Math.random() - 0.5) * 26; sy = G.h + 26 + Math.random() * 34; cx = cxp; cy = y0 + f.ph + 14; }
          agents.push({
            pi: pi, pj: pj,
            x0: x0, y0: y0, cxp: cxp, cyp: cyp,
            sx: sx, sy: sy, cx: cx, cy: cy,
            stx: cxp + (cxp < G.w / 2 ? -1 : 1) * (10 + Math.random() * 8),
            sty: cyp + (Math.random() - 0.5) * 14,
            startX: x0,
            startY: y0 + f.lh / 2,
            delay: Math.random() * 0.32,
            lead: (pi === (COLS >> 1) && pj === (ROWS >> 1)) || (pi + pj) % 17 === 0,
            x: sx, y: sy,
            trail: []
          });
        }
      }
      return agents;
    }

    function serp(a, f, u) {
      u = clamp(u, 0, 1);
      var li = Math.min(LINES - 1, Math.floor(u * LINES));
      var t = u * LINES - li;
      var x = (li % 2) ? a.x0 + f.pw * (1 - t) : a.x0 + f.pw * t;
      return { x: x, y: a.y0 + (li + 0.5) * f.lh };
    }

    function agentPos(a, f, b) {
      if (b.phase === 'arrive') {
        var u = smooth((b.t - a.delay) / (ARRIVE * 0.82));
        var e = u;
        return {
          x: (1 - e) * (1 - e) * a.sx + 2 * (1 - e) * e * a.cx + e * e * a.stx,
          y: (1 - e) * (1 - e) * a.sy + 2 * (1 - e) * e * a.cy + e * e * a.sty
        };
      }
      if (b.phase === 'align') {
        var u2 = smooth((b.t - a.delay * 0.3) / (ALIGN * 0.55));
        return { x: a.stx + (a.startX - a.stx) * u2, y: a.sty + (a.startY - a.sty) * u2 };
      }
      if (b.phase === 'stamp') {
        var u3 = clamp((b.t - a.delay * 0.15) / (STAMP * 0.85), 0, 1);
        return serp(a, f, u3);
      }
      if (b.phase === 'press') return serp(a, f, 1);
      return { x: a.cxp, y: a.cyp };
    }

    function stepAgents(c) {
      var b = c.birth, f = b.field;
      if (!f || !b.agents) return;
      for (var i = 0; i < b.agents.length; i += 1) {
        var a = b.agents[i];
        var p = agentPos(a, f, b);
        a.x = p.x; a.y = p.y;
        if (b.phase === 'arrive' || b.phase === 'align' || b.phase === 'stamp') {
          a.trail.push(p.x, p.y);
          if (a.trail.length > 16) a.trail.splice(0, 2);
        }
      }
    }

    function init(c) {
      if (c.birth) return;
      var bc = document.createElement('canvas');
      bc.width = c.canvas.width;
      bc.height = c.canvas.height;
      c.birthCanvas = bc;
      c.tex = c.canvas;
      c.birthPaper = 1;
      c.birth = {
        phase: 'hold',
        t: Math.random() * 3,
        hold: HOLD_MIN + Math.random() * (HOLD_MAX - HOLD_MIN),
        field: null, agents: null,
        origin: null, human: false,
        frozen: false, last: 0
      };
    }

    function field(c) {
      if (!c.birth.field) c.birth.field = buildField(c);
      return c.birth.field;
    }

    function agentSet(c) {
      if (!c.birth.agents) c.birth.agents = buildAgents(c, field(c));
      return c.birth.agents;
    }

    function begin(c, phase) {
      var b = c.birth;
      b.phase = phase;
      b.t = 0;
      b.last = 0;
      c.tex = c.birthCanvas;
      c.birthPaper = 1;
      active = c;
    }

    function startDissolve(c, origin, human) {
      var f = field(c);
      begin(c, 'dissolve');
      var b = c.birth;
      b.human = !!human;
      b.origin = origin || { x: f.G.w / 2, y: f.G.h / 2 };
      var maxD = 1;
      for (var i = 0; i < f.dots.length; i += 1) {
        var d = f.dots[i];
        var dx = d.hx - b.origin.x, dy = d.hy - b.origin.y;
        d.dist = Math.sqrt(dx * dx + dy * dy);
        if (d.dist > maxD) maxD = d.dist;
      }
      for (var j = 0; j < f.dots.length; j += 1) f.dots[j].lift = (f.dots[j].dist / maxD) * 0.35;
      if (human) Sound.tick();
      draw(c, performance.now());
    }

    function startArrive(c) {
      var f = field(c);
      var ags = agentSet(c);
      begin(c, 'arrive');
      for (var i = 0; i < ags.length; i += 1) ags[i].trail.length = 0;
      for (var j = 0; j < f.dots.length; j += 1) f.dots[j].dep = 0;
      draw(c, performance.now());
    }

    function dotDep(c, d, p) {
      var b = c.birth;
      if (b.phase === 'stamp') {
        var a = b.agents[d.pj * COLS + d.pi];
        var u = a ? clamp((b.t - a.delay * 0.15) / (STAMP * 0.85), 0, 1) : 1;
        return smooth((u - d.u0) / 0.07);
      }
      if (b.phase === 'press' || b.phase === 'dissolve') return 1;
      return 0;
    }

    function drawCrop(g, G, a) {
      g.strokeStyle = 'rgba(26,23,19,' + (0.42 * a).toFixed(3) + ')';
      g.lineWidth = 0.8;
      g.strokeRect(G.pad, G.pad, G.pw, G.ph);
      var ruleY = G.pad + G.ph + (G.capY - G.pad - G.ph) * 0.4;
      g.beginPath(); g.moveTo(G.pad, ruleY); g.lineTo(G.pad + G.pw, ruleY); g.stroke();
      var cm = Math.max(3, G.m * 1.4);
      [[G.m, G.m, 1, 1], [G.w - G.m, G.m, -1, 1], [G.m, G.h - G.m, 1, -1], [G.w - G.m, G.h - G.m, -1, -1]].forEach(function (q) {
        g.beginPath();
        g.moveTo(q[0], q[1] + q[3] * cm); g.lineTo(q[0], q[1]); g.lineTo(q[0] + q[2] * cm, q[1]);
        g.stroke();
      });
    }

    function draw(c, now) {
      var b = c.birth, f = b.field;
      if (!f) return;
      var G = f.G;
      var g = c.birthCanvas.getContext('2d');
      g.setTransform(2, 0, 0, 2, 0, 0);
      g.clearRect(0, 0, G.w, G.h);
      paper(g, G.w, G.h);

      var phase = b.phase;
      var dur = phase === 'arrive' ? ARRIVE : phase === 'align' ? ALIGN : phase === 'stamp' ? STAMP : phase === 'press' ? PRESS : DISSOLVE;
      var p = Math.min(1, b.t / dur);

      var cropA = 0, gridA = 0, printA = 0, ringA = 0;
      var ringX = G.w / 2, ringY = G.h / 2, ringR = 12;
      if (phase === 'arrive') { ringA = 0.8; }
      else if (phase === 'align') { cropA = Math.min(1, p / 0.3); ringA = 0.8 * (1 - p); }
      else if (phase === 'stamp') { cropA = 1 - p * 0.7; gridA = 0.085; ringA = 0.15 * (1 - p); }
      else if (phase === 'press') { gridA = 0.085 * (1 - p); printA = p; }
      else if (phase === 'dissolve') {
        ringA = 0.85; ringR = 14;
        ringX = b.origin.x; ringY = b.origin.y;
        printA = 1 - p;
      } else { printA = 1; }

      if (cropA > 0.01) drawCrop(g, G, cropA);

      if (gridA > 0.01) {
        g.strokeStyle = 'rgba(26,23,19,' + gridA.toFixed(3) + ')';
        g.lineWidth = 0.4;
        g.beginPath();
        for (var gx = f.cell; gx < G.w; gx += f.cell) { g.moveTo(gx, 0); g.lineTo(gx, G.h); }
        for (var gy = f.cell; gy < G.h; gy += f.cell) { g.moveTo(0, gy); g.lineTo(G.w, gy); }
        g.stroke();
      }

      var sp = spriteSet();
      var fadeDots = phase === 'press' ? 1 - p : 1;
      for (var i = 0; i < f.dots.length; i += 1) {
        var d = f.dots[i];
        var dep = dotDep(c, d, p);
        if (dep <= 0.01) continue;
        var sz = d.r * (0.7 + 0.5 * dep);
        var dx = d.hx, dy = d.hy;
        if (phase === 'dissolve') {
          var u = clamp((p - d.lift) / 0.45, 0, 1);
          dx += (d.hx - b.origin.x) * u * 0.9;
          dy += (d.hy - b.origin.y) * u * 0.9;
        }
        g.globalAlpha = dep * fadeDots;
        g.drawImage(sp.ink, dx - sz / 2, dy - sz / 2, sz, sz);
      }
      g.globalAlpha = 1;

      if (b.agents && phase !== 'dissolve' && phase !== 'hold') {
        var aA = phase === 'press' ? 1 - p : 1;
        for (var j = 0; j < b.agents.length; j += 1) {
          var a = b.agents[j];
          var tl = a.trail;
          if (tl.length > 4) {
            g.strokeStyle = 'rgba(24,20,16,' + (0.30 * aA).toFixed(3) + ')';
            g.lineWidth = 0.8;
            g.beginPath();
            g.moveTo(tl[0], tl[1]);
            for (var k = 2; k < tl.length; k += 2) g.lineTo(tl[k], tl[k + 1]);
            g.stroke();
          }
          if (a.lead) {
            g.fillStyle = 'rgba(0,212,107,' + (0.18 * aA).toFixed(3) + ')';
            g.beginPath(); g.arc(a.x, a.y, 4.5, 0, Math.PI * 2); g.fill();
          }
          g.fillStyle = 'rgba(20,17,13,' + (0.9 * aA).toFixed(3) + ')';
          g.beginPath(); g.arc(a.x, a.y, a.lead ? 1.6 : 1.15, 0, Math.PI * 2); g.fill();
        }
      }

      if (printA > 0.01) {
        g.globalAlpha = printA;
        g.drawImage(c.canvas, 0, 0, G.w, G.h);
        g.globalAlpha = 1;
      }

      if (phase === 'press') {
        var rx = p * G.w;
        var rg = g.createLinearGradient(rx - 12, 0, rx + 12, 0);
        rg.addColorStop(0, 'rgba(255,246,232,0)');
        rg.addColorStop(0.45, 'rgba(255,246,232,0.55)');
        rg.addColorStop(0.5, 'rgba(255,250,240,0.85)');
        rg.addColorStop(0.55, 'rgba(255,246,232,0.55)');
        rg.addColorStop(1, 'rgba(255,246,232,0)');
        g.fillStyle = rg;
        g.fillRect(rx - 12, 0, 24, G.h);
        g.fillStyle = 'rgba(0,0,0,0.10)';
        g.fillRect(rx + 8, 0, 3, G.h);
      }

      if (ringA > 0.01) {
        g.strokeStyle = 'rgba(0,212,107,' + ringA.toFixed(3) + ')';
        g.lineWidth = 1.1;
        g.beginPath(); g.arc(ringX, ringY, ringR, 0, Math.PI * 2); g.stroke();
        g.beginPath();
        g.moveTo(ringX - ringR * 1.7, ringY); g.lineTo(ringX + ringR * 1.7, ringY);
        g.moveTo(ringX, ringY - ringR * 1.7); g.lineTo(ringX, ringY + ringR * 1.7);
        g.stroke();
      }
    }

    function drawThrottled(c, now) {
      if (now - c.birth.last < 16) return;
      c.birth.last = now;
      draw(c, now);
    }

    function update(dt, now) {
      if (storyOpen) return;
      if (lean()) {
        for (var k = 0; k < cards.length; k += 1) {
          var ck = cards[k];
          if (ck.birth && ck.birth.phase !== 'hold') {
            ck.birth.phase = 'hold';
            ck.tex = ck.canvas;
            ck.birthPaper = 1;
          }
        }
        return;
      }
      for (var i = 0; i < cards.length; i += 1) {
        var c = cards[i], b = c.birth;
        if (!b || c.locked || !c.home || b.frozen) continue;
        b.t += dt;
        if (b.phase === 'hold') {
          if (b.t >= b.hold) {
            if (active && active !== c && active.birth.phase !== 'hold') b.t = b.hold - 0.4;
            else startDissolve(c, null, false);
          }
        } else if (b.phase === 'dissolve') {
          if (b.t >= DISSOLVE) startArrive(c);
          else drawThrottled(c, now);
        } else if (b.phase === 'arrive') {
          if (b.t >= ARRIVE) { b.phase = 'align'; b.t = 0; b.last = 0; Sound.tick(); }
          else { stepAgents(c); drawThrottled(c, now); }
        } else if (b.phase === 'align') {
          if (b.t >= ALIGN) { b.phase = 'stamp'; b.t = 0; b.last = 0; Sound.tick(); }
          else { stepAgents(c); drawThrottled(c, now); }
        } else if (b.phase === 'stamp') {
          if (b.t >= STAMP) { b.phase = 'press'; b.t = 0; b.last = 0; Sound.tick(); }
          else { stepAgents(c); drawThrottled(c, now); }
        } else if (b.phase === 'press') {
          if (b.t >= PRESS) {
            b.phase = 'hold';
            b.t = 0;
            b.hold = HOLD_MIN + Math.random() * (HOLD_MAX - HOLD_MIN);
            c.tex = c.canvas;
            c.birthPaper = 1;
            if (active === c) active = null;
          } else drawThrottled(c, now);
        }
      }
    }

    function hover(c, lx, ly) {
      if (!c || !c.birth || c.locked || !c.home || lean()) return;
      if (c.birth.phase !== 'hold') return;
      var f = field(c);
      startDissolve(c, { x: f.G.w / 2 + (lx || 0), y: f.G.h / 2 + (ly || 0) }, true);
    }

    function freezeStage(c, phase, p) {
      if (!c || !c.birth) return;
      if (phase === 'reg') phase = 'align';
      else if (phase === 'halftone') phase = 'stamp';
      else if (phase === 'print') phase = 'press';
      var b = c.birth;
      field(c); agentSet(c);
      b.phase = phase;
      b.frozen = true;
      var dur = phase === 'arrive' ? ARRIVE : phase === 'align' ? ALIGN : phase === 'stamp' ? STAMP : phase === 'press' ? PRESS : DISSOLVE;
      b.t = (p == null ? 0.6 : p) * dur;
      c.tex = c.birthCanvas;
      c.birthPaper = 1;
      if (phase === 'dissolve') {
        b.origin = { x: b.field.G.w / 2, y: b.field.G.h / 2 };
        var maxD = 1;
        for (var i = 0; i < b.field.dots.length; i += 1) {
          var d = b.field.dots[i];
          d.dist = Math.sqrt((d.hx - b.origin.x) * (d.hx - b.origin.x) + (d.hy - b.origin.y) * (d.hy - b.origin.y));
          if (d.dist > maxD) maxD = d.dist;
        }
        for (var j = 0; j < b.field.dots.length; j += 1) b.field.dots[j].lift = (b.field.dots[j].dist / maxD) * 0.35;
      }
      stepAgents(c);
      draw(c, performance.now());
    }

    function freeze(c) {
      if (!c || !c.birth) return;
      var b = c.birth;
      b.phase = 'hold';
      b.t = 0;
      b.frozen = false;
      c.tex = c.canvas;
      c.birthPaper = 1;
      if (active === c) active = null;
    }

    function resume(c) {
      if (!c || !c.birth) return;
      var b = c.birth;
      b.phase = 'hold';
      b.t = 0;
      b.frozen = false;
      b.hold = HOLD_MIN + Math.random() * (HOLD_MAX - HOLD_MIN);
      c.tex = c.canvas;
      c.birthPaper = 1;
    }

    return { init: init, update: update, hover: hover, freeze: freeze, resume: resume, freezeStage: freezeStage };
  })();

  var liftedNow = false;

  /* ------------------------------------------------------------
     the mat — a cutting mat printed on the phosphor, full-bleed
     inside the tube. Soft, dim, lit from the centre, fading at
     the rim, and cut by the scanlines so it reads as part of the
     display rather than a layer on top of it.
     ------------------------------------------------------------ */
  var matCanvas = null, matW = 0, matH = 0;
  var gridCanvas = null, gridW = 0, gridH = 0;
  var grainTile = null;

  function makeGrain() {
    if (grainTile) return grainTile;
    var n = 160;
    var c = document.createElement('canvas');
    c.width = c.height = n;
    var g = c.getContext('2d');
    var img = g.createImageData(n, n);
    for (var i = 0; i < n * n; i += 1) {
      if (Math.random() > 0.20) continue;
      img.data[i * 4] = 236;
      img.data[i * 4 + 1] = 228;
      img.data[i * 4 + 2] = 210;
      img.data[i * 4 + 3] = 6 + Math.random() * 8;
    }
    g.putImageData(img, 0, 0);
    grainTile = c;
    return c;
  }

  function buildMat(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    var g = c.getContext('2d');
    var MINOR = 16;
    var ox = Math.round(w / 2), oy = Math.round(h / 2);

    g.fillStyle = 'rgba(233,228,218,0.014)';
    g.fillRect(0, 0, w, h);

    g.fillStyle = 'rgba(233,228,218,0.026)';
    for (var y = oy % MINOR; y < h; y += MINOR) {
      for (var x = ox % MINOR; x < w; x += MINOR) {
        g.fillRect(x, y, 1.1, 1.1);
      }
    }

    g.strokeStyle = 'rgba(233,228,218,0.040)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(64, h - 64 - 118); g.lineTo(64, h - 64); g.lineTo(64 + 118, h - 64);
    g.stroke();
    g.strokeStyle = 'rgba(233,228,218,0.028)';
    for (var i = 1; i <= 4; i += 1) {
      g.beginPath();
      g.arc(64, h - 64, 118 * i / 4, -Math.PI / 2, 0);
      g.stroke();
    }

    var pat = g.createPattern(makeGrain(), 'repeat');
    if (pat) { g.fillStyle = pat; g.fillRect(0, 0, w, h); }

    var glow = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(236,226,206,0.028)');
    glow.addColorStop(1, 'rgba(236,226,206,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    var fall = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.26, w / 2, h / 2, Math.max(w, h) * 0.60);
    fall.addColorStop(0, 'rgba(0,0,0,0)');
    fall.addColorStop(1, 'rgba(0,0,0,0.10)');
    g.fillStyle = fall;
    g.fillRect(0, 0, w, h);

    matCanvas = c; matW = w; matH = h;
  }

  function buildGrid(w, h) {
    var lw = Math.max(1, Math.round(w)), lh = Math.max(1, Math.round(h));
    var lines = document.createElement('canvas');
    lines.width = lw; lines.height = lh;
    var lg = lines.getContext('2d');
    var MAJOR = 64;
    var ox = Math.round(w / 2), oy = Math.round(h / 2);
    lg.strokeStyle = 'rgba(233,228,218,0.075)';
    lg.lineWidth = 1;
    lg.beginPath();
    for (var x = ox % MAJOR; x < w; x += MAJOR) { lg.moveTo(x + 0.5, 0); lg.lineTo(x + 0.5, h); }
    for (var y = oy % MAJOR; y < h; y += MAJOR) { lg.moveTo(0, y + 0.5); lg.lineTo(w, y + 0.5); }
    lg.stroke();

    var c = document.createElement('canvas');
    c.width = lw; c.height = lh;
    var g = c.getContext('2d');
    g.filter = 'blur(0.55px)';
    g.drawImage(lines, 0, 0);
    g.filter = 'blur(2.6px)';
    g.globalAlpha = 0.6;
    g.drawImage(lines, 0, 0);
    g.filter = 'none';
    g.globalAlpha = 1;

    g.globalCompositeOperation = 'destination-in';
    var mask = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.10, w / 2, h / 2, Math.max(w, h) * 0.60);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.55, 'rgba(255,255,255,0.50)');
    mask.addColorStop(1, 'rgba(255,255,255,0.05)');
    g.fillStyle = mask;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';

    gridCanvas = c; gridW = w; gridH = h;
  }

  function drawMat(now) {
    if (!matCanvas || matW !== W || matH !== H) buildMat(W, H);
    if (!gridCanvas || gridW !== W || gridH !== H) buildGrid(W, H);
    ctx.drawImage(matCanvas, 0, 0, W, H);
    ctx.globalAlpha = 0.55 + 0.08 * Math.sin(now * 0.001 * (Math.PI * 2 / 11));
    ctx.drawImage(gridCanvas, 0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawMat(now);

    var liftAny = false;
    for (var li = 0; li < cards.length; li += 1) {
      if (cards[li].drag || cards[li].lift > 0.18 || cards[li].windLift > 0.12) { liftAny = true; break; }
    }
    if (liftAny !== liftedNow) {
      liftedNow = liftAny;
      canvas.classList.toggle('is-lifting', liftAny);
    }

    drawMotes(now);

    var order = cards.slice().sort(function (a, b) {
      return (a.z || 0) - (b.z || 0) || a.y - b.y;
    });

    for (var i = 0; i < order.length; i += 1) drawCard(order[i]);
  }

  /* ------------------------------------------------------------
     loop
     ------------------------------------------------------------ */
  var last = 0;
  var rafId = 0;
  var perf = { t0: 0, frames: 0, step: 0 };

  function adaptQuality(now) {
    if (perf.step >= 3) return;
    perf.frames += 1;
    if (!perf.t0) { perf.t0 = now; return; }
    var waited = now - perf.t0;
    if (waited < 1500) return;
    var fps = perf.frames / (waited / 1000);
    perf.frames = 0;
    perf.t0 = now;
    if (fps >= 50) return;
    perf.step += 1;
    if (perf.step === 1) {
      document.documentElement.classList.add('is-lean');
      motes.length = Math.floor(motes.length / 2);
      return;
    }
    /* the canvas is the expensive part: give back resolution, then particles */
    DPR_CAP = perf.step === 2 ? 1.25 : 1;
    motes.length = Math.floor(motes.length / 2);
    resizeCanvas();
  }

  function loop(t) {
    rafId = 0;
    var dt = last ? Math.min(0.033, (t - last) / 1000) : 0.016;
    last = t;
    adaptQuality(t);
    simulate(dt, t);
    CardBirth.update(dt, t);
    draw(t);
    Sound.wind(windEnergy, windPan);
    rafId = requestAnimationFrame(loop);
  }

  function kick() {
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------
     sound — synthesised, no assets
     ------------------------------------------------------------ */
  var Sound = (function () {
    var PREF = 'zstudio:sound';
    var ac = null, master = null, ambient = null, sfx = null;
    var windGain = null, windPan = null, windFilter = null;
    var enabled = false, built = false;

    function noise(seconds) {
      var len = Math.floor(ac.sampleRate * seconds);
      var buf = ac.createBuffer(2, len, ac.sampleRate);
      for (var ch = 0; ch < 2; ch += 1) {
        var data = buf.getChannelData(ch);
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (var i = 0; i < len; i += 1) {
          var white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
      }
      return buf;
    }

    function build() {
      if (built) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0;
      var limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 10;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.25;
      master.connect(limiter);
      limiter.connect(ac.destination);

      sfx = ac.createGain();
      sfx.gain.value = 2.4;
      sfx.connect(master);

      ambient = ac.createGain();
      ambient.gain.value = 1;
      ambient.connect(master);

      /* the harmonic ladder is what makes this audible on laptop and phone
         speakers — a bare 55 Hz fundamental is silent on both */
      [[55, 0.030], [110, 0.019], [165, 0.011], [220, 0.006]].forEach(function (p) {
        var o = ac.createOscillator();
        o.type = 'sine';
        o.frequency.value = p[0];
        var g = ac.createGain();
        g.gain.value = p[1];
        o.connect(g);
        g.connect(ambient);
        o.start();
      });

      var bed = ac.createBufferSource();
      bed.buffer = noise(6);
      bed.loop = true;
      var lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.Q.value = 0.4;
      var bedGain = ac.createGain();
      bedGain.gain.value = 0.17;
      bed.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(ambient);
      bed.start();

      var lfo = ac.createOscillator();
      lfo.frequency.value = 0.055;
      var lfoGain = ac.createGain();
      lfoGain.gain.value = 150;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();

      var src = ac.createBufferSource();
      src.buffer = noise(4);
      src.loop = true;
      windFilter = ac.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 900;
      windFilter.Q.value = 0.8;
      windGain = ac.createGain();
      windGain.gain.value = 0;
      windPan = ac.createStereoPanner ? ac.createStereoPanner() : null;
      src.connect(windFilter);
      windFilter.connect(windGain);
      if (windPan) { windGain.connect(windPan); windPan.connect(master); }
      else { windGain.connect(master); }
      src.start();

      built = true;
    }

    function blip(freq, dur, type, gain, at) {
      if (!built || !enabled) return;
      var t = at || ac.currentTime;
      var o = ac.createOscillator();
      o.type = type || 'sine';
      o.frequency.value = freq;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.05, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(sfx);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    function paper(gain) {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.12);
      var bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 1.1;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      src.connect(bp);
      bp.connect(g);
      g.connect(sfx);
      src.start(t);
      src.stop(t + 0.14);
    }

    /* --- card foley: every gesture gets its own paper/CRT voice --- */
    function tick() {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.03);
      var hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      src.connect(hp); hp.connect(g); g.connect(sfx);
      src.start(t); src.stop(t + 0.05);
    }

    function pickup() {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.16);
      var bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(900, t);
      bp.frequency.exponentialRampToValueAtTime(2600, t + 0.12);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.13, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      src.connect(bp); bp.connect(g); g.connect(sfx);
      src.start(t); src.stop(t + 0.18);
      blip(330, 0.09, 'sine', 0.05);
    }

    function drop() {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.14);
      var lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(500, t + 0.1);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      src.connect(lp); lp.connect(g); g.connect(sfx);
      src.start(t); src.stop(t + 0.15);
      var o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(72, t + 0.1);
      var og = ac.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.085, t + 0.01);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(og); og.connect(sfx);
      o.start(t); o.stop(t + 0.15);
    }

    function story() {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.5);
      var bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.9;
      bp.frequency.setValueAtTime(500, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      src.connect(bp); bp.connect(g); g.connect(sfx);
      src.start(t); src.stop(t + 0.55);
      blip(262, 0.25, 'sine', 0.06);
      blip(392, 0.3, 'sine', 0.045, t + 0.08);
    }

    function close() {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.4);
      var bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(2000, t);
      bp.frequency.exponentialRampToValueAtTime(600, t + 0.3);
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      src.connect(bp); bp.connect(g); g.connect(sfx);
      src.start(t); src.stop(t + 0.45);
      blip(196, 0.22, 'sine', 0.05);
    }

    function shuffle() {
      if (!built || !enabled) return;
      var t = ac.currentTime;
      var src = ac.createBufferSource();
      src.buffer = noise(0.6);
      var bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 0.7;
      var g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      src.connect(bp); bp.connect(g); g.connect(sfx);
      src.start(t); src.stop(t + 0.6);
    }

    function setPressed(on) {
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function start() {
      build();
      if (!ac) return;
      if (ac.state === 'suspended') ac.resume();
      enabled = true;
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(0.9, ac.currentTime, 0.05);
      setPressed(true);
    }

    function enable() {
      start();
      if (!ac) return;
      try { localStorage.setItem(PREF, '1'); } catch (e) {}
      paper(0.12);
      blip(392, 0.16, 'sine', 0.09);
      blip(587, 0.22, 'sine', 0.07, ac.currentTime + 0.09);
    }

    function disable() {
      enabled = false;
      if (ac) master.gain.setTargetAtTime(0.0001, ac.currentTime, 0.25);
      try { localStorage.setItem(PREF, '0'); } catch (e) {}
      setPressed(false);
    }

    soundBtn.addEventListener('click', function () {
      if (enabled) disable();
      else enable();
    });

    function fromToggle(e) {
      return soundBtn && e.target && soundBtn.contains(e.target);
    }

    var pref = null;
    try { pref = localStorage.getItem(PREF); } catch (e) {}
    if (pref === '1') {
      setPressed(true);
      var kick = function (e) {
        if (fromToggle(e)) return;
        window.removeEventListener('pointerdown', kick, true);
        window.removeEventListener('keydown', kick, true);
        if (!enabled) start();
      };
      window.addEventListener('pointerdown', kick, true);
      window.addEventListener('keydown', kick, true);
    } else if (pref !== '0') {
      /* first visit: arm the first gesture, so the card sounds just work;
         the toggle still mutes, and a mute is remembered */
      var arm = function (e) {
        if (fromToggle(e)) return;
        window.removeEventListener('pointerdown', arm, true);
        window.removeEventListener('keydown', arm, true);
        if (!enabled) start();
      };
      window.addEventListener('pointerdown', arm, true);
      window.addEventListener('keydown', arm, true);
    }

    return {
      enable: enable,
      disable: disable,
      state: function () {
        return {
          enabled: enabled, built: built,
          state: ac ? ac.state : 'none',
          master: master ? master.gain.value : 0,
          sfx: sfx ? sfx.gain.value : 0
        };
      },
      select: function () { paper(0.1); },
      hover: function () { paper(0.04); },
      tick: tick,
      pickup: pickup,
      drop: drop,
      story: story,
      close: close,
      shuffle: shuffle,
      breeze: function () {
        if (!built || !enabled) return;
        var t = ac.currentTime;
        var src = ac.createBufferSource();
        src.buffer = noise(0.7);
        var bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 0.7;
        var g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.04, t + 0.2);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
        src.connect(bp); bp.connect(g); g.connect(master);
        src.start(t); src.stop(t + 1.5);
      },
      wind: function (energy, pan) {
        if (!built || !windGain || !ac) return;
        var amount = enabled ? clamp(energy / 1500, 0, 1) : 0;
        var t = ac.currentTime;
        windGain.gain.setTargetAtTime(amount * amount * 0.24, t, 0.12);
        if (windPan) windPan.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.15);
        if (windFilter) windFilter.frequency.setTargetAtTime(700 + amount * 700, t, 0.2);
      }
    };
  })();

  /* ------------------------------------------------------------
     menu
     ------------------------------------------------------------ */
  /* ------------------------------------------------------------
     story — the card opens as a plate: same print, larger, with the work
     ------------------------------------------------------------ */
  var Story = (function () {
    var root = document.getElementById('story');
    var titleEl = document.getElementById('storyTitle');
    var metaEl = document.getElementById('storyMeta');
    var bodyEl = document.getElementById('storyBody');
    var eyebrowEl = document.getElementById('storyEyebrow');
    var closeBtn = root && root.querySelector('.story__close');
    var plateHost = root && root.querySelector('.story__plate');
    var artHost = document.getElementById('storyArt');
    var lastFocus = null;
    var closing = 0;
    var inertEls = null;

    /* the reading view owns the tube: take the rest of the page out of the
       tab order and the accessibility tree while it is open */
    function setBackgroundInert(on) {
      if (!inertEls) {
        inertEls = [
          document.querySelector('.hud__top'),
          document.querySelector('.hero'),
          document.getElementById('ctaFloat'),
          document.getElementById('menu'),
          document.querySelector('.marvin-dock'),
          document.getElementById('shelfIndex')
        ].filter(Boolean);
      }
      for (var i = 0; i < inertEls.length; i += 1) {
        if (on) inertEls[i].setAttribute('inert', '');
        else inertEls[i].removeAttribute('inert');
      }
    }

    /* the plate is the same print, redrawn at reading size */
    function plateFor(work, index) {
      var plate = buildCard(work, index, 720, 900);
      plate.className = 'story__art';
      plate.setAttribute('aria-hidden', 'true');
      if (artHost && artHost.parentNode) artHost.parentNode.replaceChild(plate, artHost);
      else if (plateHost) plateHost.prepend(plate);
      artHost = plate;
      return plate;
    }

    /* FLIP: put the plate where the print was, then let it travel */
    function flipTo(plate, from, to, ease) {
      var s = to.width > 0 ? from.w / to.width : 1;
      var dx = from.x - (to.left + to.width / 2);
      var dy = from.y - (to.top + to.height / 2);
      return 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px) ' +
             'scale(' + s.toFixed(4) + ') rotate(' + (from.rot || 0).toFixed(3) + 'rad)';
    }

    function open(card, origin) {
      if (!root || !card) return;
      var work = WORKS[card.i];
      if (!work) return;

      clearTimeout(closing);
      root.classList.remove('is-closing');

      titleEl.textContent = work.title;
      metaEl.textContent = work.kind + '  \u00b7  ' + work.year;
      bodyEl.textContent = work.blurb;
      if (eyebrowEl) eyebrowEl.textContent = work.about ? 'About' : 'Selected work';

      var plate = plateFor(work, card.i);
      plate.style.transition = 'none';
      plate.style.transform = 'none';

      lastFocus = document.activeElement;
      pageContext.project = work.title;
      pageContext.kind = work.kind;
      pageContext.year = work.year;
      pageContext.about = !!work.about;
      pageContext.blurb = work.blurb;
      pageContext.lastProject = work.title;

      root.setAttribute('aria-hidden', 'false');
      root.classList.add('is-open');
      setBackgroundInert(true);
      if (closeBtn) closeBtn.focus({ preventScroll: true });

      if (reduceMotion.matches) {
        plate.style.transition = '';
        return;
      }
      /* measure the settled plate, then start it over the print it replaces */
      var to = plate.getBoundingClientRect();
      plate.style.transform = flipTo(plate, origin, to);
      void plate.offsetWidth;
      plate.style.transition = 'transform .78s cubic-bezier(.16, 1, .3, 1)';
      plate.style.transform = 'none';
    }

    function close() {
      if (!root || !storyOpen) return;
      storyOpen = false;
      pageContext.project = null;
      Sound.close();

      var card = stage.card;
      var plate = artHost;
      var home = card
        ? { x: card.hx, y: card.hy, w: card.w, h: card.h, rot: card.hrot }
        : null;

      root.classList.add('is-closing');
      setBackgroundInert(false);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });

      if (plate && home && !reduceMotion.matches) {
        var to = plate.getBoundingClientRect();
        plate.style.transition = 'transform .62s cubic-bezier(.4, 0, .2, 1)';
        plate.style.transform = flipTo(plate, home, to);
        closing = setTimeout(function () {
          root.classList.remove('is-open');
          root.classList.remove('is-closing');
          root.setAttribute('aria-hidden', 'true');
          plate.style.transition = '';
          plate.style.transform = 'none';
          closeStage();
        }, 640);
        return;
      }

      root.classList.remove('is-open');
      root.classList.remove('is-closing');
      root.setAttribute('aria-hidden', 'true');
      closeStage();
    }

    if (root) {
      var copyKids = root.querySelectorAll('.story__copy > *');
      for (var k = 0; k < copyKids.length; k += 1) {
        copyKids[k].style.setProperty('--i', k);
      }
      root.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-story-close]')) {
          e.preventDefault();
          close();
        } else if (e.target === root) {
          close();
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' || e.key === 'Esc') close();
        if (e.key !== 'Tab' || !storyOpen) return;
        var f = root.querySelectorAll('a[href], button, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus({ preventScroll: true });
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus({ preventScroll: true });
        }
      });
    }

    return { open: open, close: close };
  })();

  (function menu() {
    var open = false;
    var lastFocus = null;
    var noteEl = document.getElementById('menuNote');
    var noteTimer = 0;

    function note(msg) {
      if (!noteEl) return;
      noteEl.textContent = msg;
      noteEl.classList.add('is-on');
      clearTimeout(noteTimer);
      noteTimer = setTimeout(function () { noteEl.classList.remove('is-on'); }, 2800);
    }

    /* "Works" is the shelf, so open a print instead of pretending to navigate */
    function openFirstWork() {
      if (stage.open) return;
      var pick = null;
      for (var i = 0; i < cards.length; i += 1) {
        if (!WORKS[cards[i].i].about) { pick = cards[i]; break; }
      }
      if (!pick) pick = cards[0];
      if (pick) openStage(pick);
    }

    function setOpen(next) {
      open = next;
      menuEl.classList.toggle('is-open', open);
      menuEl.setAttribute('aria-hidden', open ? 'false' : 'true');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      /* the corner bot paints above the menu, so step it aside while it's open */
      var dock = document.querySelector('.marvin-dock');
      if (dock) dock.classList.toggle('is-away', open);
      if (open) {
        lastFocus = document.activeElement;
        Sound.select();
        var first = menuEl.querySelector('.menu__close');
        if (first) first.focus({ preventScroll: true });
      } else {
        Sound.hover();
        /* a programmatic open has no focused trigger, so fall back to the button */
        var back = lastFocus && lastFocus !== document.body && lastFocus.focus ? lastFocus : menuBtn;
        if (back && back.focus) back.focus({ preventScroll: true });
      }
    }

    menuBtn.addEventListener('click', function () { setOpen(!open); });

    menuEl.addEventListener('click', function (e) {
      if (e.target.closest('[data-menu-close]')) {
        e.preventDefault();
        setOpen(false);
        return;
      }
      var soon = e.target.closest('[data-soon]');
      var link = e.target.closest('[data-menu-link]');
      if (!link && !soon) return;
      e.preventDefault();

      if (link) {
        var action = link.getAttribute('data-menu-action');
        var labelEl = link.querySelector('.menu__label');
        var label = labelEl ? labelEl.textContent : '';
        if (action === 'works') {
          setOpen(false);
          setTimeout(openFirstWork, 120);
          return;
        }
        if (action === 'build') {
          setOpen(false);
          if (window.__marvin) window.__marvin.open({ intent: 'brief' });
          return;
        }
        if (action === 'contact') {
          setOpen(false);
          window.location.href = 'mailto:hello@minsky.in';
          return;
        }
        note((link.getAttribute('data-soon') || label) + ' — coming soon.');
        return;
      }
      note(soon.getAttribute('data-soon') + ' — coming soon.');
    });

    document.addEventListener('keydown', function (e) {
      if (!open) return;
      if (e.key === 'Escape') { setOpen(false); return; }
      if (e.key !== 'Tab') return;
      var f = menuEl.querySelectorAll('a[href], button, [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus({ preventScroll: true });
      }
    });
  })();

  /* ------------------------------------------------------------
     boot
     ------------------------------------------------------------ */
  function start() {
    if (window.__boot) window.__boot.set(70, 'developing prints');
    layout();
    resizeCanvas();
    kick();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (window.__boot) window.__boot.done();
      });
    });
  }

  canvas.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('pointerenter', onMove, { passive: true });
  window.addEventListener('blur', resetWind);
  window.addEventListener('wheel', function () { windLastInput = performance.now(); }, { passive: true });
  window.addEventListener('keydown', function () { windLastInput = performance.now(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) resetWind();
  });
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', resetWind);

  var pending = 0;
  function onResize() {
    if (pending) cancelAnimationFrame(pending);
    pending = requestAnimationFrame(function () {
      pending = 0;
      var nw = window.innerWidth, nh = window.innerHeight;
      /* mobile browser chrome (the address bar) changes height only, in small
         steps. Re-seating every print for that reads as a jiggle, so when the
         width holds and the height barely moves, keep the seats and just
         re-fit the canvas. */
      var widthHeld = W && H && Math.abs(nw - W) <= 1;
      var smallHeight = W && H && Math.abs(nh - H) <= 140;
      if (widthHeld && smallHeight) {
        H = nh;
        resizeCanvas();
        return;
      }
      layout();
      resizeCanvas();
    });
  }
  if (/[?&]probe=1/.test(location.search)) {
    window.__zstudio = {
      cards: function () {
        return cards.map(function (c) {
          return {
            i: c.i, x: c.x + c.ax, y: c.y + c.ay, rx: c.rx, ry: c.ry,
            lift: c.lift, rot: c.rot, vx: c.vx, vy: c.vy, vrot: c.vrot,
            home: c.home, free: c.free, drag: c.drag, reveal: c.reveal,
            wx: c.windMotion.dx, wy: c.windMotion.dz,
            wdyaw: c.windMotion.dyaw, wspin: c.windMotion.spinVelocity,
            wvx: c.windMotion.vx, wvz: c.windMotion.vz,
            wtiltx: c.windTiltX, wtiltz: c.windTiltZ,
            wlift: c.windLift, twist: c.windTwist, bend: c.bend, ay: c.ay,
            bendX: c.bendX, stack: c.stackLift, locked: c.locked, z: c.z,
            breeze: !!c.breeze, settle: !!c.settleLift,
            hide: c.hide,
            fade: (c.home && !c.free) ? Math.min(edgeFade(c), heroFade(c)) : 1
          };
        });
      },
      sendHome: sendHome,
      read: function (i) { var c = cards[i]; if (c) openStage(c); },
      rects: function () {
        return { W: W, H: H, safe: safe, hero: heroRect };
      },
      fades: function () {
        return cards.map(function (c) {
          return { i: c.i, edge: edgeFade(c), hero: heroFade(c) };
        });
      },
      births: function () {
        return cards.map(function (c) { return c.birth ? c.birth.phase : 'none'; });
      },
      birthHover: function (i) { var c = cards[i]; if (c) CardBirth.hover(c); },
      birthFreeze: function (i, phase, p) { var c = cards[i]; if (c) CardBirth.freezeStage(c, phase, p); },
      wind: function () {
        return {
          amount: windState.amount, active: windState.active,
          x: windState.x, y: windState.y, strokeId: windState.strokeId,
          idle: Math.round(performance.now() - windLastInput),
          sinceBreeze: Math.round(performance.now() - lastBreeze),
          gustX: windSample.gustX, gustY: windSample.gustY,
          gustTime: windSample.gustTime, svx: windSample.vx, svy: windSample.vy
        };
      },
      story: function () {
        return {
          open: storyOpen,
          title: (document.getElementById('storyTitle') || {}).textContent || ''
        };
      },
      reading: function () {
        return {
          open: stage.open,
          card: stage.card ? stage.card.i : -1,
          plate: (function () {
            var p = document.querySelector('.story__plate');
            if (!p) return null;
            var r = p.getBoundingClientRect();
            return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
          })()
        };
      },
      sound: Sound.state
    };
  }

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });
  preloadImages();

  /* hold the curtain for the webfonts so captions are never drawn in fallback */
  var fontsReady = document.fonts && document.fonts.ready;
  var started = false, startedBeforeFonts = false;
  function begin() {
    if (started) return;
    started = true;
    start();
  }
  if (fontsReady) {
    if (window.__boot) window.__boot.set(35, 'loading type');
    fontsReady.then(begin);
    setTimeout(function () {
      if (!started) startedBeforeFonts = true;
      begin();
    }, 1600);
  } else {
    begin();
  }

  /* the curtain lifted on a timeout, so redraw the captions in the real face */
  if (fontsReady) {
    fontsReady.then(function () {
      if (!startedBeforeFonts || !cards.length) return;
      var cw = cards[0].w;
      var snapshot = cards.map(function (c) {
        return { x: c.x, y: c.y, rot: c.rot, placed: c.placed, home: c.home, reveal: c.reveal };
      });
      makeCards(cw, cardCount);
      cards.forEach(function (c, i) {
        var s = snapshot[i];
        if (!s) return;
        c.x = s.x; c.y = s.y; c.rot = s.rot; c.placed = s.placed; c.home = s.home; c.reveal = s.reveal;
      });
      layout();
      resizeCanvas();
    });
  }
})();
