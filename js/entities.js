/* =========================================================================
   entities.js — Héros, ennemis, objets et PNJ
   ========================================================================= */

/* ---- Outils de collision (hitbox rectangulaire contre tuiles solides) ---- */
function rectHitsSolid(map, px, py, w, h, state) {
  const pts = [
    [px, py], [px + w, py], [px, py + h], [px + w, py + h],
  ];
  for (const [x, y] of pts) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (isSolidTile(map, tx, ty, state)) return true;
  }
  return false;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/* ========================== HÉROS ========================== */
class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.w = 30; this.h = 34;
    this.speed = 2.6;
    this.dir = 'down';
    this.maxHp = 6;
    this.hp = 6;
    this.invuln = 0;       // i-frames après un coup reçu
    this.attackTimer = 0;  // durée restante du swing d'épée
    this.walkPhase = 0;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  attack() {
    if (this.attackTimer <= 0) this.attackTimer = 16;
  }

  /* Zone touchée par l'épée selon la direction */
  swordBox() {
    if (this.attackTimer <= 0) return null;
    const reach = 30;
    if (this.dir === 'up')    return { x: this.x - 2, y: this.y - reach, w: this.w + 4, h: reach };
    if (this.dir === 'down')  return { x: this.x - 2, y: this.y + this.h, w: this.w + 4, h: reach };
    if (this.dir === 'left')  return { x: this.x - reach, y: this.y - 2, w: reach, h: this.h + 4 };
    return { x: this.x + this.w, y: this.y - 2, w: reach, h: this.h + 4 };
  }

  hurt(dmg) {
    if (this.invuln > 0) return;
    this.hp -= dmg;
    this.invuln = 70;
  }

  update(input, map, state) {
    let dx = 0, dy = 0;
    if (this.attackTimer <= 0) { // immobile pendant l'attaque
      if (input.left)  { dx = -1; this.dir = 'left'; }
      else if (input.right) { dx = 1; this.dir = 'right'; }
      else if (input.up)    { dy = -1; this.dir = 'up'; }
      else if (input.down)  { dy = 1; this.dir = 'down'; }
    }

    const moving = dx !== 0 || dy !== 0;
    if (moving) this.walkPhase += 0.25; else this.walkPhase = 0;

    // déplacement axe par axe pour glisser le long des murs
    const nx = this.x + dx * this.speed;
    if (!rectHitsSolid(map, nx, this.y, this.w, this.h, state)) this.x = nx;
    const ny = this.y + dy * this.speed;
    if (!rectHitsSolid(map, this.x, ny, this.w, this.h, state)) this.y = ny;

    if (this.attackTimer > 0) this.attackTimer--;
    if (this.invuln > 0) this.invuln--;
  }

  draw(ctx) {
    // clignotement pendant l'invulnérabilité
    if (this.invuln > 0 && Math.floor(this.invuln / 5) % 2 === 0) return;

    const x = this.x, y = this.y, w = this.w, h = this.h;
    const bob = Math.sin(this.walkPhase) * 2;

    // ombre
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h - 2, w / 2, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // jambes
    ctx.fillStyle = '#3a2c1a';
    ctx.fillRect(x + 6, y + h - 10 + bob, 7, 10);
    ctx.fillRect(x + w - 13, y + h - 10 - bob, 7, 10);

    // tunique verte (le héros des Ardennes)
    ctx.fillStyle = '#2f8f3a';
    ctx.fillRect(x + 3, y + 12, w - 6, h - 18);
    ctx.fillStyle = '#247030';
    ctx.fillRect(x + 3, y + h - 16, w - 6, 4);

    // tête
    ctx.fillStyle = '#e8c39a';
    ctx.fillRect(x + 7, y, w - 14, 14);
    // bonnet/capuche
    ctx.fillStyle = '#1f6f2a';
    ctx.fillRect(x + 5, y - 3, w - 10, 7);

    // visage selon direction
    ctx.fillStyle = '#222';
    if (this.dir === 'down') {
      ctx.fillRect(x + 10, y + 6, 3, 3);
      ctx.fillRect(x + w - 13, y + 6, 3, 3);
    } else if (this.dir === 'left') {
      ctx.fillRect(x + 8, y + 6, 3, 3);
    } else if (this.dir === 'right') {
      ctx.fillRect(x + w - 11, y + 6, 3, 3);
    }

    // épée pendant l'attaque
    const sb = this.swordBox();
    if (sb) {
      ctx.fillStyle = '#dfe6ef';
      ctx.fillRect(sb.x, sb.y, sb.w, sb.h);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.fillRect(sb.x + 2, sb.y + 2, Math.max(2, sb.w - 4), Math.max(2, sb.h - 4));
    }
  }
}

