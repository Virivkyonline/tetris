/* Retro Hry – HADÍK: had na zelenkavom displeji starého mobilu žerie a rastie.
   Hra sa kreslí do malého displeja 84×48 bodov a ten sa zväčší ako LCD. */
'use strict';

(function (R) {
  const LW = 84, LH = 48;           // rozlíšenie displeja
  const CELL = 3;
  const COLS = 27, ROWS = 12;
  const GX = 1, GY = 10;            // začiatok hracej plochy v bodoch
  const STEP = [260, 220, 185, 155, 130, 110, 92, 78, 66];
  const MAZES = ['BEZ STIEN', 'STENY', 'BLUDISKO']; // displej starého mobilu bez dĺžňov
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  function mazeWalls(m) {
    const w = new Set();
    if (m === 2) {
      for (let x = 6; x <= 20; x++) { w.add(x + ',3'); w.add(x + ',8'); }
    }
    return w;
  }

  R.SnakeGame = function (root, app) {
    const canvas = root.querySelector('canvas');
    const holder = root.querySelector('.lcd-holder');
    const ctx = canvas.getContext('2d');
    const lcd = document.createElement('canvas');
    lcd.width = LW; lcd.height = LH;
    const lx = lcd.getContext('2d', { willReadFrequently: true });

    let dot = 4, ox = 0, oy = 0, dpr = 1;
    let mode = 'off'; // off | menu | play | pause | dying | over
    let cursor = 0;
    let speed = R.store.get('snake.speed', 5);
    let maze = R.store.get('snake.maze', 0);
    let snake = [], dir = 'right', queue = [], grow = 0;
    let food = null, bonus = null, eaten = 0, score = 0, acc = 0, t = 0, dieT = 0, newHi = false;
    let walls = new Set();
    let fontReady = false;
    if (document.fonts && document.fonts.load) {
      document.fonts.load('8px Silkscreen').then(() => { fontReady = true; }, () => { fontReady = true; });
    } else fontReady = true;

    const input = R.Input({ press, release() {} });
    R.bindButtons(root, input);

    // potiahnutie prstom po displeji = zmena smeru, ťuknutie = OK
    let swipe = null;
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      R.sound.unlock();
      swipe = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* nič */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!swipe || swipe.id !== e.pointerId || swipe.used) return;
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      if (Math.hypot(dx, dy) < 24) return;
      swipe.used = true;
      const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      press(d, false);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (swipe && swipe.id === e.pointerId && !swipe.used) press('ok', false);
      swipe = null;
    });
    canvas.addEventListener('pointercancel', () => { swipe = null; });

    // ------------------------------------------------------------ hra
    function freeCell() {
      const taken = new Set(snake.map((s) => s.x + ',' + s.y));
      for (let k = 0; k < 500; k++) {
        const x = R.randInt(0, COLS - 1), y = R.randInt(0, ROWS - 1);
        const key = x + ',' + y;
        if (!taken.has(key) && !walls.has(key) && !(food && food.x === x && food.y === y)) return { x, y };
      }
      return null;
    }

    function start() {
      walls = mazeWalls(maze);
      snake = [];
      for (let i = 0; i < 5; i++) snake.push({ x: 8 - i, y: 5 });
      dir = 'right'; queue = []; grow = 0;
      eaten = 0; score = 0; acc = 0; bonus = null; newHi = false;
      food = null;
      food = freeCell();
      mode = 'play';
      R.sound.sfx.start();
    }

    function turn(d) {
      const last = queue.length ? queue[queue.length - 1] : dir;
      const [ax, ay] = DIRS[last], [bx, by] = DIRS[d];
      if (ax === -bx && ay === -by) return; // nie späť do seba
      if (last === d) return;
      if (queue.length < 2) queue.push(d);
    }

    function tick() {
      if (queue.length) dir = queue.shift();
      const [dx, dy] = DIRS[dir];
      let nx = snake[0].x + dx, ny = snake[0].y + dy;
      if (maze === 0) {
        nx = (nx + COLS) % COLS;
        ny = (ny + ROWS) % ROWS;
      } else if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
        return die();
      }
      if (walls.has(nx + ',' + ny)) return die();
      // chvost sa v tomto kroku posunie, takže doňho sa smie vojsť
      const body = grow > 0 ? snake : snake.slice(0, -1);
      if (body.some((s) => s.x === nx && s.y === ny)) return die();
      snake.unshift({ x: nx, y: ny });
      if (grow > 0) grow--; else snake.pop();

      if (food && nx === food.x && ny === food.y) {
        grow += 1;
        eaten++;
        score += speed + (maze ? 1 : 0);
        R.sound.tone(1800, 0.03, { vol: 0.6 });
        R.sound.tone(2400, 0.03, { at: 0.04, vol: 0.6 });
        food = freeCell();
        if (eaten % 5 === 0 && !bonus) {
          const c = freeCell();
          if (c) { bonus = { x: c.x, y: c.y, left: 20 }; R.sound.melody([['A6', 1], ['-', 1], ['A6', 1]], { beat: 50 }); }
        }
      }
      if (bonus) {
        if (nx === bonus.x && ny === bonus.y) {
          score += bonus.left * speed;
          grow += 2;
          R.sound.sfx.bonus();
          R.haptics.buzz(30);
          bonus = null;
        } else if (--bonus.left <= 0) bonus = null;
      }
      if (!food) { // plocha je plná
        score += 500;
        return die(true);
      }
    }

    function die() {
      mode = 'dying';
      dieT = 0;
      R.sound.sfx.crash();
      R.haptics.buzz(250);
      newHi = R.hi.submit('snake', score);
    }

    function update(dt) {
      t += dt;
      if (mode === 'play') {
        acc += dt;
        const iv = STEP[speed - 1];
        while (acc >= iv && mode === 'play') { acc -= iv; tick(); }
      } else if (mode === 'dying') {
        dieT += dt;
        if (dieT > 1500) { mode = 'over'; R.sound.sfx.gameOver(); }
      }
    }

    // ------------------------------------------------------------ kreslenie na malý displej
    function px(x, y, w, h) { lx.fillRect(x, y, w || 1, h || 1); }
    function text(s, x, y, align) {
      lx.font = '8px Silkscreen, monospace';
      lx.textAlign = align || 'left';
      lx.textBaseline = 'alphabetic';
      lx.fillText(s, x, y);
    }
    function cellPx(cx, cy) { return [GX + cx * CELL, GY + cy * CELL]; }

    function drawSnakeCell(s, i) {
      const [x, y] = cellPx(s.x, s.y);
      if (i === 0) {
        px(x, y, 3, 3);
        // ústa sa otvoria, keď je jedlo hneď pred hlavou
        const [dx, dy] = DIRS[dir];
        if (food && (s.x + dx + COLS) % COLS === food.x && (s.y + dy + ROWS) % ROWS === food.y) {
          lx.clearRect(x + 1 + dx, y + 1 + dy, 1, 1);
        }
        return;
      }
      px(x, y, 3, 3);
    }

    function drawGame(showSnake) {
      // horný riadok: skóre a odpočet bonusu
      text(String(score).padStart(4, '0'), 1, 7);
      if (bonus) text(String(bonus.left), LW - 1, 7, 'right');
      // rámik
      px(0, 9, LW, 1); px(0, LH - 1, LW, 1); px(0, 9, 1, LH - 9); px(LW - 1, 9, 1, LH - 9);
      if (maze === 0) { // bez stien: prerušovaný rámik
        lx.clearRect(0, 20, 1, 18); lx.clearRect(LW - 1, 20, 1, 18);
        lx.clearRect(20, 9, 44, 1); lx.clearRect(20, LH - 1, 44, 1);
      }
      for (const k of walls) {
        const [a, b] = k.split(',').map(Number);
        const [x, y] = cellPx(a, b);
        px(x, y, 3, 1); px(x, y + 2, 3, 1); px(x, y + 1, 1, 1); px(x + 2, y + 1, 1, 1);
      }
      if (food) { const [x, y] = cellPx(food.x, food.y); px(x + 1, y, 1, 3); px(x, y + 1, 3, 1); }
      if (bonus && Math.floor(t / 180) % 2 === 0) {
        const [x, y] = cellPx(bonus.x, bonus.y);
        px(x, y); px(x + 2, y); px(x + 1, y + 1); px(x, y + 2); px(x + 2, y + 2);
      }
      if (showSnake) snake.forEach(drawSnakeCell);
    }

    function drawMenu() {
      text('HADIK', LW / 2, 8, 'center');
      // malý had pod nadpisom
      for (let i = 0; i < 9; i++) px(30 + i * 3, 11, 2, 1);
      const lines = ['NOVA HRA', 'RYCHLOST ' + speed, MAZES[maze], 'REKORD ' + R.hi.get('snake')];
      lines.forEach((s, i) => {
        const y = 22 + i * 8;
        if (i === cursor) {
          px(1, y - 7, LW - 2, 8);
          lx.globalCompositeOperation = 'destination-out';
          text(s, 5, y);
          if (i === 1 || i === 2) { text('<', LW - 10, y, 'right'); text('>', LW - 3, y, 'right'); }
          lx.globalCompositeOperation = 'source-over';
        } else text(s, 5, y);
      });
    }

    function drawOver() {
      text('KONIEC HRY', LW / 2, 14, 'center');
      text('SKORE ' + score, LW / 2, 26, 'center');
      if (newHi) { if (Math.floor(t / 400) % 2) text('NOVY REKORD!', LW / 2, 36, 'center'); }
      else text('REKORD ' + R.hi.get('snake'), LW / 2, 36, 'center');
      text('OK = MENU', LW / 2, 46, 'center');
    }

    function drawLCD() {
      lx.clearRect(0, 0, LW, LH);
      lx.fillStyle = '#000';
      if (mode === 'menu') drawMenu();
      else if (mode === 'play') drawGame(true);
      else if (mode === 'pause') { drawGame(true); if (Math.floor(t / 500) % 2) { lx.clearRect(24, 18, 36, 13); px(24, 18, 36, 1); px(24, 30, 36, 1); text('PAUZA', LW / 2, 28, 'center'); } }
      else if (mode === 'dying') drawGame(Math.floor(dieT / 150) % 2 === 0);
      else if (mode === 'over') drawOver();
    }

    // zväčšenie: každý bod displeja ako štvorček LCD
    function render() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const W = canvas.width, H = canvas.height;
      const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
      g.addColorStop(0, '#c3d6a2');
      g.addColorStop(1, '#a9c088');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      if (mode === 'off') return;
      drawLCD();
      const data = lx.getImageData(0, 0, LW, LH).data;
      const gap = Math.max(1, Math.round(dot * 0.12));
      const s = dot - gap;
      const sh = Math.max(1, Math.round(dot * 0.18));
      ctx.fillStyle = 'rgba(20,32,12,0.16)';
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        if (data[(y * LW + x) * 4 + 3] > 110) ctx.fillRect(ox + x * dot + sh, oy + y * dot + sh, s, s);
      }
      ctx.fillStyle = 'rgba(20,32,12,0.9)';
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
        if (data[(y * LW + x) * 4 + 3] > 110) ctx.fillRect(ox + x * dot, oy + y * dot, s, s);
      }
    }

    function resize() {
      const r = holder.getBoundingClientRect();
      dpr = Math.min(3, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.floor(r.width * dpr)), h = Math.max(1, Math.floor(r.height * dpr));
      canvas.width = w; canvas.height = h;
      canvas.style.width = (w / dpr) + 'px';
      canvas.style.height = (h / dpr) + 'px';
      dot = Math.max(2, Math.floor(Math.min(w / (LW + 2), h / (LH + 2))));
      ox = Math.floor((w - LW * dot) / 2);
      oy = Math.floor((h - LH * dot) / 2);
    }

    // ------------------------------------------------------------ ovládanie
    function press(name, rep) {
      if (name === 'sound') { if (!rep) R.sound.toggle(); return; }
      if (name === 'onoff') { if (!rep) app.goMenu(); return; }
      const map = { k2: 'up', k8: 'down', k4: 'left', k6: 'right', k5: 'ok' };
      if (map[name]) name = map[name];
      if (mode === 'menu') {
        if (rep && name !== 'up' && name !== 'down') return;
        if (name === 'up') { cursor = (cursor + 3) % 4; R.sound.sfx.click(); }
        else if (name === 'down') { cursor = (cursor + 1) % 4; R.sound.sfx.click(); }
        else if (name === 'left' || name === 'right') {
          const d = name === 'left' ? -1 : 1;
          if (cursor === 1) { speed = R.clamp(speed + d, 1, 9); R.store.set('snake.speed', speed); R.sound.sfx.setting(); }
          else if (cursor === 2) { maze = (maze + d + MAZES.length) % MAZES.length; R.store.set('snake.maze', maze); R.sound.sfx.setting(); }
        } else if (name === 'ok') {
          if (cursor === 0) start();
          else if (cursor === 1) { speed = speed % 9 + 1; R.store.set('snake.speed', speed); R.sound.sfx.setting(); }
          else if (cursor === 2) { maze = (maze + 1) % MAZES.length; R.store.set('snake.maze', maze); R.sound.sfx.setting(); }
        }
        return;
      }
      if (rep) return;
      if (mode === 'play') {
        if (DIRS[name]) turn(name);
        else if (name === 'ok') { mode = 'pause'; R.sound.sfx.pause(); }
      } else if (mode === 'pause') {
        if (name === 'ok' || DIRS[name]) { mode = 'play'; R.sound.sfx.resume(); if (DIRS[name]) turn(name); }
      } else if (mode === 'over') {
        if (name === 'ok') { mode = 'menu'; cursor = 0; R.sound.sfx.select(); }
      }
    }

    function keyMap(e, isDown) {
      const map = {
        ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
        w: 'up', s: 'down', a: 'left', d: 'right',
        2: 'up', 8: 'down', 4: 'left', 6: 'right', 5: 'ok', Enter: 'ok', ' ': 'ok', m: 'sound'
      };
      if (e.key === 'Escape' || e.key === 'Backspace') { if (isDown) app.goMenu(); e.preventDefault(); return; }
      const name = map[e.key] || map[e.key.toLowerCase && e.key.toLowerCase()];
      if (!name) return;
      e.preventDefault();
      if (isDown) { if (!e.repeat) { R.sound.unlock(); input.down(name, name === 'up' || name === 'down'); } }
      else input.up(name);
    }

    return {
      enter() {
        mode = 'menu';
        cursor = 0;
        resize();
        R.sound.sfx.select();
      },
      leave() { input.upAll(); mode = 'off'; },
      pause() { if (mode === 'play') mode = 'pause'; },
      frame(dt) { update(Math.min(dt, 100)); render(); },
      resize,
      get state() { return { mode, len: snake.length, score, dir, head: snake[0], food, maze, speed }; },
      keydown(e) { keyMap(e, true); },
      keyup(e) { keyMap(e, false); }
    };
  };

  // náhľad do menu: malý had okolo jedla
  R.drawSnakePreview = function (ctx, w, h, t) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#b9cd98';
    ctx.fillRect(0, 0, w, h);
    const n = 16, s = Math.floor(w / (n + 1));
    const ox = Math.floor((w - n * s) / 2), oy = Math.floor((h - n * s) / 2);
    ctx.fillStyle = 'rgba(20,32,12,0.9)';
    const path = [];
    for (let x = 2; x < 13; x++) path.push([x, 4]);
    for (let y = 5; y < 12; y++) path.push([12, y]);
    for (let x = 11; x > 2; x--) path.push([x, 11]);
    for (let y = 10; y > 4; y--) path.push([3, y]);
    const k = Math.floor(t / 160) % path.length;
    for (let i = 0; i < 12; i++) {
      const [x, y] = path[(k - i + path.length) % path.length];
      ctx.fillRect(ox + x * s, oy + y * s, s - 1, s - 1);
    }
    ctx.fillRect(ox + 8 * s, oy + 7 * s, s - 1, s - 1);
    ctx.restore();
  };
})(window.Retro);
