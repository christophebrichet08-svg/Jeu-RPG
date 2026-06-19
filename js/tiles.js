/* =========================================================================
   tiles.js — Atlas de tuiles 16x16 en pixel-art (style Pokémon GBA)
   Chaque tuile est pré-rendue une fois dans un petit canvas hors-écran,
   puis simplement recopiée à l'écran (rapide + pixels nets).
   ========================================================================= */

const TILE = 16;

/* Tuiles solides (bloquent le déplacement) */
const SOLID_TILES = new Set(['#', '~', '^', 'H']);
/* Tuiles d'herbes hautes (déclenchent des rencontres) */
const GRASS_TILES = new Set([',']);

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/* dessine un "pixel" (ou bloc) */
function px(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

/* Motif déterministe (toujours identique) pour texturer l'herbe */
function speckle(c, color, coords) {
  c.fillStyle = color;
  for (const [x, y] of coords) c.fillRect(x, y, 1, 1);
}

/* ---- Fonds de base réutilisés ---- */
function baseGrass(c) {
  px(c, 0, 0, 16, 16, '#5fb04a');
  speckle(c, '#54a341', [[2,3],[3,3],[10,2],[11,2],[6,8],[7,8],[13,9],[1,12],[2,12],[9,13],[14,5]]);
  speckle(c, '#74c25c', [[5,5],[12,6],[4,11],[8,4],[10,10],[1,7]]);
}

function basePath(c) {
  px(c, 0, 0, 16, 16, '#e0cf9a');
  speckle(c, '#cdb87f', [[2,2],[9,4],[12,8],[5,11],[14,13],[7,7],[3,14]]);
  speckle(c, '#efe3b6', [[6,3],[11,11],[1,9],[13,2]]);
}

/* ---- Constructeurs de tuiles ---- */
const tileBuilders = {
  // herbe simple
  G(c) { baseGrass(c); },

  // hautes herbes (rencontres) : touffe sombre par-dessus l'herbe
  ','(c) {
    baseGrass(c);
    const dark = '#2f7d33', mid = '#3c9140', hi = '#57b357';
    // deux touffes en V
    for (const ox of [0, 8]) {
      px(c, ox + 1, 11, 6, 4, dark);
      px(c, ox + 2, 9, 1, 4, mid);
      px(c, ox + 3, 8, 1, 5, hi);
      px(c, ox + 4, 9, 1, 4, mid);
      px(c, ox + 5, 10, 1, 4, mid);
      px(c, ox + 1, 14, 6, 1, '#256a29');
    }
  },

  // arbre (bordure de forêt)
  '#'(c) {
    baseGrass(c);
    // tronc
    px(c, 6, 11, 4, 5, '#6b4a2a');
    px(c, 6, 11, 1, 5, '#7d5a36');
    // canopée
    px(c, 2, 1, 12, 11, '#256b2c');
    px(c, 1, 3, 14, 7, '#256b2c');
    px(c, 3, 0, 10, 2, '#256b2c');
    // ombrage
    px(c, 2, 7, 12, 4, '#1c5523');
    // reflets
    px(c, 4, 2, 4, 2, '#3a8a3c');
    px(c, 9, 4, 2, 2, '#3a8a3c');
    // contour sombre
    c.strokeStyle = '#143d18';
    c.strokeRect(1.5, 1.5, 13, 10);
  },

  // eau (animée, 2 frames)
  W(c, f) {
    px(c, 0, 0, 16, 16, '#3f7fd0');
    px(c, 0, 0, 16, 16, '#3f7fd0');
    c.fillStyle = '#5fa0e8';
    const off = f ? 4 : 0;
    for (let y = 2; y < 16; y += 6) {
      c.fillRect((2 + off) % 16, y, 4, 1);
      c.fillRect((9 + off) % 16, y + 2, 3, 1);
    }
    px(c, 0, 0, 16, 1, '#356fb8');
  },

  // chemin / sable
  '='(c) { basePath(c); },

  // fleurs (variantes par couleur, statique)
  '*'(c, f) {
    baseGrass(c);
    const col = f ? '#f25d7a' : '#f2d34a';
    // deux petites fleurs
    for (const [bx, by] of [[3, 4], [9, 9]]) {
      px(c, bx + 1, by, 1, 3, col);
      px(c, bx, by + 1, 3, 1, col);
      px(c, bx + 1, by + 1, 1, 1, '#fff7d0');
    }
  },

  // rocher / montagne
  '^'(c) {
    px(c, 0, 0, 16, 16, '#8b929e');
    px(c, 0, 0, 16, 5, '#a4abb6');
    px(c, 0, 11, 16, 5, '#727a86');
    c.strokeStyle = '#5b626d';
    c.strokeRect(0.5, 0.5, 15, 15);
    px(c, 4, 6, 3, 1, '#6c727d');
    px(c, 9, 9, 4, 1, '#6c727d');
  },

  // pont
  B(c) {
    px(c, 0, 0, 16, 16, '#3f7fd0');
    px(c, 0, 3, 16, 10, '#a9763f');
    px(c, 0, 3, 16, 1, '#7d5125');
    px(c, 0, 12, 16, 1, '#7d5125');
    for (let x = 1; x < 16; x += 4) px(c, x, 4, 1, 8, '#8c5e30');
  },

  // mur de maison (générique solide, rarement visible car maisons = objets)
  H(c) {
    px(c, 0, 0, 16, 16, '#c8b18a');
    px(c, 0, 0, 16, 16, '#c8b18a');
    c.strokeStyle = '#9a8460';
    for (let y = 0; y < 16; y += 4) c.strokeRect(0, y, 16, 4);
  },

  // entrée de grotte (on peut marcher dessus = warp)
  C(c) {
    px(c, 0, 0, 16, 16, '#7a818c');
    px(c, 3, 4, 10, 12, '#11151c');
    px(c, 2, 2, 12, 3, '#5b626d');
    px(c, 4, 13, 8, 3, '#0a0d12');
  },

  // sol en bois (intérieurs)
  f(c) {
    px(c, 0, 0, 16, 16, '#b98a52');
    px(c, 0, 0, 16, 16, '#b98a52');
    c.fillStyle = '#a87a44';
    for (let y = 0; y < 16; y += 8) c.fillRect(0, y, 16, 1);
    c.fillStyle = '#c89a62';
    c.fillRect(0, 1, 16, 1);
  },

  // tapis de sortie (intérieurs)
  m(c) {
    px(c, 0, 0, 16, 16, '#b98a52');
    px(c, 2, 4, 12, 9, '#b0402c');
    px(c, 3, 5, 10, 7, '#cf5a40');
    px(c, 2, 4, 12, 1, '#8a2c1c');
  },
};

/* ---- Pré-rendu de l'atlas ---- */
const TILE_CACHE = {};   // char -> [frame0, frame1]
function buildTiles() {
  for (const ch in tileBuilders) {
    const frames = [];
    for (let f = 0; f < 2; f++) {
      const cv = mkCanvas(TILE, TILE);
      const cx = cv.getContext('2d');
      tileBuilders[ch](cx, f);
      frames.push(cv);
    }
    TILE_CACHE[ch] = frames;
  }
}
buildTiles();

/* Alias : caractères de carte lisibles -> tuiles de l'atlas */
const TILE_ALIAS = { '.': 'G', '~': 'W', ' ': 'G' };

/* Renvoie le canvas d'une tuile pour la frame d'animation donnée */
function getTile(ch, animFrame) {
  ch = TILE_ALIAS[ch] || ch;
  const t = TILE_CACHE[ch] || TILE_CACHE['G'];
  return t[animFrame % t.length];
}
