/* =========================================================================
   game.js — Boucle de jeu, état, transitions, combat, dialogues, HUD
   ========================================================================= */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

/* ---------------------------- État global ---------------------------- */
const state = {
  screen: '1,1',
  stones: 0,
  rubies: 0,
  cutBushes: new Set(),  // "screen:tx,ty"
  collected: new Set(),  // ids d'objets ramassés
  defeated: new Set(),   // "screen:index" d'ennemis vaincus
  running: false,
  won: false,
};

let player = new Player(7 * TILE, 5 * TILE);
let enemies = [];
let items = [];
let npcs = [];
let signs = [];
let frame = 0;

/* Dialogue */
let dialogueLines = null;
let dialogueIndex = 0;

/* Toast (message éphémère en haut de l'écran) */
let toast = null, toastTimer = 0;
function showToast(msg, dur = 150) { toast = msg; toastTimer = dur; }

/* ---------------------------- Entrées clavier ---------------------------- */
const input = { up: false, down: false, left: false, right: false };
const justPressed = {};

const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  z: 'up', s: 'down', q: 'left', d: 'right',
  w: 'up', a: 'left',
};

window.addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (KEYMAP[k]) { input[KEYMAP[k]] = true; e.preventDefault(); }
  if ([' ', 'x', 'e', 'Enter'].includes(k)) e.preventDefault();
  if (!e.repeat) justPressed[k] = true;
});

window.addEventListener('keyup', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (KEYMAP[k]) input[KEYMAP[k]] = false;
});

function consumePress(...keys) {
  for (const k of keys) {
    if (justPressed[k]) { justPressed[k] = false; return true; }
  }
  return false;
}

/* ---------------------------- Chargement d'écran ---------------------------- */
function loadScreen(key) {
  state.screen = key;
  const data = SCREENS[key] || { npcs: [], items: [], enemies: [], signs: [] };

  npcs = (data.npcs || []).slice();
  signs = (data.signs || []).slice();

  items = (data.items || []).filter((it) => !state.collected.has(it.id));

  enemies = [];
  (data.enemies || []).forEach((e, i) => {
    const dkey = key + ':' + i;
    if (!state.defeated.has(dkey)) {
      const en = new Enemy(e.type, e.x, e.y);
      en.dkey = dkey;
      enemies.push(en);
    }
  });

  // Boss de la clairière : apparaît une fois les 3 Pierres réunies
  if (data.boss && state.stones >= 3 && !state.defeated.has(key + ':boss')) {
    const boss = new Enemy(data.boss.type, data.boss.x, data.boss.y);
    boss.dkey = key + ':boss';
    enemies.push(boss);
    showToast('⚠ Le Sanglier Maudit surgit de la clairière !', 200);
  }

  showToast('— ' + (data.name || '') + ' —', 110);
}

/* ---------------------------- Transitions ---------------------------- */
function tryTransition() {
  const [col, row] = state.screen.split(',').map(Number);
  const m = 4;
  let dir = null;
  if (player.y < m) dir = 'up';
  else if (player.y + player.h > ROWS * TILE - m) dir = 'down';
  else if (player.x < m) dir = 'left';
  else if (player.x + player.w > COLS * TILE - m) dir = 'right';
  if (!dir) return;

  const key = neighborKey(col, row, dir);
  if (!MAPS[key]) return;

  loadScreen(key);
  if (dir === 'up') player.y = (ROWS - 2) * TILE;
  if (dir === 'down') player.y = 1 * TILE;
  if (dir === 'left') player.x = (COLS - 2) * TILE;
  if (dir === 'right') player.x = 1 * TILE;
}

