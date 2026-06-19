/* =========================================================================
   game.js — Boucle, déplacement à la grille, caméra, dialogues, rencontres
   ========================================================================= */

const screen = document.getElementById('screen');
const ctx = screen.getContext('2d');
ctx.imageSmoothingEnabled = false;

const VIEW_W = 15, VIEW_H = 11;       // tuiles visibles
const BB_W = VIEW_W * TILE, BB_H = VIEW_H * TILE; // 240x176
const SCALE = 3;

const bb = document.createElement('canvas');
bb.width = BB_W; bb.height = BB_H;
const bx = bb.getContext('2d');
bx.imageSmoothingEnabled = false;

/* ---------------- État du jeu ---------------- */
const game = {
  mode: 'title',          // title | world | dialogue | battle | win
  mapKey: 'overworld',
  map: null,
  stones: 0,
  captureStones: 0,
  flags: {},
  party: [],
};

const player = {
  px: 0, py: 0, tx: 0, ty: 0,
  dir: 'down', moving: false,
  fromX: 0, fromY: 0, toX: 0, toY: 0, prog: 0,
  parity: false, step: 0,
};

let battle = null;
let frame = 0;
let toast = null, toastT = 0;
function showToast(t, d = 150) { toast = t; toastT = d; }

/* dialogue overworld */
const dlg = { active: false, lines: [], full: '', shown: 0, typing: false, name: '', onDone: null };

/* ---------------- Entrées ---------------- */
const keys = new Set();
const DIRS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', z: 'up', s: 'down', q: 'left', d: 'right', w: 'up', a: 'left' };

window.addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (DIRS[k] || [' ', 'e', 'x', 'Enter', 'Escape'].includes(k)) e.preventDefault();
  if (DIRS[k]) keys.add(DIRS[k]);
  if (e.repeat) return;
  onPress(k);
});
window.addEventListener('keyup', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (DIRS[k]) keys.delete(DIRS[k]);
});

function onPress(k) {
  const confirm = (k === ' ' || k === 'e' || k === 'Enter');
  if (game.mode === 'title') { if (confirm) startGame(); return; }
  if (game.mode === 'win') { if (confirm) startGame(); return; }
  if (game.mode === 'battle') { battle.handleKey(k); return; }
  if (game.mode === 'dialogue') { if (confirm || k === 'x' || k === 'Escape') advanceDialogue(); return; }
  if (game.mode === 'world') {
    if (confirm) interact();
  }
}

/* ---------------- Chargement de carte ---------------- */
function loadMap(key, tx, ty, dir) {
  game.mapKey = key;
  game.map = MAPS[key];
  player.tx = tx; player.ty = ty;
  player.px = tx * TILE; player.py = ty * TILE;
  player.moving = false; player.prog = 0; player.step = 0;
  if (dir) player.dir = dir;
}

/* ---------------- Collisions ---------------- */
function inBounds(m, tx, ty) {
  return ty >= 0 && ty < m.tiles.length && tx >= 0 && tx < m.tiles[0].length;
}
function tileAt(m, tx, ty) { return inBounds(m, tx, ty) ? m.tiles[ty][tx] : '#'; }

function objectSolid(m, tx, ty) {
  // bâtiments (sauf la porte)
  for (const b of m.buildings || []) {
    const d = buildingDoor(b);
    if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) {
      if (!(tx === d.x && ty === d.y)) return true;
    }
  }
  // barrière magique
  if (m.gate && game.stones < 3 && tx === m.gate.x && ty === m.gate.y) return true;
  // boss
  if (m.boss && !game.flags.bossDefeated && tx === m.boss.x && ty === m.boss.y) return true;
  // PNJ
  for (const n of m.npcs || []) if (n.x === tx && n.y === ty) return true;
  return false;
}

function isSolid(m, tx, ty) {
  if (!inBounds(m, tx, ty)) return true;
  if (SOLID_TILES.has(tileAt(m, tx, ty))) return true;
  return objectSolid(m, tx, ty);
}

