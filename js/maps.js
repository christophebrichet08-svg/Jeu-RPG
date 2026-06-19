/* =========================================================================
   maps.js — Cartes (monde + intérieurs), bâtiments, PNJ, objets, warps
   ========================================================================= */

/* ---- Génération de la carte du monde (dimensions garanties) ---- */
function buildOverworld() {
  const W = 30, H = 26;
  const g = [];
  for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));

  let seed = 1337;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

  // bordures d'arbres
  for (let x = 0; x < W; x++) { g[0][x] = '#'; g[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { g[y][0] = '#'; g[y][W - 1] = '#'; }

  // forêt du nord (rangées 1..7)
  for (let y = 1; y < 8; y++)
    for (let x = 1; x < W - 1; x++) {
      const r = rnd();
      g[y][x] = r < 0.16 ? '#' : (r < 0.4 ? ',' : '.');
    }

  // couloir nord vers le village
  for (let y = 1; y < 10; y++) { g[y][14] = '.'; g[y][15] = '.'; }

  // chemin vers la grotte (rangée 2, vers l'est)
  for (let x = 15; x < W - 2; x++) g[2][x] = '.';
  g[2][W - 4] = 'C';                 // entrée de grotte
  g[3][W - 4] = '.';                 // sortie de grotte (dessous)

  // rivière de la Semois (colonnes 3-4) + bosquet à l'ouest (colonnes 1-2)
  for (let y = 8; y < 21; y++) { g[y][3] = '~'; g[y][4] = '~'; g[y][1] = '.'; g[y][2] = '.'; }
  g[13][3] = 'B'; g[13][4] = 'B'; g[13][5] = '='; // pont

  // montagnes de l'est (rangées 6..18)
  for (let y = 6; y < 19; y++)
    for (let x = W - 6; x < W - 1; x++)
      if (rnd() < 0.72) g[y][x] = '^';

  // hautes herbes au pied des montagnes
  for (let y = 15; y < 19; y++)
    for (let x = W - 10; x < W - 6; x++)
      if (rnd() < 0.6) g[y][x] = ',';

  // routes du village
  for (let x = 6; x < W - 6; x++) g[12][x] = '=';     // route horizontale
  for (let y = 8; y < 21; y++) g[y][15] = '=';         // route verticale

  // clairière du sud (rangées 20..H-2)
  for (let y = 20; y < H - 1; y++)
    for (let x = 9; x < 20; x++)
      if (g[y][x] !== '#') g[y][x] = rnd() < 0.25 ? ',' : (rnd() < 0.2 ? '*' : '.');
  for (let y = 18; y < H - 1; y++) g[y][15] = '=';     // accès clairière

  // tuiles forcées (emplacements d'objets/PNJ : franchissables)
  const force = [[10, 3], [1, 15], [2, 12], [22, 14], [16, 11], [W - 4, 3]];
  for (const [x, y] of force) g[y][x] = '.';

  return g.map((r) => r.join(''));
}

/* ---- Intérieurs ---- */
const LABO = [
  'HHHHHHHHHHHH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffmfffffH',
  'HHHHHHHHHHHH',
];
const MAISON = [
  'HHHHHHHHHHHH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffffffffH',
  'HffffmfffffH',
  'HHHHHHHHHHHH',
];
const CAVE = [
  '^^^^^^^^^^^^^^',
  '^............^',
  '^............^',
  '^............^',
  '^............^',
  '^............^',
  '^............^',
  '^............^',
  '^............^',
  '^.....m......^',
  '^^^^^^^^^^^^^^',
];

/* ---- Définition des cartes ---- */
const MAPS = {
  overworld: {
    name: 'Ardennes',
    tiles: buildOverworld(),
    encounterRate: 0.11,
    encounters: [
      { species: 'follet', min: 3, max: 6, weight: 3 },
      { species: 'sanglier', min: 3, max: 7, weight: 3 },
      { species: 'loup', min: 4, max: 7, weight: 2 },
      { species: 'nuton', min: 3, max: 6, weight: 2 },
    ],
    buildings: [
      { x: 7, y: 9, w: 3, h: 3, style: 'house', warp: { map: 'maison', tx: 5, ty: 6, dir: 'up' } },
      { x: 18, y: 8, w: 4, h: 4, style: 'lab', warp: { map: 'labo', tx: 5, ty: 6, dir: 'up' } },
    ],
    npcs: [
      {
        x: 2, y: 12, pal: 'fee', name: 'Fée de la Semois', facing: 'right',
        dialogue: [
          'Bienvenue, jeune dresseur de légendes.',
          'Les créatures sauvages bondissent des hautes herbes... Affronte-les pour devenir plus fort.',
          'Tiens, prends ces Pierres de Capture : lance-les sur une créature affaiblie pour t’en faire une alliée.',
          'Réunis les trois Pierres de Fée pour ouvrir la voie de la clairière maudite, au sud.',
        ],
        gift: { type: 'capture', amount: 5, flag: 'feeGift' },
      },
      {
        x: 22, y: 14, pal: 'bucheron', name: 'Bûcheron', facing: 'left',
        dialogue: [
          'Hé, l’ami ! La grotte des Nutons est par là, à flanc de montagne.',
          'On y trouve, paraît-il, une Pierre de Fée gardée par un petit lutin.',
        ],
      },
    ],
    items: [
      { x: 10, y: 3, id: 'stone_nord', kind: 'stone', label: 'Pierre de Lune' },
      { x: 1, y: 15, id: 'stone_ouest', kind: 'stone', label: 'Pierre de Rivière' },
    ],
    signs: [
      { x: 16, y: 11, text: 'Village d’Olloy — Nord : la forêt · Ouest : la Semois · Est : la grotte · Sud : la clairière maudite.' },
    ],
    gate: { x: 15, y: 18 },
    boss: { x: 15, y: 22, species: 'sanglier_maudit', level: 15 },
    warps: [
      { x: 26, y: 2, map: 'cave', tx: 6, ty: 8, dir: 'up' },
    ],
    start: { x: 8, y: 13, dir: 'up' },
  },

  labo: {
    name: 'Maison de l’Ancien',
    tiles: LABO,
    interior: true,
    npcs: [
      {
        x: 5, y: 2, pal: 'ancien', name: 'L’Ancien', facing: 'down',
        dialogue: [
          'Ah, te voilà enfin réveillé, courageux enfant.',
          'Le Sanglier Maudit a jeté son ombre sur nos Ardennes et le grand Bayard a disparu.',
          'Ton Follet te suivra fidèlement. Entraîne-le dans les hautes herbes.',
          'Quand tu auras réuni les trois Pierres de Fée, la clairière du sud s’ouvrira. Va, et brise la malédiction !',
        ],
      },
    ],
    items: [],
    signs: [],
    warps: [{ x: 5, y: 7, map: 'overworld', tx: 19, ty: 12, dir: 'down' }],
  },

  maison: {
    name: 'Ta maison',
    tiles: MAISON,
    interior: true,
    npcs: [
      {
        x: 8, y: 3, pal: 'fee', name: 'Maman', facing: 'down',
        dialogue: [
          'Repose-toi quand tu veux, mon enfant : un bon somme soigne toutes tes créatures.',
          'Reviens me voir si tu es blessé !',
        ],
        heal: true,
      },
    ],
    items: [],
    signs: [],
    warps: [{ x: 5, y: 7, map: 'overworld', tx: 8, ty: 12, dir: 'down' }],
  },

  cave: {
    name: 'Grotte des Nutons',
    tiles: CAVE,
    interior: true,
    npcs: [
      {
        x: 7, y: 3, pal: 'nutonpnj', name: 'Nuton', facing: 'down',
        dialogue: [
          'Hihihi ! Un visiteur dans notre grotte !',
          'La Pierre des Profondeurs est à toi, petit dresseur. Tu l’as bien méritée.',
        ],
      },
    ],
    items: [
      { x: 7, y: 5, id: 'stone_grotte', kind: 'stone', label: 'Pierre des Profondeurs' },
    ],
    signs: [],
    warps: [{ x: 6, y: 9, map: 'overworld', tx: 26, ty: 3, dir: 'down' }],
  },
};

/* Position de la porte d'un bâtiment (case du bas, centrée) */
function buildingDoor(b) {
  return { x: b.x + Math.floor((b.w - 1) / 2), y: b.y + b.h - 1 };
}

/* ---- Rendu d'un bâtiment (coords pixel du backbuffer) ---- */
function drawBuilding(ctx, sx, sy, wT, hT, style) {
  const W = wT * 16, Hh = hT * 16;
  const roofH = Math.floor(Hh * 0.45);

  // murs
  px(ctx, sx, sy + roofH, W, Hh - roofH, '#d8c4a0');
  ctx.strokeStyle = '#9a8460';
  ctx.strokeRect(sx + 0.5, sy + roofH + 0.5, W - 1, Hh - roofH - 1);

  // toit (trapèze)
  ctx.fillStyle = style === 'lab' ? '#c0392b' : '#3f7fd0';
  ctx.beginPath();
  ctx.moveTo(sx - 3, sy + roofH);
  ctx.lineTo(sx + W * 0.5, sy);
  ctx.lineTo(sx + W + 3, sy + roofH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = style === 'lab' ? '#9c2b20' : '#2f63a8';
  ctx.fillRect(sx - 3, sy + roofH - 3, W + 6, 3);

  // fenêtres
  ctx.fillStyle = '#8fd0ff';
  const wy = sy + roofH + 5;
  px(ctx, sx + 4, wy, 6, 6, '#8fd0ff');
  px(ctx, sx + W - 10, wy, 6, 6, '#8fd0ff');

  // porte (case du bas, centrée)
  const dx = sx + Math.floor((wT - 1) / 2) * 16 + 2;
  px(ctx, dx, sy + Hh - 16, 12, 16, '#5a3a1c');
  px(ctx, dx + 2, sy + Hh - 14, 8, 14, '#3a2410');
  px(ctx, dx + 8, sy + Hh - 9, 2, 2, '#d8b04a');
}

/* ---- Rendu de la barrière magique (gate) ---- */
function drawGate(ctx, sx, sy, frame) {
  ctx.fillStyle = 'rgba(150,90,200,' + (0.45 + Math.sin(frame / 12) * 0.2) + ')';
  ctx.fillRect(sx + 1, sy - 4, 14, 20);
  ctx.fillStyle = 'rgba(220,180,255,.8)';
  for (let i = 0; i < 3; i++) ctx.fillRect(sx + 2 + i * 5, sy - 2 + ((frame + i * 6) % 16), 2, 3);
}

/* ---- Rendu d'un objet au sol (item) ---- */
function drawWorldItem(ctx, sx, sy, kind, frame) {
  const cy = sy + 8 + Math.sin(frame / 18) * 1.5;
  if (kind === 'stone') {
    const g = ctx.createRadialGradient(sx + 8, cy, 1, sx + 8, cy, 10);
    g.addColorStop(0, '#cfeaff'); g.addColorStop(1, 'rgba(110,180,255,0)');
    ctx.fillStyle = g; ctx.fillRect(sx - 2, cy - 10, 20, 20);
    ctx.fillStyle = '#8fd0ff';
    ctx.beginPath();
    ctx.moveTo(sx + 8, cy - 6); ctx.lineTo(sx + 13, cy); ctx.lineTo(sx + 8, cy + 6); ctx.lineTo(sx + 3, cy);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#f0d23b';
    ctx.beginPath(); ctx.arc(sx + 8, cy, 5, 0, Math.PI * 2); ctx.fill();
  }
}