/* ========================== ENNEMIS ========================== */
class Enemy {
  constructor(type, tx, ty) {
    this.type = type;
    this.x = tx * TILE + 9;
    this.y = ty * TILE + 9;
    this.spawnX = this.x; this.spawnY = this.y;
    this.phase = Math.random() * Math.PI * 2;
    this.hitFlash = 0;
    this.dead = false;

    if (type === 'boar') {
      this.w = 38; this.h = 28; this.hp = 3; this.speed = 1.0; this.contact = 1;
    } else if (type === 'spirit') {
      this.w = 26; this.h = 26; this.hp = 2; this.speed = 0.9; this.contact = 1;
    } else { // boss
      this.w = 78; this.h = 56; this.hp = 16; this.speed = 1.3; this.contact = 2;
      this.x = tx * TILE - 12; this.y = ty * TILE - 4;
    }
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }

  hurt(dmg) {
    this.hp -= dmg;
    this.hitFlash = 8;
    if (this.hp <= 0) this.dead = true;
  }

  update(player, map, state) {
    this.phase += 0.08;
    if (this.hitFlash > 0) this.hitFlash--;

    const dxp = player.cx - this.cx;
    const dyp = player.cy - this.cy;
    const dist = Math.hypot(dxp, dyp);

    let vx = 0, vy = 0;
    if (this.type === 'spirit') {
      // flotte et dérive doucement vers le joueur
      vx = Math.cos(this.phase) * 0.6 + (dxp / (dist || 1)) * this.speed * 0.5;
      vy = Math.sin(this.phase * 1.3) * 0.6 + (dyp / (dist || 1)) * this.speed * 0.5;
    } else {
      // sanglier / boss : charge si le joueur est proche, sinon patrouille
      const aggro = this.type === 'boss' ? 600 : 200;
      if (dist < aggro) {
        vx = (dxp / (dist || 1)) * this.speed;
        vy = (dyp / (dist || 1)) * this.speed;
      } else {
        vx = Math.cos(this.phase) * 0.4;
        vy = Math.sin(this.phase) * 0.4;
      }
    }

    const nx = this.x + vx;
    if (!rectHitsSolid(map, nx, this.y, this.w, this.h, state)) this.x = nx;
    const ny = this.y + vy;
    if (!rectHitsSolid(map, this.x, ny, this.w, this.h, state)) this.y = ny;
  }

  draw(ctx) {
    const flash = this.hitFlash > 0 && Math.floor(this.hitFlash / 2) % 2 === 0;
    if (this.type === 'spirit') this._drawSpirit(ctx, flash);
    else if (this.type === 'boar') this._drawBoar(ctx, flash, '#6b4a2c');
    else this._drawBoar(ctx, flash, '#3a2440', true);
  }

  _drawSpirit(ctx, flash) {
    const cx = this.cx, cy = this.cy + Math.sin(this.phase) * 3;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 18);
    glow.addColorStop(0, flash ? '#fff' : '#bff0ff');
    glow.addColorStop(1, 'rgba(120,200,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flash ? '#fff' : '#7fd0ff';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#103a55';
    ctx.fillRect(cx - 4, cy - 2, 2, 3);
    ctx.fillRect(cx + 2, cy - 2, 2, 3);
  }