/* ---------------- Déplacement ---------------- */
const DELTA = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function updateWorld() {
  if (player.moving) {
    player.prog += 2; // px/frame (16 px en 8 frames)
    const [dx, dy] = DELTA[player.dir];
    player.px = player.fromX + dx * player.prog;
    player.py = player.fromY + dy * player.prog;
    player.step = (player.prog < 8) ? (player.parity ? 1 : 2) : (player.parity ? 2 : 1);
    if (player.prog >= TILE) {
      player.px = player.toX * TILE; player.py = player.toY * TILE;
      player.tx = player.toX; player.ty = player.toY;
      player.moving = false; player.step = 0;
      onArrive();
    }
    return;
  }
  // choisir une direction tenue
  let dir = null;
  for (const d of ['up', 'down', 'left', 'right']) if (keys.has(d)) { dir = d; break; }
  if (!dir) { player.step = 0; return; }
  player.dir = dir;
  const [dx, dy] = DELTA[dir];
  const ntx = player.tx + dx, nty = player.ty + dy;
  if (!isSolid(game.map, ntx, nty)) {
    player.moving = true; player.prog = 0;
    player.fromX = player.px; player.fromY = player.py;
    player.toX = ntx; player.toY = nty;
    player.parity = !player.parity;
  }
}

function onArrive() {
  const m = game.map;
  // ramasser un objet
  for (let i = 0; i < (m.items || []).length; i++) {
    const it = m.items[i];
    if (it.x === player.tx && it.y === player.ty) {
      collectItem(it); m.items.splice(i, 1); return;
    }
  }
  // portes de bâtiments
  for (const b of m.buildings || []) {
    const d = buildingDoor(b);
    if (player.tx === d.x && player.ty === d.y && b.warp) { doWarp(b.warp); return; }
  }
  // warps explicites
  for (const wp of m.warps || []) {
    if (wp.x === player.tx && wp.y === player.ty) { doWarp(wp); return; }
  }
  // rencontre dans les hautes herbes
  if (GRASS_TILES.has(tileAt(m, player.tx, player.ty)) && (m.encounters || []).length) {
    if (Math.random() < (m.encounterRate || 0.1)) startWildBattle();
  }
}

function doWarp(wp) { loadMap(wp.map, wp.tx, wp.ty, wp.dir); showToast('— ' + MAPS[wp.map].name + ' —', 90); }

function collectItem(it) {
  if (it.kind === 'stone') {
    game.stones++;
    showToast('✦ ' + it.label + ' ! (' + game.stones + '/3)', 220);
    if (game.stones >= 3) showToast('Les 3 Pierres de Fée brillent ! La barrière du sud s’efface...', 280);
  } else if (it.kind === 'capture') {
    game.captureStones += (it.amount || 1);
    showToast('Tu obtiens des Pierres de Capture.');
  }
}

/* ---------------- Interaction ---------------- */
function interact() {
  if (player.moving) return;
  const [dx, dy] = DELTA[player.dir];
  const fx = player.tx + dx, fy = player.ty + dy;
  const m = game.map;

  for (const n of m.npcs || []) {
    if (n.x === fx && n.y === fy) {
      if (n.facing) n.facing = opposite(player.dir);
      startDialogue(n.name, n.dialogue, () => npcEffect(n));
      return;
    }
  }
  for (const sg of m.signs || []) {
    if (sg.x === fx && sg.y === fy) { startDialogue('Panneau', [sg.text], null); return; }
  }
  if (m.boss && !game.flags.bossDefeated && m.boss.x === fx && m.boss.y === fy) {
    startBossBattle();
  }
}
function opposite(d) { return { up: 'down', down: 'up', left: 'right', right: 'left' }[d]; }

function npcEffect(n) {
  if (n.heal) {
    for (const c of game.party) c.hp = c.maxHp;
    showToast('Tes créatures sont soignées ! ❤');
  }
  if (n.gift && !game.flags[n.gift.flag]) {
    game.flags[n.gift.flag] = true;
    if (n.gift.type === 'capture') game.captureStones += n.gift.amount;
    showToast('Tu reçois ' + n.gift.amount + ' Pierres de Capture !', 200);
  }
}

