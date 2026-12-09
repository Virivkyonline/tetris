/* Retro Hry – MYŠKA A MAČKY: myška v pivnici zbiera omrvinky syra a uteká pred mačkami.
   Po zjedení kúska syra sa mačky na chvíľu zľaknú a dajú sa chytiť. */
'use strict';

(function (R) {
  const MAZE = [
    '###################',
    '#o.......#.......o#',
    '#.##.###.#.###.##.#',
    '#.##.#.......#.##.#',
    '#....#.##-##.#....#',
    '###.##.#CCC#.##.###',
    '#......#####......#',
    '#.###.........###.#',
    '#.#...###.###...#.#',
    '#.#.#.#.....#.#.#.#',
    'T...#...#.#...#...T',
    '#.#.###.#.#.###.#.#',
    '#.#.....#.#.....#.#',
    '#.###.###.###.###.#',
    '#.................#',
    '##.##.#.###.#.##.##',
    '#o.##.#..M..#.##.o#',
    '#.....##.#.##.....#',
    '#.###....#....###.#',
    '#.......###.......#',
    '###################'
  ];
  const COLS = 19, ROWS = 21;
  const DOOR = { x: 9, y: 4 };
  const HOUSE = [{ x: 9, y: 5 }, { x: 8, y: 5 }, { x: 10, y: 5 }];
  const START = { x: 9, y: 16 };
  const D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const DIRS = ['up', 'left', 'down', 'right'];
  const OPP = { left: 'right', right: 'left', up: 'down', down: 'up' };
  const CORNERS = [{ x: 17, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 19 }];
  const CAT_COLORS = [
    { body: '#f08a32', dark: '#b85a14', eye: '#fff3c4' },
    { body: '#3b3b48', dark: '#1d1d26', eye: '#f7e04a' },
    { body: '#e9e5dc', dark: '#a9a295', eye: '#7fd0ff' }
  ];

  function isWall(x, y) {
    if (y < 0 || y >= ROWS) return true;
    x = (x + COLS) % COLS;
    return MAZE[y][x] === '#';
  }

  R.MouseGame = function (root, app) {
    const canvas = root.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const pad = root.querySelector('.mz-pad');
    const hudLevel = root.querySelector('[data-mz="level"]');
    const hudScore = root.querySelector('[data-mz="score"]');
    const panels = { start: root.querySelector('[data-panel="start"]'), lose: root.querySelector('[data-panel="lose"]') };

    let dpr = 1, Wpx = 1, Hpx = 1, c = 10, mx = 0, my = 0;
    let st = 'off'; // off | ready | play | dying | clear | lose
    let crumbs = new Set(), cheese = new Set();
    let mouse, cats = [], wantDir = 'left';
    let score = 0, lives = 3, level = 1, t = 0, stT = 0;
    let fright = 0, chain = 0, phaseT = 0, scatter = true, released = 0, floats = [];
    let wakka = 0;

    // ------------------------------------------------------------ rozmery
    function resize() {
      const rc = root.getBoundingClientRect();
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      Wpx = Math.max(1, Math.floor(rc.width * dpr));
      Hpx = Math.max(1, Math.floor(rc.height * dpr));
      canvas.width = Wpx; canvas.height = Hpx;
      canvas.style.width = rc.width + 'px';
      canvas.style.height = rc.height + 'px';
      const pr = pad.getBoundingClientRect();
      const landscape = rc.width > rc.height;
      const hud = 64 * dpr;
      const padH = landscape ? 0 : (rc.bottom - pr.top + 8) * dpr;
      const padW = landscape ? (rc.right - pr.left + 8) * dpr : 0;
      const availW = Wpx - 16 * dpr - padW, availH = Hpx - hud - padH - 26 * dpr;
      c = Math.max(6, Math.floor(Math.min(availW / COLS, availH / ROWS)));
      mx = Math.floor((Wpx - padW - c * COLS) / 2);
      my = Math.floor(hud + Math.max(0, (availH - c * ROWS) / 2));
    }

    // ------------------------------------------------------------ úroveň
    function fillFood() {
      crumbs = new Set(); cheese = new Set();
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (MAZE[y][x] === '.') crumbs.add(x + ',' + y);
        if (MAZE[y][x] === 'o') cheese.add(x + ',' + y);
      }
    }

    function makeMover(x, y, dir) { return { x, y, nx: x, ny: y, t: 0, dir, moving: false }; }

    function resetActors() {
      mouse = makeMover(START.x, START.y, 'left');
      wantDir = 'left';
      cats = HOUSE.map((h, i) => Object.assign(makeMover(h.x, h.y, 'up'), {
        i, mode: 'house', wait: 1 + i * 3.5, home: h
      }));
      fright = 0; chain = 0; phaseT = 0; scatter = true;
    }

    function startLevel() {
      fillFood();
      resetActors();
      st = 'play';
      stT = 0;
      hud();
    }

    function newGame() {
      score = 0; lives = 3; level = 1;
      showPanel(null);
      startLevel();
      R.sound.sfx.start();
    }

    function hud() {
      hudLevel.textContent = 'Úroveň ' + level;
      hudScore.textContent = score.toLocaleString('sk-SK');
    }
    function showPanel(n) { for (const k in panels) panels[k].hidden = k !== n; }

    // ------------------------------------------------------------ pohyb po mriežke
    function canGo(x, y, dir, isCat, mode) {
      const [dx, dy] = D[dir];
      const nx = (x + dx + COLS) % COLS, ny = y + dy;
      if (isWall(nx, ny)) return false;
      const ch = MAZE[ny][nx];
      if (ch === '-') return isCat && (mode === 'leave' || mode === 'eaten');
      if (ch === 'C') return isCat && (mode === 'leave' || mode === 'eaten' || mode === 'house');
      return true;
    }
    function setNext(m, dir) {
      const [dx, dy] = D[dir];
      m.dir = dir;
      m.nx = (m.x + dx + COLS) % COLS;
      m.ny = m.y + dy;
      m.moving = true;
    }
    function pos(m) {
      const [dx, dy] = D[m.dir];
      return m.moving ? { x: m.x + dx * m.t, y: m.y + dy * m.t } : { x: m.x, y: m.y };
    }

    function mouseSpeed() { return Math.min(8.4, 6.3 + level * 0.25) * (fright > 0 ? 1.08 : 1); }
    function catSpeed(cat) {
      if (cat.mode === 'eaten') return 12;
      if (cat.mode === 'fright') return 3.6;
      if (cat.y === 10 && (cat.x < 4 || cat.x > 14)) return 3.6; // tunel spomaľuje
      if (cat.mode === 'house' || cat.mode === 'leave') return 3.5;
      return Math.min(8.0, 5.0 + level * 0.4);
    }

    function updateMouse(dt) {
      const m = mouse;
      if (m.moving && wantDir === OPP[m.dir]) { // otočka v polovici chodby
        const back = m.dir;
        m.x = m.nx; m.y = m.ny;
        m.t = 1 - m.t;
        const [dx, dy] = D[OPP[back]];
        m.dir = OPP[back]; m.nx = (m.x + dx + COLS) % COLS; m.ny = m.y + dy;
      }
      if (!m.moving) {
        if (canGo(m.x, m.y, wantDir, false)) setNext(m, wantDir);
        else if (canGo(m.x, m.y, m.dir, false)) setNext(m, m.dir);
        else return;
      }
      m.t += mouseSpeed() * dt;
      while (m.t >= 1 && m.moving) {
        m.t -= 1;
        m.x = m.nx; m.y = m.ny;
        eatAt(m.x, m.y);
        if (canGo(m.x, m.y, wantDir, false)) setNext(m, wantDir);
        else if (canGo(m.x, m.y, m.dir, false)) setNext(m, m.dir);
        else { m.moving = false; m.t = 0; }
      }
    }

    function eatAt(x, y) {
      const k = x + ',' + y;
      if (crumbs.delete(k)) {
        score += 10;
        wakka ^= 1;
        R.sound.tone(wakka ? 620 : 520, 0.035, { vol: 0.35 });
        hud();
      } else if (cheese.delete(k)) {
        score += 50;
        fright = Math.max(2.2, 7.5 - level * 0.7);
        chain = 0;
        for (const cat of cats) if (cat.mode === 'chase' || cat.mode === 'scatter') { cat.mode = 'fright'; if (cat.moving) reverse(cat); }
        R.sound.melody([['C6', 1], ['G6', 1], ['C7', 2]], { beat: 50 });
        R.haptics.buzz(30);
        hud();
      }
      if (!crumbs.size && !cheese.size) { st = 'clear'; stT = 0; R.sound.melody([['C6', 1], ['E6', 1], ['G6', 1], ['C7', 2], ['G6', 1], ['C7', 4]], { beat: 90 }); }
    }

    function reverse(cat) {
      const back = cat.dir;
      cat.x = cat.nx; cat.y = cat.ny;
      cat.t = Math.max(0, 1 - cat.t);
      const [dx, dy] = D[OPP[back]];
      cat.dir = OPP[back]; cat.nx = (cat.x + dx + COLS) % COLS; cat.ny = cat.y + dy;
    }

    function catTarget(cat) {
      if (cat.mode === 'eaten') return { x: DOOR.x, y: DOOR.y + 1 };
      if (cat.mode === 'leave') return { x: DOOR.x, y: DOOR.y - 1 };
      if (cat.mode === 'scatter') return CORNERS[cat.i];
      const [dx, dy] = D[mouse.dir];
      if (cat.i === 0) return { x: mouse.x, y: mouse.y };
      if (cat.i === 1) return { x: mouse.x + dx * 4, y: mouse.y + dy * 4 };
      // tretia mačka: blízko myšky blúdi, z diaľky ide po nej
      const dist = Math.abs(cat.x - mouse.x) + Math.abs(cat.y - mouse.y);
      return dist > 7 ? { x: mouse.x, y: mouse.y } : CORNERS[2];
    }

    function chooseDir(cat) {
      const opts = DIRS.filter((d) => d !== OPP[cat.dir] && canGo(cat.x, cat.y, d, true, cat.mode));
      if (!opts.length) return canGo(cat.x, cat.y, OPP[cat.dir], true, cat.mode) ? OPP[cat.dir] : null;
      if (cat.mode === 'fright') return opts[R.randInt(0, opts.length - 1)];
      const tg = catTarget(cat);
      let best = opts[0], bd = 1e9;
      for (const d of opts) {
        const [dx, dy] = D[d];
        const nx = cat.x + dx, ny = cat.y + dy;
        const dd = (nx - tg.x) * (nx - tg.x) + (ny - tg.y) * (ny - tg.y);
        if (dd < bd) { bd = dd; best = d; }
      }
      return best;
    }

    function updateCat(cat, dt) {
      if (cat.mode === 'house') {
        cat.wait -= dt;
        if (cat.wait <= 0) { cat.mode = 'leave'; cat.x = cat.home.x; cat.y = cat.home.y; cat.moving = false; cat.t = 0; }
        return;
      }
      if (cat.mode === 'leave' && !cat.moving) {
        // z domčeka: najprv do stredu, potom dverami hore
        if (cat.x !== DOOR.x) setNext(cat, cat.x < DOOR.x ? 'right' : 'left');
        else setNext(cat, 'up');
      }
      if (!cat.moving) { const d = chooseDir(cat); if (d) setNext(cat, d); else return; }
      cat.t += catSpeed(cat) * dt;
      while (cat.t >= 1 && cat.moving) {
        cat.t -= 1;
        cat.x = cat.nx; cat.y = cat.ny;
        if (cat.mode === 'leave') {
          if (cat.y <= DOOR.y - 1) { cat.mode = fright > 0 ? 'fright' : (scatter ? 'scatter' : 'chase'); cat.dir = Math.random() < 0.5 ? 'left' : 'right'; }
          else { if (cat.x !== DOOR.x) setNext(cat, cat.x < DOOR.x ? 'right' : 'left'); else setNext(cat, 'up'); continue; }
        }
        if (cat.mode === 'eaten' && cat.x === DOOR.x && cat.y === DOOR.y + 1) {
          cat.mode = 'leave'; cat.moving = false; cat.t = 0;
          break;
        }
        const d = chooseDir(cat);
        if (d) setNext(cat, d); else { cat.moving = false; cat.t = 0; }
      }
    }

    function collide() {
      const p = pos(mouse);
      for (const cat of cats) {
        if (cat.mode === 'house' || cat.mode === 'eaten') continue;
        const q = pos(cat);
        let dx = Math.abs(p.x - q.x);
        if (dx > COLS / 2) dx = COLS - dx;
        if (dx + Math.abs(p.y - q.y) > 0.62) continue;
        if (cat.mode === 'fright') {
          chain++;
          const pts = 100 * Math.pow(2, chain);
          score += pts;
          floats.push({ x: q.x, y: q.y, text: String(pts), t: 0 });
          cat.mode = 'eaten';
          if (cat.moving) { cat.x = cat.nx; cat.y = cat.ny; cat.moving = false; cat.t = 0; }
          R.sound.melody([['G6', 1], ['C7', 1], ['E7', 1], ['G7', 2]], { beat: 40 });
          R.haptics.buzz(40);
          hud();
        } else if (cat.mode !== 'leave' || cat.y < DOOR.y) {
          st = 'dying'; stT = 0;
          R.sound.melody([['G5', 1], ['F5', 1], ['E5', 1], ['D5', 1], ['C5', 3]], { beat: 110 });
          R.haptics.buzz([80, 60, 160]);
          return;
        }
      }
    }

    function update(dt) {
      t += dt;
      for (let k = floats.length - 1; k >= 0; k--) { floats[k].t += dt; if (floats[k].t > 1) floats.splice(k, 1); }
      if (st === 'play') {
        if (fright > 0) {
          fright -= dt;
          if (fright <= 0) for (const cat of cats) if (cat.mode === 'fright') cat.mode = scatter ? 'scatter' : 'chase';
        } else {
          phaseT += dt;
          const len = scatter ? Math.max(4, 8 - level) : 14 + level * 2;
          if (phaseT > len) {
            phaseT = 0; scatter = !scatter;
            for (const cat of cats) if (cat.mode === 'chase' || cat.mode === 'scatter') { cat.mode = scatter ? 'scatter' : 'chase'; if (cat.moving) reverse(cat); }
          }
        }
        updateMouse(dt);
        if (st !== 'play') return;
        for (const cat of cats) updateCat(cat, dt);
        collide();
      } else if (st === 'dying') {
        stT += dt;
        if (stT > 1.6) {
          lives--;
          if (lives <= 0) {
            st = 'lose';
            R.hi.submit('mouse', score);
            panels.lose.querySelector('[data-mz="losescore"]').textContent = score.toLocaleString('sk-SK');
            R.sound.sfx.gameOver();
            showPanel('lose');
          } else { resetActors(); st = 'play'; }
        }
      } else if (st === 'clear') {
        stT += dt;
        if (stT > 2) { level++; R.hi.submit('mouse', score); startLevel(); }
      }
    }

    // ------------------------------------------------------------ kreslenie
    function drawMaze() {
      const g = ctx;
      const flash = st === 'clear' && Math.floor(stT * 5) % 2;
      const fill = flash ? '#f3e2c2' : '#3b2a22';
      const edge = flash ? '#fff' : '#d89a58';
      g.fillStyle = fill;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (MAZE[y][x] === '#') g.fillRect(mx + x * c, my + y * c, c, c);
      }
      // svetlý okraj políc tam, kde stena susedí s chodbou
      g.strokeStyle = edge;
      g.lineWidth = Math.max(1.5, c * 0.12);
      g.lineCap = 'round';
      g.beginPath();
      const ins = c * 0.18;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (MAZE[y][x] !== '#') continue;
        const X = mx + x * c, Y = my + y * c;
        const open = (a, b) => b >= 0 && b < ROWS && a >= 0 && a < COLS && MAZE[b][a] !== '#';
        if (open(x, y - 1)) { g.moveTo(X, Y + ins); g.lineTo(X + c, Y + ins); }
        if (open(x, y + 1)) { g.moveTo(X, Y + c - ins); g.lineTo(X + c, Y + c - ins); }
        if (open(x - 1, y)) { g.moveTo(X + ins, Y); g.lineTo(X + ins, Y + c); }
        if (open(x + 1, y)) { g.moveTo(X + c - ins, Y); g.lineTo(X + c - ins, Y + c); }
      }
      g.stroke();
      // dvierka domčeka
      g.fillStyle = '#ff9fb2';
      g.fillRect(mx + DOOR.x * c, my + DOOR.y * c + c * 0.42, c, c * 0.16);
    }

    function drawFood() {
      const g = ctx;
      g.fillStyle = '#ffd54a';
      for (const k of crumbs) {
        const [x, y] = k.split(',').map(Number);
        g.beginPath(); g.arc(mx + (x + 0.5) * c, my + (y + 0.5) * c, c * 0.11, 0, Math.PI * 2); g.fill();
      }
      const pulse = 1 + Math.sin(t * 6) * 0.1;
      for (const k of cheese) {
        const [x, y] = k.split(',').map(Number);
        const X = mx + (x + 0.5) * c, Y = my + (y + 0.5) * c, s = c * 0.36 * pulse;
        g.fillStyle = '#ffc928';
        g.beginPath(); g.moveTo(X - s, Y + s * 0.7); g.lineTo(X + s, Y + s * 0.7); g.lineTo(X + s, Y - s * 0.1); g.lineTo(X - s, Y + s * 0.15); g.closePath(); g.fill();
        g.fillStyle = '#e0a400';
        g.beginPath(); g.moveTo(X - s, Y + s * 0.15); g.lineTo(X + s, Y - s * 0.1); g.lineTo(X + s * 0.2, Y - s * 0.75); g.closePath(); g.fill();
        g.fillStyle = '#b98300';
        g.beginPath(); g.arc(X - s * 0.3, Y + s * 0.35, s * 0.15, 0, Math.PI * 2); g.arc(X + s * 0.45, Y + s * 0.3, s * 0.12, 0, Math.PI * 2); g.fill();
      }
    }

    function drawMouse() {
      const g = ctx;
      const p = pos(mouse);
      const X = mx + (p.x + 0.5) * c, Y = my + (p.y + 0.5) * c;
      const ang = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[mouse.dir];
      let k = 1;
      if (st === 'dying') k = Math.max(0, 1 - stT / 1.4);
      g.save();
      g.translate(X, Y);
      g.rotate(ang + (st === 'dying' ? stT * 10 : 0));
      g.scale(k, k);
      const s = c * 0.42;
      const bob = mouse.moving ? Math.sin(t * 20) * s * 0.06 : 0;
      // chvost
      g.strokeStyle = '#e59aa8'; g.lineWidth = Math.max(1.5, s * 0.12); g.lineCap = 'round';
      g.beginPath(); g.moveTo(-s * 0.8, 0); g.quadraticCurveTo(-s * 1.4, -s * 0.6 + bob * 4, -s * 1.7, s * 0.1); g.stroke();
      // telo
      g.fillStyle = '#b8bcc6';
      g.beginPath(); g.ellipse(-s * 0.1, bob, s * 0.85, s * 0.62, 0, 0, Math.PI * 2); g.fill();
      // hlava
      g.beginPath(); g.ellipse(s * 0.55, bob, s * 0.5, s * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(s * 0.8, -s * 0.25 + bob); g.lineTo(s * 1.15, bob); g.lineTo(s * 0.8, s * 0.25 + bob); g.closePath(); g.fill();
      // uši
      for (const sy of [-1, 1]) {
        g.fillStyle = '#9ea2ad';
        g.beginPath(); g.arc(s * 0.35, sy * s * 0.48 + bob, s * 0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#f2b6c1';
        g.beginPath(); g.arc(s * 0.37, sy * s * 0.48 + bob, s * 0.17, 0, Math.PI * 2); g.fill();
      }
      // oko a nos
      g.fillStyle = '#16161c';
      g.beginPath(); g.arc(s * 0.72, -s * 0.13 + bob, s * 0.08, 0, Math.PI * 2); g.arc(s * 0.72, s * 0.13 + bob, s * 0.08, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff7f9a';
      g.beginPath(); g.arc(s * 1.15, bob, s * 0.1, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    function drawCat(cat) {
      if (cat.mode === 'eaten') {
        // len oči bežia domov
        const p = pos(cat);
        const X = mx + (p.x + 0.5) * c, Y = my + (p.y + 0.5) * c;
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(X - c * 0.15, Y, c * 0.12, 0, Math.PI * 2); ctx.arc(X + c * 0.15, Y, c * 0.12, 0, Math.PI * 2); ctx.fill();
        return;
      }
      const g = ctx;
      const p = pos(cat);
      const X = mx + (p.x + 0.5) * c, Y = my + (p.y + 0.5) * c + (cat.mode === 'house' ? Math.sin(t * 5 + cat.i) * c * 0.1 : 0);
      const scared = cat.mode === 'fright';
      const blink = scared && fright < 2 && Math.floor(t * 6) % 2;
      const col = scared ? (blink ? { body: '#f4f6ff', dark: '#b9c3e6', eye: '#3a4a8a' } : { body: '#7fb6ff', dark: '#4a7fd0', eye: '#fff' }) : CAT_COLORS[cat.i];
      const s = c * 0.46;
      // telo/hlava
      g.fillStyle = col.body;
      g.beginPath(); g.ellipse(X, Y + s * 0.15, s * 0.9, s * 0.8, 0, 0, Math.PI * 2); g.fill();
      // uši
      g.beginPath();
      g.moveTo(X - s * 0.85, Y - s * 0.2); g.lineTo(X - s * 0.7, Y - s * 1.05); g.lineTo(X - s * 0.2, Y - s * 0.55);
      g.moveTo(X + s * 0.85, Y - s * 0.2); g.lineTo(X + s * 0.7, Y - s * 1.05); g.lineTo(X + s * 0.2, Y - s * 0.55);
      g.fill();
      g.fillStyle = col.dark;
      g.beginPath();
      g.moveTo(X - s * 0.7, Y - s * 0.35); g.lineTo(X - s * 0.65, Y - s * 0.8); g.lineTo(X - s * 0.38, Y - s * 0.52);
      g.moveTo(X + s * 0.7, Y - s * 0.35); g.lineTo(X + s * 0.65, Y - s * 0.8); g.lineTo(X + s * 0.38, Y - s * 0.52);
      g.fill();
      // oči sa pozerajú smerom pohybu
      const [lx, ly] = D[cat.dir] || [0, 0];
      g.fillStyle = col.eye;
      g.beginPath(); g.ellipse(X - s * 0.35, Y, s * 0.22, s * 0.26, 0, 0, Math.PI * 2); g.ellipse(X + s * 0.35, Y, s * 0.22, s * 0.26, 0, 0, Math.PI * 2); g.fill();
      if (!scared) {
        g.fillStyle = '#111';
        g.beginPath(); g.ellipse(X - s * 0.35 + lx * s * 0.08, Y + ly * s * 0.08, s * 0.07, s * 0.18, 0, 0, Math.PI * 2); g.ellipse(X + s * 0.35 + lx * s * 0.08, Y + ly * s * 0.08, s * 0.07, s * 0.18, 0, 0, Math.PI * 2); g.fill();
      }
      // nos, fúzy, ústa
      g.fillStyle = scared ? col.eye : '#ff8aa0';
      g.beginPath(); g.moveTo(X - s * 0.1, Y + s * 0.3); g.lineTo(X + s * 0.1, Y + s * 0.3); g.lineTo(X, Y + s * 0.42); g.closePath(); g.fill();
      g.strokeStyle = scared ? col.eye : col.dark;
      g.lineWidth = Math.max(1, s * 0.06);
      g.beginPath();
      if (scared) { // vystrašené vlnité ústa
        for (let k = 0; k <= 4; k++) { const xx = X - s * 0.4 + k * s * 0.2, yy = Y + s * 0.6 + (k % 2 ? -1 : 1) * s * 0.07; if (k) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
      } else {
        g.moveTo(X - s * 0.2, Y + s * 0.38); g.lineTo(X - s * 0.95, Y + s * 0.28);
        g.moveTo(X - s * 0.2, Y + s * 0.45); g.lineTo(X - s * 0.95, Y + s * 0.55);
        g.moveTo(X + s * 0.2, Y + s * 0.38); g.lineTo(X + s * 0.95, Y + s * 0.28);
        g.moveTo(X + s * 0.2, Y + s * 0.45); g.lineTo(X + s * 0.95, Y + s * 0.55);
      }
      g.stroke();
    }

    function render() {
      const g = ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#17110f';
      g.fillRect(0, 0, Wpx, Hpx);
      drawMaze();
      drawFood();
      for (const cat of cats) drawCat(cat);
      if (mouse && st !== 'lose') drawMouse();
      // životy pod bludiskom
      const ly = my + ROWS * c + c * 0.7;
      for (let k = 0; k < Math.max(0, lives - (st === 'dying' ? 1 : 0)); k++) {
        const X = mx + c * (0.8 + k * 1.2);
        g.fillStyle = '#b8bcc6';
        g.beginPath(); g.ellipse(X, ly, c * 0.32, c * 0.24, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#f2b6c1';
        g.beginPath(); g.arc(X + c * 0.12, ly - c * 0.2, c * 0.1, 0, Math.PI * 2); g.fill();
      }
      g.font = `800 ${Math.round(c * 0.7)}px Rubik, Arial, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const f of floats) {
        g.globalAlpha = 1 - f.t;
        g.fillStyle = '#7fd0ff';
        g.fillText(f.text, mx + (f.x + 0.5) * c, my + (f.y + 0.5 - f.t) * c);
      }
      g.globalAlpha = 1;
      if (st === 'clear') {
        g.fillStyle = '#ffd54a';
        g.font = `800 ${Math.round(c * 1.1)}px Rubik, Arial, sans-serif`;
        g.fillText('Výborne!', mx + COLS * c / 2, my + 14.5 * c);
      }
      if (st === 'play' && t - readyAt < 1.6) {
        g.fillStyle = '#ffd54a';
        g.font = `800 ${Math.round(c * 0.9)}px Rubik, Arial, sans-serif`;
        g.fillText('Pozor, mačky!', mx + COLS * c / 2, my + 14.5 * c);
      }
    }
    let readyAt = -10;

    // ------------------------------------------------------------ ovládanie
    function steer(d) { if (st === 'play') wantDir = d; }
    let sw = null;
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      R.sound.unlock();
      sw = { x: e.clientX, y: e.clientY, id: e.pointerId };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* nič */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!sw || sw.id !== e.pointerId) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (Math.hypot(dx, dy) < 18) return;
      steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      sw.x = e.clientX; sw.y = e.clientY;
    });
    canvas.addEventListener('pointerup', () => { sw = null; });
    canvas.addEventListener('pointercancel', () => { sw = null; });
    pad.querySelectorAll('[data-dir]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        R.sound.unlock();
        R.haptics.buzz(8);
        b.classList.add('is-down');
        steer(b.dataset.dir);
      });
      const up = () => b.classList.remove('is-down');
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    });

    root.querySelectorAll('[data-act]').forEach((el) => {
      el.addEventListener('click', () => {
        R.sound.unlock();
        const a = el.dataset.act;
        if (a === 'menu') app.goMenu();
        else if (a === 'sound') { R.sound.toggle(); syncSound(); }
        else if (a === 'play' || a === 'retry') { newGame(); readyAt = t; }
      });
    });
    const soundBtn = root.querySelector('[data-act="sound"]');
    function syncSound() { soundBtn.setAttribute('aria-pressed', String(R.sound.on)); soundBtn.textContent = R.sound.on ? 'Zvuk zap.' : 'Zvuk vyp.'; }

    return {
      enter() {
        resize();
        fillFood();
        resetActors();
        score = 0; lives = 3; level = 1;
        hud();
        syncSound();
        st = 'ready';
        showPanel('start');
      },
      leave() { st = 'off'; },
      pause() {},
      frame(dt) { update(Math.min(dt, 50) / 1000); render(); },
      resize,
      get state() { return { st, level, score, lives, crumbs: crumbs.size, mouse: mouse && { x: mouse.x, y: mouse.y }, cats: cats.map((k) => ({ x: k.x, y: k.y, mode: k.mode })) }; },
      get world() { return { steer, canGo: (x, y, d) => canGo(x, y, d, false), crumbs, cheese, mouse, cats, COLS, ROWS }; },
      keydown(e) {
        const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
        if (e.key === 'Escape' || e.key === 'Backspace') { app.goMenu(); e.preventDefault(); return; }
        if (map[e.key]) { steer(map[e.key]); e.preventDefault(); }
        else if (e.key === 'Enter' && (st === 'ready' || st === 'lose')) { newGame(); readyAt = t; }
      },
      keyup() {}
    };
  };

  R.drawMousePreview = function (ctx, w, h, t) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#17110f';
    ctx.fillRect(0, 0, w, h);
    const c = Math.floor(Math.min(w / 11, h / 11));
    const ox = (w - c * 11) / 2, oy = (h - c * 11) / 2;
    const rows = MAZE.slice(10, 21).map((r) => r.slice(4, 15));
    ctx.fillStyle = '#3b2a22';
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') ctx.fillRect(ox + x * c, oy + y * c, c, c); }));
    ctx.fillStyle = '#ffd54a';
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') { ctx.beginPath(); ctx.arc(ox + (x + 0.5) * c, oy + (y + 0.5) * c, c * 0.12, 0, Math.PI * 2); ctx.fill(); } }));
    // myška a mačka
    const k = (t / 400) % 4;
    ctx.fillStyle = '#b8bcc6';
    ctx.beginPath(); ctx.ellipse(ox + (3.5 + k) * c, oy + 4.5 * c, c * 0.42, c * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f08a32';
    ctx.beginPath(); ctx.arc(ox + (k - 0.2) * c + c * 0.5, oy + 4.5 * c, c * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
})(window.Retro);