  _drawBoar(ctx, flash, color, isBoss) {
    const x = this.x, y = this.y, w = this.w, h = this.h;
    // ombre
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h - 2, w / 2, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = flash ? '#fff' : color;
    ctx.fillRect(x + 4, y + 6, w - 8, h - 10); // corps
    ctx.fillRect(x, y + 10, 14, h - 14);        // museau côté gauche

    // crête de poils
    ctx.fillStyle = flash ? '#fff' : '#2b1a0e';
    for (let i = 0; i < w - 12; i += 6) {
      ctx.fillRect(x + 8 + i, y + 2, 3, 8);
    }
    // défenses
    ctx.fillStyle = '#f0ead0';
    ctx.fillRect(x - 2, y + h - 12, 6, 3);
    // œil rouge
    ctx.fillStyle = isBoss ? '#ff3030' : '#d83b3b';
    ctx.fillRect(x + 8, y + 12, 4, 4);
    // pattes
    ctx.fillStyle = flash ? '#fff' : '#2b1a0e';
    ctx.fillRect(x + 8, y + h - 6, 5, 6);
    ctx.fillRect(x + w - 14, y + h - 6, 5, 6);

    if (isBoss) {
      // aura maudite
      ctx.strokeStyle = 'rgba(180,40,200,.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 4, w - 4, h - 8);
    }
  }
}

/* ========================== OBJETS ========================== */
function drawItem(ctx, item, frame) {
  const cx = item.x * TILE + TILE / 2;
  const cy = item.y * TILE + TILE / 2 + Math.sin(frame / 20 + item.x) * 3;

  if (item.type === 'heart') {
    ctx.fillStyle = '#e23b5a';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 3, 6, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy - 3, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx + 11, cy);
    ctx.fill();
  } else if (item.type === 'ruby') {
    ctx.fillStyle = '#f0d23b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff6c2';
    ctx.fillRect(cx - 2, cy - 5, 3, 6);
  } else if (item.type === 'stone') {
    // Pierre de Fée — brille
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
    g.addColorStop(0, '#cfeaff');
    g.addColorStop(1, 'rgba(110,180,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8fd0ff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 10, cy - 2);
    ctx.lineTo(cx + 6, cy + 12);
    ctx.lineTo(cx - 6, cy + 12);
    ctx.lineTo(cx - 10, cy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8f6ff';
    ctx.fillRect(cx - 2, cy - 6, 3, 10);
  }
}

/* ========================== PNJ ========================== */
function drawNpc(ctx, npc, frame) {
  const x = npc.x * TILE + 9, y = npc.y * TILE + 6;
  const bob = Math.sin(frame / 30 + npc.x) * 1.5;
  // ombre
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.ellipse(x + 15, y + 36, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // corps (robe colorée)
  ctx.fillStyle = npc.color;
  ctx.fillRect(x + 3, y + 14 + bob, 24, 24);
  // tête
  ctx.fillStyle = '#e8c39a';
  ctx.fillRect(x + 8, y + 2 + bob, 14, 14);

  if (npc.kind === 'fairy') {
    // ailes
    ctx.fillStyle = 'rgba(220,245,255,.7)';
    ctx.beginPath(); ctx.ellipse(x, y + 20 + bob, 8, 14, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 30, y + 20 + bob, 8, 14, -0.5, 0, Math.PI * 2); ctx.fill();
  } else if (npc.kind === 'elder') {
    // barbe blanche
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(x + 8, y + 13 + bob, 14, 8);
  } else if (npc.kind === 'nuton') {
    // chapeau pointu
    ctx.fillStyle = '#d83b5a';
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 4 + bob);
    ctx.lineTo(x + 15, y - 8 + bob);
    ctx.lineTo(x + 22, y + 4 + bob);
    ctx.fill();
  }

  // yeux
  ctx.fillStyle = '#222';
  ctx.fillRect(x + 11, y + 8 + bob, 3, 3);
  ctx.fillRect(x + 17, y + 8 + bob, 3, 3);

  // indicateur "!" si interactif
  ctx.fillStyle = '#ffd84a';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', x + 15, y - 10 + Math.sin(frame / 12) * 2);
  ctx.textAlign = 'left';
}