/* ---------------- Dialogue ---------------- */
function startDialogue(name, lines, onDone) {
  game.mode = 'dialogue';
  dlg.active = true; dlg.name = name; dlg.lines = lines.slice();
  dlg.onDone = onDone; dlg.full = dlg.lines.shift(); dlg.shown = 0; dlg.typing = true;
}
function advanceDialogue() {
  if (dlg.typing) { dlg.shown = dlg.full.length; dlg.typing = false; return; }
  if (dlg.lines.length) { dlg.full = dlg.lines.shift(); dlg.shown = 0; dlg.typing = true; return; }
  dlg.active = false; game.mode = 'world';
  const cb = dlg.onDone; dlg.onDone = null; if (cb) cb();
}

/* ---------------- Combats ---------------- */
function weightedPick(list) {
  let total = 0; for (const e of list) total += e.weight;
  let r = Math.random() * total;
  for (const e of list) { r -= e.weight; if (r <= 0) return e; }
  return list[0];
}
function startWildBattle() {
  const e = weightedPick(game.map.encounters);
  const lv = e.min + Math.floor(Math.random() * (e.max - e.min + 1));
  const enemy = makeCreature(e.species, lv);
  game.mode = 'battle';
  battle = new Battle(game.party, enemy, {
    captureStones: game.captureStones,
    onEnd: (res) => endBattle(res),
  });
}
function startBossBattle() {
  const enemy = makeCreature(game.map.boss.species, game.map.boss.level);
  game.mode = 'battle';
  battle = new Battle(game.party, enemy, {
    isBoss: true, captureStones: game.captureStones,
    onEnd: (res) => endBattle(res),
  });
}
function endBattle(res) {
  game.captureStones -= battle.spentStones;
  if (game.captureStones < 0) game.captureStones = 0;

  if (res === 'bosswin') {
    game.flags.bossDefeated = true;
    game.mode = 'win';
    battle = null;
    return;
  }
  if (res === 'lose') {
    for (const c of game.party) c.hp = c.maxHp;
    battle = null;
    loadMap('maison', 5, 6, 'down');
    game.mode = 'world';
    showToast('Tu reprends connaissance chez toi... Tes créatures sont soignées.', 220);
    return;
  }
  // win / caught / fled
  battle = null;
  game.mode = 'world';
}