/* ---------------------------- Dialogues ---------------------------- */
function startDialogue(name, lines) {
  dialogueLines = lines;
  dialogueIndex = 0;
  document.getElementById('dialogue-name').textContent = name;
  document.getElementById('dialogue-text').textContent = lines[0];
  document.getElementById('dialogue').classList.remove('hidden');
}
function advanceDialogue() {
  dialogueIndex++;
  if (dialogueIndex >= dialogueLines.length) {
    dialogueLines = null;
    document.getElementById('dialogue').classList.add('hidden');
  } else {
    document.getElementById('dialogue-text').textContent = dialogueLines[dialogueIndex];
  }
}

/* Interaction avec PNJ / panneaux */
function tryInteract() {
  const px = player.cx, py = player.cy;
  for (const npc of npcs) {
    const nx = npc.x * TILE + TILE / 2, ny = npc.y * TILE + TILE / 2;
    if (Math.hypot(px - nx, py - ny) < TILE * 1.4) {
      startDialogue(npc.name, npc.dialogue);
      return true;
    }
  }
  for (const sg of signs) {
    const sx = sg.x * TILE + TILE / 2, sy = sg.y * TILE + TILE / 2;
    if (Math.hypot(px - sx, py - sy) < TILE * 1.3) {
      startDialogue('Panneau', [sg.text]);
      return true;
    }
  }
  return false;
}

/* ---------------------------- Combat & ramassage ---------------------------- */
function handleSword() {
  const sb = player.swordBox();
  if (!sb || player.attackTimer !== 15) return; // ne touche qu'une fois par coup

  // Couper les buissons
  const map = MAPS[state.screen];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      if (map[ty][tx] === 'b') {
        const tileBox = { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE };
        if (rectsOverlap(sb, tileBox)) {
          state.cutBushes.add(state.screen + ':' + tx + ',' + ty);
        }
      }
    }
  }

  // Frapper les ennemis
  for (const en of enemies) {
    if (rectsOverlap(sb, en.box())) en.hurt(1);
  }
}

function pickupItems() {
  const pBox = { x: player.x, y: player.y, w: player.w, h: player.h };
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    const iBox = { x: it.x * TILE + 10, y: it.y * TILE + 10, w: TILE - 20, h: TILE - 20 };
    if (rectsOverlap(pBox, iBox)) {
      collectItem(it);
      items.splice(i, 1);
    }
  }
}

function collectItem(it) {
  state.collected.add(it.id);
  if (it.type === 'heart') {
    player.hp = Math.min(player.maxHp, player.hp + 2);
    showToast('❤ Cœur retrouvé !');
  } else if (it.type === 'ruby') {
    state.rubies++;
    showToast('💎 Rubis des Ardennes (+1)');
  } else if (it.type === 'stone') {
    state.stones++;
    showToast('✦ ' + it.label + ' obtenue ! (' + state.stones + '/3)', 200);
    if (state.stones >= 3) {
      showToast('Les rochers scellés du village s’ouvrent... La clairière t’attend.', 260);
    }
  }
}

/* ---------------------------- Fin de partie ---------------------------- */
function gameOver(victory) {
  state.running = false;
  state.won = victory;
  const end = document.getElementById('end-screen');
  document.getElementById('end-title').textContent = victory ? '🐎 Bayard est libéré !' : '☠ Tu es tombé...';
  document.getElementById('end-text').textContent = victory
    ? 'Le Sanglier Maudit s’effondre dans un éclat de lumière. Le grand cheval Bayard surgit de la clairière et galope vers les crêtes des Ardennes. La forêt respire de nouveau. Ta légende est née.'
    : 'Les ombres de la forêt ont eu raison de toi. Mais les légendes ne meurent jamais... Reprends ton épée et retente ta chance.';
  end.classList.remove('hidden');
}

