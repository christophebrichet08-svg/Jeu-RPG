/* =========================================================================
   sprites.js — Personnages (vue de dessus) et créatures (vue de combat)
   ========================================================================= */

/* ---------------- Personnages overworld (16x16, animés) ---------------- */
/* pal : { cap, capDark, skin, shirt, pants, shoe } ; dir : down/up/left/right ;
   step : 0 immobile, 1/2 pas de marche */
function drawTrainer(ctx, x, y, pal, dir, step) {
  // ombre
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 15, 5, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // jambes (animation)
  const a = step === 1 ? 1 : 0;
  const b = step === 2 ? 1 : 0;
  ctx.fillStyle = pal.pants;
  ctx.fillRect(x + 4, y + 12 - a, 3, 4);
  ctx.fillRect(x + 9, y + 12 - b, 3, 4);
  ctx.fillStyle = pal.shoe;
  ctx.fillRect(x + 4, y + 15, 3, 1);
  ctx.fillRect(x + 9, y + 15, 3, 1);

  // torse
  ctx.fillStyle = pal.shirt;
  ctx.fillRect(x + 3, y + 7, 10, 6);

  // bras
  ctx.fillStyle = pal.skin;
  ctx.fillRect(x + 2, y + 8, 2, 4);
  ctx.fillRect(x + 12, y + 8, 2, 4);

  // tête
  ctx.fillStyle = pal.skin;
  ctx.fillRect(x + 4, y + 2, 8, 6);

  // casquette
  ctx.fillStyle = pal.cap;
  ctx.fillRect(x + 3, y, 10, 3);
  ctx.fillRect(x + 3, y + 2, 2, 1);
  ctx.fillRect(x + 11, y + 2, 2, 1);

  if (dir === 'down') {
    ctx.fillStyle = pal.capDark;
    ctx.fillRect(x + 3, y + 3, 10, 1);
    ctx.fillStyle = '#222';
    ctx.fillRect(x + 6, y + 5, 1, 2);
    ctx.fillRect(x + 9, y + 5, 1, 2);
  } else if (dir === 'up') {
    ctx.fillStyle = pal.cap;
    ctx.fillRect(x + 4, y + 2, 8, 5);
    ctx.fillStyle = pal.capDark;
    ctx.fillRect(x + 3, y, 10, 2);
  } else if (dir === 'left') {
    ctx.fillStyle = pal.capDark;
    ctx.fillRect(x + 3, y + 3, 8, 1);
    ctx.fillStyle = '#222';
    ctx.fillRect(x + 5, y + 5, 1, 2);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(x + 3, y + 8, 2, 4);
  } else { // right
    ctx.fillStyle = pal.capDark;
    ctx.fillRect(x + 5, y + 3, 8, 1);
    ctx.fillStyle = '#222';
    ctx.fillRect(x + 10, y + 5, 1, 2);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(x + 11, y + 8, 2, 4);
  }
}

/* Palettes prédéfinies */
const PALETTES = {
  hero:     { cap: '#d83b3b', capDark: '#a32626', skin: '#f0c8a0', shirt: '#3f7fd0', pants: '#2c3550', shoe: '#202020' },
  ancien:   { cap: '#c9a23a', capDark: '#9a7a22', skin: '#e8c39a', shirt: '#7a5a8a', pants: '#3a2c4a', shoe: '#2a2a2a' },
  fee:      { cap: '#7fd0ff', capDark: '#4aa0d0', skin: '#ffe0e8', shirt: '#b0e8ff', pants: '#88c0e0', shoe: '#6aa8c8' },
  bucheron: { cap: '#5a3a1c', capDark: '#3c2612', skin: '#e8b888', shirt: '#a8602c', pants: '#4a3420', shoe: '#2a1c10' },
  nutonpnj: { cap: '#9b4bd4', capDark: '#6a2ea0', skin: '#e0d0a0', shirt: '#d83b5a', pants: '#5a2a6a', shoe: '#3a1a4a' },
};

/* ---------------- Créatures (combat) ---------------- */
/* Dessine une créature centrée. back=true : vue de dos (créature du joueur) */
function drawCreatureSprite(ctx, species, cx, cy, u, back) {
  const fn = CREATURE_ART[species] || CREATURE_ART.follet;
  ctx.save();
  fn(ctx, cx, cy, u, back);
  ctx.restore();
}