/* ---------------- Rendu monde ---------------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function renderWorld() {
  const m = game.map;
  const mapWpx = m.tiles[0].length * TILE, mapHpx = m.tiles.length * TILE;
  let camX = Math.round(player.px + 8 - BB_W / 2);
  let camY = Math.round(player.py + 8 - BB_H / 2);
  camX = mapWpx <= BB_W ? Math.round((mapWpx - BB_W) / 2) : clamp(camX, 0, mapWpx - BB_W);
  camY = mapHpx <= BB_H ? Math.round((mapHpx - BB_H) / 2) : clamp(camY, 0, mapHpx - BB_H);

  const animF = Math.floor(frame / 28) % 2;

  // fond (au cas où la carte est plus petite que la vue)
  bx.fillStyle = '#3a2a18'; bx.fillRect(0, 0, BB_W, BB_H);

  const c0 = Math.floor(camX / TILE), r0 = Math.floor(camY / TILE);
  for (let ry = -1; ry <= VIEW_H; ry++) {
    for (let rx = -1; rx <= VIEW_W; rx++) {
      const tx = c0 + rx, ty = r0 + ry;
      if (!inBounds(m, tx, ty)) continue;
      bx.drawImage(getTile(m.tiles[ty][tx], animF), tx * TILE - camX, ty * TILE - camY);
    }
  }

  // objets triés par profondeur
  const draws = [];
  for (const b of m.buildings || [])
    draws.push({ y: (b.y + b.h) * TILE, fn: () => drawBuilding(bx, b.x * TILE - camX, b.y * TILE - camY, b.w, b.h, b.style) });
  for (const it of m.items || [])
    draws.push({ y: it.y * TILE + TILE, fn: () => drawWorldItem(bx, it.x * TILE - camX, it.y * TILE - camY, it.kind, frame) });
  for (const sg of m.signs || [])
    draws.push({ y: sg.y * TILE + TILE, fn: () => drawSignPost(bx, sg.x * TILE - camX, sg.y * TILE - camY) });
  if (m.gate && game.stones < 3)
    draws.push({ y: m.gate.y * TILE + TILE, fn: () => drawGate(bx, m.gate.x * TILE - camX, m.gate.y * TILE - camY, frame) });
  if (m.boss && !game.flags.bossDefeated)
    draws.push({ y: m.boss.y * TILE + TILE, fn: () => drawCreatureSprite(bx, m.boss.species, m.boss.x * TILE - camX + 8, m.boss.y * TILE - camY + 6, 5, false) });
  for (const n of m.npcs || [])
    draws.push({ y: n.y * TILE + TILE, fn: () => drawTrainer(bx, n.x * TILE - camX, n.y * TILE - camY, PALETTES[n.pal] || PALETTES.ancien, n.facing || 'down', 0) });
  draws.push({ y: player.py + TILE, fn: () => drawTrainer(bx, Math.round(player.px - camX), Math.round(player.py - camY), PALETTES.hero, player.dir, player.step) });

  draws.sort((a, b) => a.y - b.y);
  for (const d of draws) d.fn();

  // blit vers l'écran principal
  ctx.drawImage(bb, 0, 0, BB_W, BB_H, 0, 0, 720, 528);
}

function drawSignPost(c, x, y) {
  c.fillStyle = '#7a4f28'; c.fillRect(x + 7, y + 8, 3, 7);
  c.fillStyle = '#caa15e'; c.fillRect(x + 3, y + 3, 11, 6);
  c.fillStyle = '#5e4128'; c.fillRect(x + 4, y + 4, 9, 1); c.fillRect(x + 4, y + 6, 6, 1);
}

/* ---------------- HUD / overlays (pleine résolution) ---------------- */
function drawDialogueBox() {
  const x = 16, y = 528 - 116, w = 720 - 32, h = 100;
  ctx.fillStyle = '#f8f8f0'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#384048'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.strokeStyle = '#a0a8b0'; ctx.lineWidth = 2; ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  ctx.textAlign = 'left';
  if (dlg.name && dlg.name !== 'Panneau') {
    ctx.fillStyle = '#d83b3b'; ctx.font = 'bold 18px "Trebuchet MS",sans-serif';
    ctx.fillText(dlg.name, x + 24, y + 28);
  }
  ctx.fillStyle = '#303840'; ctx.font = '21px "Trebuchet MS",sans-serif';
  const t = dlg.full.substring(0, Math.floor(dlg.shown));
  wrapText(t, x + 24, y + 56, 660, 28);
  if (!dlg.typing) {
    ctx.fillStyle = '#d83b3b'; ctx.font = '18px sans-serif';
    ctx.fillText('▼', x + w - 36, y + h - 16);
  }
}
function wrapText(t, x, y, maxW, lh) {
  const words = t.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  ctx.fillText(line, x, yy);
}

function drawHud() {
  ctx.fillStyle = 'rgba(20,28,24,.72)'; ctx.fillRect(10, 10, 250, 56);
  ctx.strokeStyle = '#d8b04a'; ctx.lineWidth = 2; ctx.strokeRect(11, 11, 248, 54);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 16px "Trebuchet MS",sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('✦ Pierres de Fée : ' + game.stones + '/3', 24, 32);
  ctx.fillText('◈ Captures : ' + game.captureStones + '   ⛊ Équipe : ' + game.party.length, 24, 54);
}

function drawToast() {
  if (!toast) return;
  ctx.font = 'bold 18px "Trebuchet MS",sans-serif';
  const w = ctx.measureText(toast).width + 36;
  const x = (720 - w) / 2;
  ctx.fillStyle = 'rgba(20,28,24,.85)'; ctx.fillRect(x, 76, w, 34);
  ctx.strokeStyle = '#d8b04a'; ctx.lineWidth = 2; ctx.strokeRect(x, 76, w, 34);
  ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center';
  ctx.fillText(toast, 360, 99);
}

