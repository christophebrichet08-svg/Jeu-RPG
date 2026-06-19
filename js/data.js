/* =========================================================================
   data.js — Constantes, cartes du monde, contenu narratif
   Thème : Les légendes des Ardennes (Bayard, les Nutons, le Sanglier Maudit,
   la Fée de la Semois...)
   ========================================================================= */

const TILE = 48;          // taille d'une tuile en pixels
const COLS = 16;          // largeur d'un écran en tuiles
const ROWS = 11;          // hauteur d'un écran en tuiles

/* Tuiles solides (bloquent le déplacement) */
const SOLID = new Set(['T', 'W', 'R', 'h', 'b', 'X', 'c']);
/* 'b' = buisson (devient '.' une fois coupé), 'c' = entrée décorative,
   'X' = rocher scellé (s'ouvre quand les 3 Pierres sont réunies) */

/* -------------------------------------------------------------------------
   CARTES — chaque écran fait 16 colonnes x 11 lignes.
   Légende :
     .  herbe        T  arbre        W  eau         R  rocher
     P  sentier      B  pont         f  fleur       b  buisson
     h  mur/maison   d  porte (déco) s  panneau     X  rocher scellé
     ~  herbes hautes
   ------------------------------------------------------------------------- */
const MAPS = {
  // ---- Village d'Olloy (départ) — écran central ----
  '1,1': [
    'TTTTTTT..TTTTTTT',
    'T....f.......f.T',
    'T..hhhhh..hhhh.T',
    'T..hhdhh..hdhh.T',
    '....f.....f.....',
    '..PPPPPPPPPPPP..',
    '....f.....s.....',
    'T....PP..PP....T',
    'T..f..PPPP..f..T',
    'T......PP......T',
    'TTTTTTTXXTTTTTTT',
  ],

  // ---- Forêt du Nord (au-dessus du village) — la Fée ----
  '1,0': [
    'TTTTTTTTTTTTTTTT',
    'T..b..f....b...T',
    'T..............T',
    'T...b....TT..b.T',
    'T......f.......T',
    'T..TT......b...T',
    'T...b....f.....T',
    'T.....b........T',
    'T..f......b....T',
    'T...........f..T',
    'TTTTTTT..TTTTTTT',
  ],

  // ---- Rivière de la Semois (à gauche du village) — le Bûcheron ----
  // Entrée par la droite (lignes 4-6) ; un pont franchit la Semois.
  '0,1': [
    'TTTTTTTTTTTTTTTT',
    'T..f....WW.....T',
    'T......WWWW....T',
    'T.b...WWWWW....T',
    '....PPBBBBPPPP..',
    '....PPBBBBPPPP..',
    '....PPBBBBPPPP..',
    'T.b...WWWWW....T',
    'T......WWWW....T',
    'T..f....WW....fT',
    'TTTTTTTTTTTTTTTT',
  ],

  // ---- Bois Sombre (à droite du village) — créatures ----
  '2,1': [
    'TTTTTTT..TTTTTTT',
    'T.~..b....~....T',
    'T....~....b....T',
    '..~......~.....T',
    '..PPPP..~...~..T',
    '..f..PPPPPPPP..T',
    '..~......b.....T',
    'T...~........~.T',
    'T..b....~..b...T',
    'T....~.....~...T',
    'TTTTTTTTTTTTTTTT',
  ],

  // ---- Grotte des Nutons (au-dessus du bois sombre) — entrée par le bas ----
  '2,0': [
    'TTTTTTTTTTTTTTTT',
    'TRRRRRRRRRRRRRRT',
    'TR....f..f....RT',
    'TR.b........b.RT',
    'TR...R....R...RT',
    'TR....s.......RT',
    'TR...R....R...RT',
    'TR.b........b.RT',
    'TR....f..f....RT',
    'TRRRRRR..RRRRRRT',
    'TTTTTTT..TTTTTTT',
  ],

  // ---- Clairière du Sanglier (sous le village) — le Boss ----
  '1,2': [
    'TTTTTTT..TTTTTTT',
    'T..f.......f...T',
    'T.....~~~......T',
    'T...~~~~~~~~...T',
    'T..~~~~~~~~~~..T',
    'T..~~~~~~~~~~..T',
    'T..~~~~~~~~~~..T',
    'T...~~~~~~~~...T',
    'T.....~~~......T',
    'T...f.......f..T',
    'TTTTTTTTTTTTTTTT',
  ],
};

/* -------------------------------------------------------------------------
   ENTITÉS PAR ÉCRAN — PNJ, objets, ennemis, panneaux, points de quête.
   Les positions (x, y) sont en TUILES.
   ------------------------------------------------------------------------- */
