/*
  Library forest: draws the distant treeline behind the page and lets tiny
  seeds and specks of light drift upward, so the page feels like breathing
  air under a canopy. The treeline uses a fixed seed, so it looks the same
  on every visit. Motion is switched off for readers who ask for less motion.
*/
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Settings you can tweak ---------- */
  var SEED = 20261203;   // change this number for a different treeline
  // Each layer: [top color, misty bottom color, ground height, smallest tree, tallest tree, spacing]
  var LAYERS = [
    ['#c6ddb6', '#e3efd8', 248, 46, 112, 30],   // far hills
    ['#accf98', '#d2e6c2', 290, 34, 88, 44],    // middle
    ['#8fbd7b', '#bcd9a7', 326, 18, 46, 40]     // near bushes
  ];

  /* ---------- Seeded randomness ---------- */
  var seed = SEED;
  function rand() {
    seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function between(a, b) { return a + (b - a) * rand(); }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* ---------- Distant treeline ---------- */
  var svg = document.querySelector('.forest-bg .treeline');
  if (svg) {
    var defs = document.createElementNS(NS, 'defs');
    svg.appendChild(defs);

    LAYERS.forEach(function (L, li) {
      var top = L[0], mist = L[1], ground = L[2], hMin = L[3], hMax = L[4], step = L[5];

      var grad = document.createElementNS(NS, 'linearGradient');
      grad.setAttribute('id', 'forest-layer-' + li);
      grad.setAttribute('gradientUnits', 'userSpaceOnUse');
      grad.setAttribute('x1', '0'); grad.setAttribute('x2', '0');
      grad.setAttribute('y1', String(ground - hMax)); grad.setAttribute('y2', '360');
      [[0, top], [1, mist]].forEach(function (s) {
        var stop = document.createElementNS(NS, 'stop');
        stop.setAttribute('offset', String(s[0]));
        stop.setAttribute('stop-color', s[1]);
        grad.appendChild(stop);
      });
      defs.appendChild(grad);

      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'treeline-layer');
      g.setAttribute('fill', 'url(#forest-layer-' + li + ')');
      svg.appendChild(g);

      // rolling ground for this layer
      var phase = between(0, 6.28), amp = between(6, 14);
      function groundAt(x) { return ground + Math.sin(x / 260 + phase) * amp + Math.sin(x / 97 + phase * 2) * amp * 0.35; }
      var d = 'M-20 360L-20 ' + r1(groundAt(-20));
      for (var x = 0; x <= 1620; x += 20) d += 'L' + x + ' ' + r1(groundAt(x));
      d += 'L1620 360Z';
      var hill = document.createElementNS(NS, 'path');
      hill.setAttribute('d', d);
      g.appendChild(hill);

      // trees standing on it: pointed firs and round broadleaf crowns
      for (var tx = -30; tx < 1640; tx += step * between(0.55, 1.25)) {
        var base = groundAt(tx) + 4;
        var h = between(hMin, hMax);
        var fir = li === 2 ? rand() < 0.15 : rand() < (li === 0 ? 0.6 : 0.4);
        if (fir) {
          var w = h * between(0.34, 0.46), tiers = 3 + Math.floor(rand() * 2);
          var pts = [[tx, base - h]];
          for (var k = 1; k <= tiers; k++) {
            var y = base - h + h * 0.86 * (k / tiers);
            var wk = (w / 2) * (k / tiers);
            pts.push([tx + wk, y]);
            if (k < tiers) pts.push([tx + wk * 0.45, y - h * 0.04]);
          }
          var right = pts.slice(1), left = right.map(function (p) { return [2 * tx - p[0], p[1]]; }).reverse();
          var all = [pts[0]].concat(right, [[tx + w * 0.06, base], [tx - w * 0.06, base]], left);
          var fd = 'M' + all.map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + 'Z';
          var firEl = document.createElementNS(NS, 'path');
          firEl.setAttribute('d', fd);
          g.appendChild(firEl);
        } else {
          // a billowing crown that reaches down into the ground, like a full broadleaf tree
          var r = h * between(0.34, 0.42);
          var lobes = [[0, base - h + r, 1]];
          var side = 2 + Math.floor(rand() * 2);
          for (var j = 0; j < side; j++) {
            var dir = j % 2 ? 1 : -1, spread = 0.65 + 0.45 * Math.floor(j / 2);
            lobes.push([dir * r * spread, base - h + r * (1.6 + 0.3 * Math.floor(j / 2)), between(0.72, 0.9)]);
          }
          lobes.push([between(-0.2, 0.2) * r, base - r * 0.55, 0.95]);
          lobes.forEach(function (lb) {
            var c = document.createElementNS(NS, 'circle');
            c.setAttribute('cx', r1(tx + lb[0] + between(-2, 2)));
            c.setAttribute('cy', r1(lb[1] + between(-2, 2)));
            c.setAttribute('r', r1(r * lb[2]));
            g.appendChild(c);
          });
        }
      }
    });
  }

  /* ---------- Drifting seeds and light ---------- */
  var canvas = document.querySelector('.spores');
  if (!canvas || reduceMotion || !canvas.getContext) { if (canvas) canvas.style.display = 'none'; return; }
  var ctx = canvas.getContext('2d');

  // one soft glowing dot, drawn once and reused
  function sprite(rgb) {
    var s = document.createElement('canvas');
    s.width = s.height = 32;
    var c = s.getContext('2d');
    var g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(' + rgb + ',1)');
    g.addColorStop(0.35, 'rgba(' + rgb + ',0.55)');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
    return s;
  }
  var SPRITES = [sprite('255,246,190'), sprite('236,250,200'), sprite('255,255,236')];

  var W = 0, H = 0, dpr = 1, motes = [];
  function makeMote(anywhere) {
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : H + 10 + Math.random() * 40,
      r: 1.1 + Math.random() * 2.2,
      vy: 5 + Math.random() * 11,          // pixels per second, upward
      sway: 6 + Math.random() * 16,
      freq: 0.15 + Math.random() * 0.35,
      phase: Math.random() * 6.28,
      alpha: 0.5 + Math.random() * 0.5,
      img: SPRITES[Math.floor(Math.random() * SPRITES.length)]
    };
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = Math.max(14, Math.min(42, Math.round(W * H / 36000)));
    while (motes.length < want) motes.push(makeMote(true));
    motes.length = want;
  }

  var last = null;
  function frame(now) {
    if (last === null) last = now;
    var dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    ctx.clearRect(0, 0, W, H);
    var t = now / 1000;
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.y -= m.vy * dt;
      if (m.y < -20) { motes[i] = m = makeMote(false); }
      var x = m.x + Math.sin(t * m.freq * 6.28 + m.phase) * m.sway;
      var fade = Math.min(1, m.y / (H * 0.25));         // fade out as they rise toward the top
      var twinkle = 0.75 + 0.25 * Math.sin(t * 1.3 + m.phase * 3);
      ctx.globalAlpha = Math.max(0, m.alpha * fade * twinkle);
      var s = m.r * 7;
      ctx.drawImage(m.img, x - s / 2, m.y - s / 2, s, s);
    }
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
})();