function drawTitle() {
  const g = ctx.createLinearGradient(0, 0, 0, 528);
  g.addColorStop(0, '#16321f'); g.addColorStop(1, '#07110b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 720, 528);
  // créatures décoratives
  drawCreatureSprite(ctx, 'bayard', 180, 250, 16, false);
  drawCreatureSprite(ctx, 'follet', 540, 230, 12, false);
  drawCreatureSprite(ctx, 'sanglier_maudit', 360, 410, 12, false);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#d8b04a'; ctx.font = 'bold 44px "Trebuchet MS",sans-serif';
  ctx.fillText('Légendes des Ardennes', 360, 90);
  ctx.fillStyle = '#cfe8c0'; ctx.font = 'italic 20px "Trebuchet MS",sans-serif';
  ctx.fillText('Version Pokémon', 360, 122);
  ctx.fillStyle = '#fff'; ctx.font = '20px "Trebuchet MS",sans-serif';
  if (Math.floor(frame / 30) % 2 === 0)
    ctx.fillText('Appuie sur Espace pour commencer', 360, 470);
  ctx.font = '14px "Trebuchet MS",sans-serif'; ctx.fillStyle = '#9ab28f';
  ctx.fillText('Flèches/ZQSD : marcher · Espace/E : action · X : retour', 360, 502);
  ctx.textAlign = 'left';
}

function drawWin() {
  ctx.fillStyle = '#07110b'; ctx.fillRect(0, 0, 720, 528);
  drawCreatureSprite(ctx, 'bayard', 360, 250, 22, false);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d8b04a'; ctx.font = 'bold 38px "Trebuchet MS",sans-serif';
  ctx.fillText('🐎 Bayard est libéré !', 360, 90);
  ctx.fillStyle = '#e8e0c8'; ctx.font = '19px "Trebuchet MS",sans-serif';
  wrapTextCentered([
    'Le Sanglier Maudit s’effondre dans un éclat de lumière.',
    'Bayard, le cheval-fée, galope de nouveau sur les crêtes des Ardennes.',
    'La malédiction est brisée. Ta légende est née, jeune dresseur !',
  ], 360, 380, 30);
  ctx.fillStyle = '#fff'; ctx.font = '18px "Trebuchet MS",sans-serif';
  if (Math.floor(frame / 30) % 2 === 0) ctx.fillText('Appuie sur Espace pour rejouer', 360, 470);
  ctx.textAlign = 'left';
}
function wrapTextCentered(lines, cx, y, lh) {
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lh));
}

/* ---------------- Boucle ---------------- */
function loop() {
  frame++;
  if (toastT > 0) toastT--; else toast = null;

  if (game.mode === 'world') updateWorld();
  if (game.mode === 'battle' && battle) battle.update();

  if (game.mode === 'title') { drawTitle(); }
  else if (game.mode === 'win') { drawWin(); }
  else if (game.mode === 'battle' && battle) { battle.draw(ctx); }
  else {
    renderWorld();
    drawHud();
    if (game.mode === 'dialogue') drawDialogueBox();
    drawToast();
  }
  requestAnimationFrame(loop);
}

/* ---------------- Démarrage ---------------- */
function startGame() {
  game.stones = 0; game.captureStones = 0; game.flags = {};
  game.party = [makeCreature('follet', 5)];
  // réinitialise les objets ramassables des cartes
  resetItems();
  loadMap('overworld', MAPS.overworld.start.x, MAPS.overworld.start.y, MAPS.overworld.start.dir);
  game.mode = 'world';
  showToast('Va voir l’Ancien dans la grande maison à toit rouge !', 240);
}

// sauvegarde des items d'origine pour pouvoir rejouer
const ORIGINAL_ITEMS = {};
for (const k in MAPS) ORIGINAL_ITEMS[k] = (MAPS[k].items || []).map((o) => ({ ...o }));
function resetItems() {
  for (const k in MAPS) MAPS[k].items = ORIGINAL_ITEMS[k].map((o) => ({ ...o }));
}

loop();