/* ---------------------------- Boucle principale ---------------------------- */
function update() {
  frame++;
  if (toastTimer > 0) toastTimer--; else toast = null;

  // Dialogue ouvert : on gèle le monde
  if (dialogueLines) {
    if (consumePress(' ', 'e', 'Enter', 'x')) advanceDialogue();
    return;
  }

  // Interaction
  if (consumePress('e')) { if (tryInteract()) return; }

  // Attaque
  if (consumePress(' ', 'x')) player.attack();

  player.update(input, MAPS[state.screen], state);
  handleSword();

  for (const en of enemies) en.update(player, MAPS[state.screen], state);

  // Contact ennemi -> dégâts + recul
  const pBox = { x: player.x, y: player.y, w: player.w, h: player.h };
  for (const en of enemies) {
    if (rectsOverlap(pBox, en.box())) {
      player.hurt(en.contact);
      const ang = Math.atan2(player.cy - en.cy, player.cx - en.cx);
      player.x += Math.cos(ang) * 14;
      player.y += Math.sin(ang) * 14;
    }
  }

  // Retrait des ennemis vaincus
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].dead) {
      state.defeated.add(enemies[i].dkey);
      if (enemies[i].type === 'boss') { gameOver(true); return; }
      state.rubies++;
      enemies.splice(i, 1);
    }
  }

  pickupItems();
  tryTransition();

  if (player.hp <= 0) gameOver(false);
}

function drawHUD() {
  // cadre semi-transparent
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(8, 8, 250, 36);

  // cœurs (1 cœur = 2 pv)
  for (let i = 0; i < player.maxHp / 2; i++) {
    const hx = 18 + i * 26, hy = 26;
    const full = player.hp >= (i + 1) * 2;
    const half = !full && player.hp === i * 2 + 1;
    ctx.fillStyle = (full || half) ? '#e23b5a' : '#4a1c26';
    ctx.beginPath();
    ctx.arc(hx - 4, hy - 3, 5, 0, Math.PI * 2);
    ctx.arc(hx + 4, hy - 3, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 9, hy);
    ctx.lineTo(hx, hy + 9);
    ctx.lineTo(hx + 9, hy);
    ctx.fill();
    if (half) { // moitié grise
      ctx.fillStyle = '#4a1c26';
      ctx.fillRect(hx, hy - 9, 10, 20);
    }
  }

  // pierres
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('✦ ' + state.stones + '/3', 150, 31);
  ctx.fillText('💎 ' + state.rubies, 210, 31);
}

function drawToast() {
  if (!toast) return;
  ctx.font = 'bold 16px sans-serif';
  const w = ctx.measureText(toast).width + 28;
  const x = (canvas.width - w) / 2;
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  ctx.fillRect(x, 50, w, 30);
  ctx.strokeStyle = '#d8b04a';
  ctx.strokeRect(x, 50, w, 30);
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(toast, canvas.width / 2, 70);
  ctx.textAlign = 'left';
}

function render() {
  drawWorld(ctx, MAPS[state.screen], frame, state);

  // tri par profondeur (y) pour les sprites
  const sprites = [];
  for (const it of items) sprites.push({ y: it.y * TILE, draw: () => drawItem(ctx, it, frame) });
  for (const npc of npcs) sprites.push({ y: npc.y * TILE, draw: () => drawNpc(ctx, npc, frame) });
  for (const en of enemies) sprites.push({ y: en.y, draw: () => en.draw(ctx) });
  sprites.push({ y: player.y, draw: () => player.draw(ctx) });
  sprites.sort((a, b) => a.y - b.y);
  for (const s of sprites) s.draw();

  drawHUD();
  drawToast();
}

function loop() {
  if (state.running) update();
  render();
  requestAnimationFrame(loop);
}

/* ---------------------------- Démarrage / Rejouer ---------------------------- */
function startGame() {
  state.screen = '1,1';
  state.stones = 0;
  state.rubies = 0;
  state.cutBushes = new Set();
  state.collected = new Set();
  state.defeated = new Set();
  state.won = false;

  player = new Player(7 * TILE, 5 * TILE);
  loadScreen('1,1');

  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  state.running = true;
}

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);

// Premier rendu (écran titre visible par-dessus)
loadScreen('1,1');
loop();