const SCREENS = {
  '1,1': {
    name: 'Village d’Olloy',
    npcs: [
      {
        id: 'ancien',
        x: 7, y: 8, color: '#c9a23a', kind: 'elder',
        name: 'L’Ancien du village',
        dialogue: [
          'Bienvenue, jeune âme courageuse.',
          'Depuis que le Sanglier Maudit hante nos bois, le grand cheval Bayard a disparu.',
          'Seules les trois Pierres de Fée peuvent rouvrir la voie de la clairière.',
          'Cherche-les : dans la Forêt du Nord, près de la Semois, et dans la Grotte des Nutons.',
        ],
      },
    ],
    items: [],
    enemies: [],
    signs: [
      { x: 10, y: 6, text: 'Olloy-sur-Viroin — Au Nord la forêt, à l’Ouest la rivière, à l’Est le Bois Sombre.' },
    ],
  },

  '1,0': {
    name: 'Forêt du Nord',
    npcs: [
      {
        id: 'fee',
        x: 8, y: 2, color: '#7fd0ff', kind: 'fairy',
        name: 'La Fée de la Semois',
        dialogue: [
          'Ah... une mortelle au cœur pur s’aventure jusqu’à moi.',
          'Coupe les buissons qui m’entourent et la Pierre de Lune se révélera.',
          'Prends garde aux sangliers : leurs défenses sont aussi dures que leur rancune.',
        ],
      },
    ],
    items: [
      { id: 'pierre_lune', x: 8, y: 6, type: 'stone', label: 'Pierre de Lune' },
    ],
    enemies: [
      { type: 'boar', x: 4, y: 7 },
      { type: 'boar', x: 12, y: 4 },
    ],
    signs: [],
  },

  '0,1': {
    name: 'Rivière de la Semois',
    npcs: [
      {
        id: 'bucheron',
        x: 3, y: 5, color: '#a86b3c', kind: 'man',
        name: 'Le Bûcheron',
        dialogue: [
          'Hé, l’ami ! Méfie-toi de l’eau, elle est profonde et froide.',
          'On raconte qu’une Pierre de Rivière brille de l’autre côté du pont.',
          'Les feux follets dansent par ici la nuit... ne te laisse pas charmer.',
        ],
      },
    ],
    items: [
      { id: 'pierre_riviere', x: 2, y: 2, type: 'stone', label: 'Pierre de Rivière' },
      { id: 'coeur_riv', x: 12, y: 6, type: 'heart' },
    ],
    enemies: [
      { type: 'spirit', x: 13, y: 5 },
    ],
    signs: [],
  },

  '2,1': {
    name: 'Bois Sombre',
    npcs: [],
    items: [
      { id: 'ruby1', x: 4, y: 2, type: 'ruby' },
      { id: 'ruby2', x: 6, y: 8, type: 'ruby' },
      { id: 'coeur_bois', x: 8, y: 6, type: 'heart' },
    ],
    enemies: [
      { type: 'boar', x: 6, y: 3 },
      { type: 'spirit', x: 12, y: 2 },
      { type: 'spirit', x: 5, y: 8 },
    ],
    signs: [],
  },

  '2,0': {
    name: 'Grotte des Nutons',
    npcs: [
      {
        id: 'nuton',
        x: 8, y: 5, color: '#9b7bd4', kind: 'nuton',
        name: 'Un Nuton',
        dialogue: [
          'Hihihi ! Un visiteur dans notre grotte !',
          'Nous, les Nutons, gardons la Pierre des Profondeurs depuis mille ans.',
          'Prouve ta valeur en chassant les ombres, et elle sera tienne.',
        ],
      },
    ],
    items: [
      { id: 'pierre_nuton', x: 8, y: 7, type: 'stone', label: 'Pierre des Profondeurs' },
    ],
    enemies: [
      { type: 'spirit', x: 4, y: 4 },
      { type: 'spirit', x: 11, y: 6 },
    ],
    signs: [
      { x: 6, y: 5, text: 'Grotte des Nutons — Ici dort la troisième Pierre de Fée.' },
    ],
  },

  '1,2': {
    name: 'Clairière du Sanglier',
    npcs: [],
    items: [],
    enemies: [], // le boss est ajouté dynamiquement
    boss: { type: 'boss', x: 8, y: 5 },
    signs: [],
  },
};

/* Voisins de transition entre écrans : direction -> [col, row] cible */
function neighborKey(col, row, dir) {
  if (dir === 'up') return (col) + ',' + (row - 1);
  if (dir === 'down') return (col) + ',' + (row + 1);
  if (dir === 'left') return (col - 1) + ',' + row;
  if (dir === 'right') return (col + 1) + ',' + row;
}
