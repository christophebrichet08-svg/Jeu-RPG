/* =========================================================================
   data.js — Créatures légendaires, attaques, types, progression
   ========================================================================= */

/* Table des types : multiplicateur attaquant -> défenseur */
const TYPES = ['Bête', 'Esprit', 'Fée', 'Terre'];
const TYPE_CHART = {
  'Fée':    { 'Esprit': 1.5, 'Bête': 0.75 },
  'Esprit': { 'Bête': 1.5, 'Fée': 0.75 },
  'Bête':   { 'Terre': 1.5, 'Esprit': 0.75 },
  'Terre':  { 'Fée': 1.5, 'Bête': 0.75 },
};
function typeMult(atkType, defType) {
  return (TYPE_CHART[atkType] && TYPE_CHART[atkType][defType]) || 1;
}

/* Attaques : power 0 = effet spécial */
const MOVES = {
  charge:          { name: 'Charge',          type: 'Bête',   power: 8 },
  coup_de_boutoir: { name: 'Coup de Boutoir', type: 'Bête',   power: 12 },
  morsure:         { name: 'Morsure',         type: 'Bête',   power: 10 },
  hurlement:       { name: 'Hurlement',       type: 'Bête',   power: 0, effect: 'buffAtk' },
  flammeche:       { name: 'Flammèche',       type: 'Esprit', power: 9 },
  peur:            { name: 'Peur',            type: 'Esprit', power: 7 },
  feu_follet:      { name: 'Feu Follet',      type: 'Esprit', power: 12 },
  caillou:         { name: 'Jet de Caillou',  type: 'Terre',  power: 9 },
  farce:           { name: 'Farce',           type: 'Terre',  power: 6 },
  soin:            { name: 'Soin des Bois',   type: 'Fée',    power: 0, effect: 'heal' },
  ruade:           { name: 'Ruade',           type: 'Fée',    power: 11 },
  eclat_feerique:  { name: 'Éclat Féerique',  type: 'Fée',    power: 13 },
  charge_maudite:  { name: 'Charge Maudite',  type: 'Esprit', power: 14 },
  malefice:        { name: 'Maléfice',        type: 'Esprit', power: 10 },
};

/* Espèces : base = stats au niveau 0 */
const SPECIES = {
  follet: {
    name: 'Follet', art: 'follet', type: 'Esprit',
    base: { hp: 20, atk: 10, def: 6, spd: 12 },
    moves: ['flammeche', 'peur', 'feu_follet'],
    dex: 'Un esprit follet de la forêt. Il danse au-dessus des tourbières.',
  },
  sanglier: {
    name: 'Marcassin', art: 'sanglier', type: 'Bête',
    base: { hp: 26, atk: 11, def: 9, spd: 7 },
    moves: ['charge', 'coup_de_boutoir'],
    dex: 'Jeune sanglier des Ardennes, têtu et bagarreur.',
  },
  loup: {
    name: 'Loup d’Ardenne', art: 'loup', type: 'Bête',
    base: { hp: 24, atk: 12, def: 7, spd: 11 },
    moves: ['morsure', 'hurlement', 'charge'],
    dex: 'Le loup gris des grands bois. On l’entend hurler les nuits de pleine lune.',
  },
  nuton: {
    name: 'Nuton', art: 'nuton', type: 'Terre',
    base: { hp: 22, atk: 8, def: 11, spd: 8 },
    moves: ['caillou', 'farce'],
    dex: 'Petit lutin forgeron qui vit sous les rochers.',
  },
  bayard: {
    name: 'Bayard', art: 'bayard', type: 'Fée',
    base: { hp: 30, atk: 13, def: 10, spd: 13 },
    moves: ['ruade', 'eclat_feerique', 'soin'],
    dex: 'Le cheval-fée légendaire, fidèle aux Quatre Fils Aymon.',
  },
  sanglier_maudit: {
    name: 'Sanglier Maudit', art: 'sanglier_maudit', type: 'Esprit',
    base: { hp: 58, atk: 16, def: 12, spd: 9 },
    moves: ['charge_maudite', 'malefice', 'coup_de_boutoir'],
    dex: 'La bête maudite qui terrorise les Ardennes.',
  },
};

/* ---- Progression ---- */
function statAt(base, level, isHp) {
  if (isHp) return Math.round(base + base * level * 0.11 + level * 3);
  return Math.round(base + base * level * 0.07);
}
function xpForLevel(level) { return 14 + level * level * 4; }
function xpReward(enemy) { return Math.round(enemy.level * 7 + 6); }

/* Crée une instance de créature */
function makeCreature(speciesId, level) {
  const sp = SPECIES[speciesId];
  const maxHp = statAt(sp.base.hp, level, true);
  return {
    speciesId, art: sp.art, type: sp.type,
    name: sp.name, level,
    maxHp, hp: maxHp,
    atk: statAt(sp.base.atk, level),
    def: statAt(sp.base.def, level),
    spd: statAt(sp.base.spd, level),
    atkStage: 0,                 // modificateur temporaire (Hurlement)
    moves: sp.moves.slice(),
    xp: 0, xpNext: xpForLevel(level),
  };
}

/* Recalcule les stats après un gain de niveau (conserve le ratio de PV) */
function recomputeStats(cr) {
  const sp = SPECIES[cr.speciesId];
  const ratio = cr.hp / cr.maxHp;
  cr.maxHp = statAt(sp.base.hp, cr.level, true);
  cr.atk = statAt(sp.base.atk, cr.level);
  cr.def = statAt(sp.base.def, cr.level);
  cr.spd = statAt(sp.base.spd, cr.level);
  cr.hp = Math.max(1, Math.round(cr.maxHp * ratio));
}

/* Ajoute de l'XP, renvoie le nombre de niveaux gagnés */
function gainXp(cr, amount) {
  let levels = 0;
  cr.xp += amount;
  while (cr.xp >= cr.xpNext && cr.level < 50) {
    cr.xp -= cr.xpNext;
    cr.level++;
    levels++;
    recomputeStats(cr);
    cr.hp = cr.maxHp; // soin partiel à la montée de niveau
    cr.xpNext = xpForLevel(cr.level);
  }
  return levels;
}
