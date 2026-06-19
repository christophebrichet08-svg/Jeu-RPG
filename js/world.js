/* =========================================================================
   world.js — Rendu des tuiles et collisions
   ========================================================================= */

/* Dessine un petit motif répétable d'herbe pour un fond de tuile */
function fillGrass(ctx, x, y, t) {
  ctx.fillStyle = '#3f7d3a';
  ctx.fillRect(x, y, t, t);
  ctx.fillStyle = '#478a40';
  for (let i = 0; i < 5; i++) {
    const gx = x + ((i * 13 + 7) % t);
    const gy = y + ((i * 23 + 11) % t);
    ctx.fillRect(gx, gy, 3, 3);
  }
}

function drawTree(ctx, x, y, t) {
  fillGrass(ctx, x, y, t);
  // tronc
  ctx.fillStyle = '#5a3a1c';
  ctx.fillRect(x + t * 0.42, y + t * 0.55, t * 0.16, t * 0.4);
  // feuillage
  const cx = x + t / 2, cy = y + t * 0.42;
  ctx.fillStyle = '#1f5d28';
  ctx.beginPath();
  ctx.arc(cx, cy, t * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c7a36';
  ctx.beginPath();
  ctx.arc(cx - t * 0.12, cy - t * 0.08, t * 0.2, 0, Math.PI * 2);
  ctx.arc(cx + t * 0.14, cy + t * 0.02, t * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawWater(ctx, x, y, t, frame) {
  ctx.fillStyle = '#2b6fb0';
  ctx.fillRect(x, y, t, t);
  ctx.fillStyle = '#3f87cf';
  const off = Math.sin((frame / 18) + (x + y) / 40) * 3;
  for (let r = 0; r < 3; r++) {
    ctx.fillRect(x + 6, y + 10 + r * 14 + off, t - 12, 3);
  }
}

function drawRock(ctx, x, y, t) {
  fillGrass(ctx, x, y, t);
  ctx.fillStyle = '#6e6e76';
  ctx.beginPath();
  ctx.moveTo(x + 6, y + t - 6);
  ctx.lineTo(x + t * 0.3, y + 8);
  ctx.lineTo(x + t * 0.7, y + 10);
  ctx.lineTo(x + t - 6, y + t - 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a8a92';
  ctx.fillRect(x + t * 0.34, y + 14, t * 0.3, 6);
}

function drawPath(ctx, x, y, t) {
  ctx.fillStyle = '#b79b6b';
  ctx.fillRect(x, y, t, t);
  ctx.fillStyle = '#a98c5a';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(x + ((i * 17 + 5) % t), y + ((i * 29 + 9) % t), 4, 4);
  }
}

function drawBush(ctx, x, y, t) {
  fillGrass(ctx, x, y, t);
  ctx.fillStyle = '#236b2c';
  ctx.beginPath();
  ctx.arc(x + t * 0.35, y + t * 0.6, t * 0.24, 0, Math.PI * 2);
  ctx.arc(x + t * 0.65, y + t * 0.6, t * 0.24, 0, Math.PI * 2);
  ctx.arc(x + t * 0.5, y + t * 0.42, t * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f8a39';
  ctx.fillRect(x + t * 0.45, y + t * 0.4, 5, 5);
}

function drawTallGrass(ctx, x, y, t) {
  fillGrass(ctx, x, y, t);
  ctx.strokeStyle = '#2c6e2c';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const gx = x + 8 + i * 9;
    ctx.beginPath();
    ctx.moveTo(gx, y + t - 6);
    ctx.lineTo(gx - 3, y + t * 0.4);
    ctx.stroke();
  }
}

function drawHouse(ctx, x, y, t) {
  ctx.fillStyle = '#7c5a3a';
  ctx.fillRect(x, y, t, t);
  ctx.fillStyle = '#5e4128';
  for (let r = 0; r < 4; r++) ctx.fillRect(x, y + r * 12, t, 2);
  ctx.fillStyle = '#8a6a47';
  for (let c = 0; c < 4; c++) ctx.fillRect(x + c * 12, y, 2, t);
}

function drawDoor(ctx, x, y, t) {
  drawHouse(ctx, x, y, t);
  ctx.fillStyle = '#2a1c10';
  ctx.fillRect(x + t * 0.28, y + t * 0.2, t * 0.44, t * 0.8);
  ctx.fillStyle = '#d8b04a';
  ctx.fillRect(x + t * 0.6, y + t * 0.55, 4, 4);
}

function drawBridge(ctx, x, y, t) {
  ctx.fillStyle = '#2b6fb0';
  ctx.fillRect(x, y, t, t);
  ctx.fillStyle = '#9c6b3a';
  ctx.fillRect(x, y + 4, t, t - 8);
  ctx.fillStyle = '#7a4f28';
  for (let i = 0; i < 5; i++) ctx.fillRect(x + i * 10, y + 4, 2, t - 8);
}

function drawFlower(ctx, x, y, t) {
  fillGrass(ctx, x, y, t);
  const cx = x + t / 2, cy = y + t / 2;
  ctx.fillStyle = '#e85d8a';
  for (let a = 0; a < 4; a++) {
    const ang = (a / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * 6, cy + Math.sin(ang) * 6, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f5d442';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawSign(ctx, x, y, t) {
  fillGrass(ctx, x, y, t);
  ctx.fillStyle = '#7a4f28';
  ctx.fillRect(x + t * 0.46, y + t * 0.4, 5, t * 0.5);
  ctx.fillStyle = '#caa15e';
  ctx.fillRect(x + t * 0.2, y + t * 0.22, t * 0.6, t * 0.3);
  ctx.fillStyle = '#5e4128';
  ctx.fillRect(x + t * 0.28, y + t * 0.3, t * 0.44, 3);
  ctx.fillRect(x + t * 0.28, y + t * 0.38, t * 0.3, 3);
}

function drawSealedRock(ctx, x, y, t, frame) {
  drawRock(ctx, x, y, t);
  // runes scintillantes
  const a = 0.4 + Math.abs(Math.sin(frame / 25)) * 0.5;
  ctx.fillStyle = `rgba(120, 200, 255, ${a})`;
  ctx.fillRect(x + t * 0.42, y + 6, 4, t - 12);
  ctx.fillRect(x + 6, y + t * 0.42, t - 12, 4);
}

/* Rend une tuile selon son caractère */
function drawTile(ctx, ch, x, y, frame, state) {
  switch (ch) {
    case 'T': drawTree(ctx, x, y, TILE); break;
    case 'W': drawWater(ctx, x, y, TILE, frame); break;
    case 'R': drawRock(ctx, x, y, TILE); break;
    case 'P': drawPath(ctx, x, y, TILE); break;
    case 'B': drawBridge(ctx, x, y, TILE); break;
    case 'b': drawBush(ctx, x, y, TILE); break;
    case '~': drawTallGrass(ctx, x, y, TILE); break;
    case 'h': drawHouse(ctx, x, y, TILE); break;
    case 'd': drawDoor(ctx, x, y, TILE); break;
    case 'f': drawFlower(ctx, x, y, TILE); break;
    case 's': drawSign(ctx, x, y, TILE); break;
    case 'X': drawSealedRock(ctx, x, y, TILE, frame); break;
    default:  fillGrass(ctx, x, y, TILE); break;
  }
}

/* Renvoie le caractère effectif d'une tuile (buissons coupés, rochers ouverts) */
function effectiveTile(map, tx, ty, state) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return 'T';
  const ch = map[ty][tx];
  const key = state.screen + ':' + tx + ',' + ty;
  if (ch === 'b' && state.cutBushes.has(key)) return '.';
  if (ch === 'X' && state.stones >= 3) return '.';
  return ch;
}

/* Collision : la tuile est-elle solide ? */
function isSolidTile(map, tx, ty, state) {
  return SOLID.has(effectiveTile(map, tx, ty, state));
}

/* Rendu complet de l'écran courant */
function drawWorld(ctx, map, frame, state) {
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = effectiveTile(map, tx, ty, state);
      drawTile(ctx, ch, tx * TILE, ty * TILE, frame, state);
    }
  }
}