function blob(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

const CREATURE_ART = {
  // Feu follet — esprit flottant
  follet(ctx, cx, cy, u, back) {
    const glow = ctx.createRadialGradient(cx, cy, u, cx, cy, u * 5);
    glow.addColorStop(0, 'rgba(255,210,120,.9)');
    glow.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, u * 5, 0, Math.PI * 2); ctx.fill();
    blob(ctx, cx, cy, u * 2.2, u * 2.6, '#ffb24a');
    blob(ctx, cx, cy + u * 0.3, u * 1.4, u * 1.8, '#ffe08a');
    if (!back) {
      ctx.fillStyle = '#5a2a00';
      ctx.fillRect(cx - u * 1.1, cy - u * 0.3, u * 0.5, u * 0.7);
      ctx.fillRect(cx + u * 0.6, cy - u * 0.3, u * 0.5, u * 0.7);
    }
  },

  // Sanglier des Ardennes
  sanglier(ctx, cx, cy, u, back) { drawBoar(ctx, cx, cy, u, back, '#7a5230', '#cac0a0', false); },

  // Loup gris
  loup(ctx, cx, cy, u, back) {
    blob(ctx, cx, cy + u, u * 3, u * 2, '#8a8f98');      // corps
    blob(ctx, cx + (back ? 0 : u * 2), cy, u * 1.6, u * 1.6, '#9aa0a8'); // tête/avant
    // pattes
    ctx.fillStyle = '#6a6f78';
    ctx.fillRect(cx - u * 2, cy + u * 2, u * 0.8, u * 1.6);
    ctx.fillRect(cx + u * 1.4, cy + u * 2, u * 0.8, u * 1.6);
    // oreilles
    ctx.fillStyle = '#7a7f88';
    const hx = back ? cx : cx + u * 2;
    ctx.beginPath(); ctx.moveTo(hx - u, cy - u); ctx.lineTo(hx - u * 0.4, cy - u * 2); ctx.lineTo(hx, cy - u); ctx.fill();
    ctx.beginPath(); ctx.moveTo(hx + u, cy - u); ctx.lineTo(hx + u * 0.4, cy - u * 2); ctx.lineTo(hx, cy - u); ctx.fill();
    if (!back) { ctx.fillStyle = '#ffd23b'; ctx.fillRect(hx - u, cy - u * 0.3, u * 0.5, u * 0.5); ctx.fillRect(hx + u * 0.5, cy - u * 0.3, u * 0.5, u * 0.5); }
  },

  // Nuton — petit lutin
  nuton(ctx, cx, cy, u, back) {
    blob(ctx, cx, cy + u, u * 2, u * 2.2, '#8a6ad0');     // corps
    blob(ctx, cx, cy - u * 0.6, u * 1.4, u * 1.3, '#e0d0a0'); // tête
    // chapeau pointu
    ctx.fillStyle = '#d83b5a';
    ctx.beginPath(); ctx.moveTo(cx - u * 1.4, cy - u); ctx.lineTo(cx, cy - u * 3.4); ctx.lineTo(cx + u * 1.4, cy - u); ctx.fill();
    if (!back) {
      ctx.fillStyle = '#222';
      ctx.fillRect(cx - u * 0.7, cy - u * 0.7, u * 0.5, u * 0.5);
      ctx.fillRect(cx + u * 0.2, cy - u * 0.7, u * 0.5, u * 0.5);
    }
  },

  // Bayard — le cheval-fée légendaire (allié potentiel)
  bayard(ctx, cx, cy, u, back) {
    blob(ctx, cx, cy + u, u * 3, u * 2, '#caa15e');       // corps
    // pattes
    ctx.fillStyle = '#9a7540';
    for (const dx of [-2, -0.6, 0.8, 2.2]) ctx.fillRect(cx + dx * u, cy + u * 2, u * 0.6, u * 1.8);
    // cou + tête
    const hx = back ? cx - u * 1.6 : cx + u * 2;
    ctx.fillStyle = '#caa15e';
    ctx.fillRect(hx - u * 0.5, cy - u * 1.6, u * 1.2, u * 2.4);
    blob(ctx, hx + u * 0.4, cy - u * 1.8, u * 1.1, u * 0.9, '#d8b06a');
    // crinière
    ctx.fillStyle = '#7a5a2c';
    ctx.fillRect(hx - u * 0.6, cy - u * 1.8, u * 0.6, u * 2.4);
    if (!back) { ctx.fillStyle = '#222'; ctx.fillRect(hx + u * 0.7, cy - u * 1.9, u * 0.4, u * 0.4); }
  },

  // Sanglier Maudit — le boss
  sanglier_maudit(ctx, cx, cy, u, back) {
    const aura = ctx.createRadialGradient(cx, cy, u, cx, cy, u * 6);
    aura.addColorStop(0, 'rgba(180,40,200,.5)');
    aura.addColorStop(1, 'rgba(120,10,160,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(cx, cy, u * 6, 0, Math.PI * 2); ctx.fill();
    drawBoar(ctx, cx, cy, u * 1.3, back, '#3a2440', '#f0ead0', true);
  },
};

/* Sanglier générique réutilisé par 'sanglier' et le boss */
function drawBoar(ctx, cx, cy, u, back, body, tusk, boss) {
  blob(ctx, cx, cy + u, u * 3.2, u * 2.1, body);            // corps
  // pattes
  ctx.fillStyle = body;
  ctx.fillRect(cx - u * 2, cy + u * 2, u * 0.9, u * 1.6);
  ctx.fillRect(cx + u * 1.2, cy + u * 2, u * 0.9, u * 1.6);
  // crête de poils
  ctx.fillStyle = boss ? '#1c1024' : '#4a3018';
  for (let i = -2; i <= 2; i++) ctx.fillRect(cx + i * u * 0.8, cy - u * 1.2, u * 0.4, u * 1);
  if (!back) {
    blob(ctx, cx + u * 2.2, cy + u * 0.6, u * 1.5, u * 1.4, body); // tête
    // groin
    ctx.fillStyle = boss ? '#221428' : '#5a3a20';
    ctx.fillRect(cx + u * 3.2, cy + u * 0.4, u * 0.8, u * 0.9);
    // défenses
    ctx.fillStyle = tusk;
    ctx.fillRect(cx + u * 3.1, cy + u * 1.2, u * 0.7, u * 0.3);
    ctx.fillRect(cx + u * 2.2, cy + u * 1.4, u * 0.4, u * 0.7);
    // œil
    ctx.fillStyle = boss ? '#ff2d2d' : '#d83b3b';
    ctx.fillRect(cx + u * 1.9, cy, u * 0.5, u * 0.5);
  } else {
    // queue
    ctx.fillStyle = body;
    ctx.fillRect(cx - u * 3, cy, u * 0.4, u * 1.4);
  }
}
