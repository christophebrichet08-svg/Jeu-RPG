/* =========================================================================
   battle.js — Combat au tour par tour (style Pokémon)
   ========================================================================= */

const MAX_PARTY = 4;

function calcDamage(attacker, move, defender) {
  const atk = attacker.atk * (1 + 0.25 * attacker.atkStage);
  const base = (move.power * atk / defender.def) * 0.55 + 2;
  const mult = typeMult(move.type, defender.type);
  const rand = 0.85 + Math.random() * 0.15;
  return { dmg: Math.max(1, Math.round(base * mult * rand)), mult };
}

class Battle {
  constructor(party, enemy, opts) {
    this.party = party;
    this.active = party.find((c) => c.hp > 0) || party[0];
    this.enemy = enemy;
    this.isBoss = !!(opts && opts.isBoss);
    this.captureStones = opts ? opts.captureStones : 0;
    this.onEnd = opts && opts.onEnd ? opts.onEnd : () => {};
    this.spentStones = 0;

    this.phase = 'msg';
    this.queue = [];
    this.onQueueDone = null;
    this.full = ''; this.shown = 0; this.typing = false;

    this.menuCursor = 0;     // 0..3
    this.moveCursor = 0;
    this.partyCursor = 0;

    // animation barres de PV
    this.enemyShownHp = enemy.hp;
    this.playerShownHp = this.active.hp;
    this.shake = 0;

    this.say([`Un ${enemy.name} sauvage surgit des hautes herbes !`], () => this.toMenu());
    if (this.isBoss) {
      this.queue = [];
      this.say([
        'Le SANGLIER MAUDIT se dresse devant toi, les yeux flamboyants !',
        'Brise la malédiction des Ardennes !',
      ], () => this.toMenu());
    }
  }

  /* ---------- messages ---------- */
  say(lines, done) {
    this.queue = lines.slice();
    this.onQueueDone = done || null;
    this.phase = 'msg';
    this._startLine();
  }
  _startLine() {
    this.full = this.queue.shift();
    this.shown = 0; this.typing = true;
  }
  advanceMsg() {
    if (this.typing) { this.shown = this.full.length; this.typing = false; return; }
    if (this.queue.length) { this._startLine(); return; }
    const done = this.onQueueDone; this.onQueueDone = null;
    if (done) done();
  }

  toMenu() { this.phase = 'menu'; this.menuCursor = 0; }

  /* ---------- entrée clavier (touches discrètes) ---------- */
  handleKey(key) {
    const confirm = (key === ' ' || key === 'e' || key === 'Enter');
    const cancel = (key === 'x' || key === 'Escape');
    const up = (key === 'ArrowUp' || key === 'z' || key === 'w');
    const down = (key === 'ArrowDown' || key === 's');
    const left = (key === 'ArrowLeft' || key === 'q' || key === 'a');
    const right = (key === 'ArrowRight' || key === 'd');

    if (this.phase === 'msg') { if (confirm || cancel) this.advanceMsg(); return; }

    if (this.phase === 'menu') {
      if (up || down) this.menuCursor ^= 2;
      if (left || right) this.menuCursor ^= 1;
      this.menuCursor &= 3;
      if (confirm) this._chooseMenu();
      return;
    }

    if (this.phase === 'move') {
      const n = this.active.moves.length;
      if (down) this.moveCursor = Math.min(n, this.moveCursor + 1);  // n = case "Retour"
      if (up) this.moveCursor = Math.max(0, this.moveCursor - 1);
      if (cancel) { this.toMenu(); return; }
      if (confirm) {
        if (this.moveCursor === n) { this.toMenu(); return; }
        const mv = MOVES[this.active.moves[this.moveCursor]];
        this.takeTurn({ kind: 'move', move: mv });
      }
      return;
    }

    if (this.phase === 'party') {
      const n = this.party.length;
      if (down) this.partyCursor = Math.min(n, this.partyCursor + 1);
      if (up) this.partyCursor = Math.max(0, this.partyCursor - 1);
      if (cancel && !this.forcedSwitch) { this.toMenu(); return; }
      if (confirm) {
        if (this.partyCursor === n) { if (!this.forcedSwitch) this.toMenu(); return; }
        const target = this.party[this.partyCursor];
        if (target === this.active) { return; }
        if (target.hp <= 0) { this.say(['Cette créature est K.O. !'], () => { this.phase = 'party'; }); return; }
        const forced = this.forcedSwitch;
        this.forcedSwitch = false;
        this.active = target;
        this.playerShownHp = target.hp;
        if (forced) this.say([`En avant, ${target.name} !`], () => this.toMenu());
        else this.takeTurn({ kind: 'switch' });
      }
      return;
    }
  }

  _chooseMenu() {
    if (this.menuCursor === 0) { this.phase = 'move'; this.moveCursor = 0; }
    else if (this.menuCursor === 1) this._tryCapture();
    else if (this.menuCursor === 2) { this.phase = 'party'; this.partyCursor = 0; }
    else this._tryFlee();
  }

  /* ---------- déroulé d'un tour ---------- */
  takeTurn(playerAction) {
    const actions = [];
    // action du joueur
    actions.push({ who: 'player', action: playerAction, spd: this.active.spd });
    // changer = le joueur agit en premier, l'ennemi attaque ensuite
    if (playerAction.kind === 'switch') {
      this.active = this.active; // déjà changé par l'appelant ? non : on change ici
    }
    actions.push({ who: 'enemy', action: { kind: 'move', move: MOVES[pick(this.enemy.moves)] }, spd: this.enemy.spd });

    // ordre : changement toujours en premier, sinon par vitesse
    actions.sort((a, b) => {
      if (a.action.kind === 'switch') return -1;
      if (b.action.kind === 'switch') return 1;
      return b.spd - a.spd;
    });

    const msgs = [];
    const steps = [];
    for (const a of actions) steps.push(a);
    this._resolveSteps(steps, 0);
  }

  _resolveSteps(steps, i) {
    if (i >= steps.length) {
      // fin du tour
      if (this.enemy.hp <= 0) return this._enemyFainted();
      if (this.active.hp <= 0) return this._playerFainted();
      this.toMenu();
      return;
    }
    const step = steps[i];
    const next = () => {
      if (this.enemy.hp <= 0) return this._enemyFainted();
      if (this.active.hp <= 0) return this._playerFainted();
      this._resolveSteps(steps, i + 1);
    };

    if (step.who === 'player' && step.action.kind === 'switch') {
      this.say([`${this.active.name}, à toi de jouer !`], next);
      return;
    }

    const move = step.action.move;
    const attacker = step.who === 'player' ? this.active : this.enemy;
    const defender = step.who === 'player' ? this.enemy : this.active;
    const who = step.who === 'player' ? attacker.name : `Le ${attacker.name} ennemi`;

    if (move.effect === 'buffAtk') {
      attacker.atkStage = Math.min(3, attacker.atkStage + 1);
      this.say([`${who} utilise ${move.name} ! Son attaque augmente.`], next);
      return;
    }
    if (move.effect === 'heal') {
      const h = Math.round(attacker.maxHp * 0.4);
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + h);
      this.say([`${who} utilise ${move.name} et récupère des PV.`], next);
      return;
    }

    const { dmg, mult } = calcDamage(attacker, move, defender);
    defender.hp = Math.max(0, defender.hp - dmg);
    this.shake = step.who === 'player' ? 12 : -12;
    const extra = mult > 1 ? ' C’est super efficace !' : (mult < 1 ? ' Ce n’est pas très efficace...' : '');
    this.say([`${who} utilise ${move.name} !` + extra], next);
  }

  _enemyFainted() {
    const lines = [`Le ${this.enemy.name} ennemi est vaincu !`];
    if (this.isBoss) {
      this.say(lines, () => this.onEnd('bosswin'));
      return;
    }
    const reward = xpReward(this.enemy);
    const lv = gainXp(this.active, reward);
    lines.push(`${this.active.name} gagne ${reward} points d’expérience.`);
    if (lv > 0) lines.push(`${this.active.name} monte au niveau ${this.active.level} !`);
    this.say(lines, () => this.onEnd('win'));
  }

  _playerFainted() {
    this.say([`${this.active.name} est K.O. !`], () => {
      const alive = this.party.filter((c) => c.hp > 0);
      if (alive.length === 0) {
        this.say(['Tu n’as plus de créature en état de combattre...'], () => this.onEnd('lose'));
      } else {
        this.forcedSwitch = true;
        this.phase = 'party';
        this.partyCursor = this.party.indexOf(alive[0]);
        this.say(['Choisis ta prochaine créature.'], () => { this.phase = 'party'; });
      }
    });
  }

  _tryCapture() {
    if (this.isBoss) { this.say(['On ne capture pas le Sanglier Maudit ! Il faut le vaincre !'], () => this.toMenu()); return; }
    if (this.captureStones - this.spentStones <= 0) { this.say(['Tu n’as plus de Pierre de Capture !'], () => this.toMenu()); return; }
    if (this.party.length >= MAX_PARTY) { this.say(['Ton équipe est déjà complète !'], () => this.toMenu()); return; }
    this.spentStones++;
    const ratio = this.enemy.hp / this.enemy.maxHp;
    const chance = Math.min(0.95, Math.max(0.12, 0.45 + (1 - ratio) * 0.55));
    if (Math.random() < chance) {
      this.enemy.hp = this.enemy.maxHp;
      this.party.push(this.enemy);
      this.say([`Tu lances une Pierre de Capture...`, `Génial ! ${this.enemy.name} rejoint ton équipe !`], () => this.onEnd('caught'));
    } else {
      this.say([`Tu lances une Pierre de Capture...`, `Oh non ! ${this.enemy.name} s’est libéré !`],
        () => this._resolveSteps([{ who: 'enemy', action: { kind: 'move', move: MOVES[pick(this.enemy.moves)] }, spd: this.enemy.spd }], 0));
    }
  }

  _tryFlee() {
    if (this.isBoss) { this.say(['Impossible de fuir le combat décisif !'], () => this.toMenu()); return; }
    const chance = Math.min(0.95, Math.max(0.3, 0.5 + (this.active.spd - this.enemy.spd) * 0.03));
    if (Math.random() < chance) this.say(['Tu prends la fuite !'], () => this.onEnd('fled'));
    else this.say(['Tu n’arrives pas à fuir !'],
      () => this._resolveSteps([{ who: 'enemy', action: { kind: 'move', move: MOVES[pick(this.enemy.moves)] }, spd: this.enemy.spd }], 0));
  }

  /* ---------- mise à jour (animations) ---------- */
  update() {
    if (this.typing) {
      this.shown = Math.min(this.full.length, this.shown + 1.6);
      if (this.shown >= this.full.length) this.typing = false;
    }
    // barres de PV qui glissent
    this.enemyShownHp += (this.enemy.hp - this.enemyShownHp) * 0.2;
    this.playerShownHp += (this.active.hp - this.playerShownHp) * 0.2;
    if (Math.abs(this.shake) > 0.5) this.shake *= 0.8; else this.shake = 0;
  }

  /* ---------- rendu ---------- */
  draw(ctx) {
    const W = 720, H = 528;
    // fond
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#bfe6ff'); sky.addColorStop(0.6, '#dff3d8'); sky.addColorStop(1, '#a8d88a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H - 120);
    ctx.fillStyle = '#8fc96a'; ctx.fillRect(0, H - 220, W, 100);

    // plateformes
    ctx.fillStyle = 'rgba(90,150,70,.5)';
    ctx.beginPath(); ctx.ellipse(520, 250, 130, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(200, 360, 150, 34, 0, 0, Math.PI * 2); ctx.fill();

    // créatures
    const esh = this.enemy.hp > 0 ? 0 : 1;
    ctx.save();
    if (this.shake < 0) ctx.translate(Math.sin(Date.now() / 20) * 4, 0);
    drawCreatureSprite(ctx, this.enemy.art, 520, 215 + esh * 30, 14, false);
    ctx.restore();
    ctx.save();
    if (this.shake > 0) ctx.translate(Math.sin(Date.now() / 20) * 4, 0);
    if (this.active.hp > 0) drawCreatureSprite(ctx, this.active.art, 200, 320, 17, true);
    ctx.restore();

    // boîtes d'info
    this._infoBox(ctx, 30, 40, this.enemy, this.enemyShownHp, false);
    this._infoBox(ctx, 400, 270, this.active, this.playerShownHp, true);

    // boîte de texte / commandes
    this._panel(ctx, 16, H - 116, W - 32, 100);
    if (this.phase === 'msg') {
      this._text(ctx, this.full.substring(0, Math.floor(this.shown)), 40, H - 80);
    } else if (this.phase === 'menu') {
      this._text(ctx, `Que doit faire ${this.active.name} ?`, 40, H - 80);
      this._commandBox(ctx);
    } else if (this.phase === 'move') {
      this._moveBox(ctx);
    } else if (this.phase === 'party') {
      this._partyBox(ctx);
    }
  }

  _panel(ctx, x, y, w, h) {
    ctx.fillStyle = '#f8f8f0'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#384048'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.strokeStyle = '#a0a8b0'; ctx.lineWidth = 2; ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  }

  _text(ctx, t, x, y) {
    ctx.fillStyle = '#303840';
    ctx.font = '22px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    // retour à la ligne simple
    const words = t.split(' '); let line = '', yy = y;
    for (const w of words) {
      if (ctx.measureText(line + w).width > 520) { ctx.fillText(line, x, yy); line = ''; yy += 28; }
      line += w + ' ';
    }
    ctx.fillText(line, x, yy);
  }

  _infoBox(ctx, x, y, cr, shownHp, isPlayer) {
    const w = 290, h = isPlayer ? 84 : 70;
    ctx.fillStyle = '#f8f8f0'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#384048'; ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = '#303840'; ctx.font = 'bold 20px "Trebuchet MS",sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(cr.name, x + 14, y + 26);
    ctx.font = '16px "Trebuchet MS",sans-serif';
    ctx.fillText('N.' + cr.level, x + w - 56, y + 26);

    // barre PV
    const bx = x + 60, by = y + 40, bw = w - 80;
    ctx.fillStyle = '#d8b03a'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText('PV', x + 18, by + 11);
    ctx.fillStyle = '#384048'; ctx.fillRect(bx - 2, by - 2, bw + 4, 12);
    ctx.fillStyle = '#202830'; ctx.fillRect(bx, by, bw, 8);
    const ratio = Math.max(0, shownHp / cr.maxHp);
    ctx.fillStyle = ratio > 0.5 ? '#48c050' : (ratio > 0.2 ? '#e0c020' : '#d83b3b');
    ctx.fillRect(bx, by, bw * ratio, 8);
    if (isPlayer) {
      ctx.fillStyle = '#303840'; ctx.font = '16px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(Math.ceil(shownHp) + ' / ' + cr.maxHp, x + w - 14, y + 76);
      // barre d'XP
      ctx.fillStyle = '#384048'; ctx.fillRect(bx - 2, by + 16, bw + 4, 6);
      ctx.fillStyle = '#3fa0e0'; ctx.fillRect(bx, by + 17, bw * (cr.xp / cr.xpNext), 4);
      ctx.textAlign = 'left';
    }
  }

  _commandBox(ctx) {
    const labels = ['ATTAQUE', 'CAPTURE', 'ÉQUIPE', 'FUITE'];
    const bx = 470, by = 528 - 116, bw = 234, bh = 100;
    this._panel(ctx, bx, by, bw, bh);
    ctx.font = '19px "Trebuchet MS",sans-serif'; ctx.textAlign = 'left';
    for (let i = 0; i < 4; i++) {
      const cx = bx + 24 + (i % 2) * 110;
      const cy = by + 38 + Math.floor(i / 2) * 38;
      ctx.fillStyle = '#303840';
      ctx.fillText(labels[i], cx, cy);
      if (this.menuCursor === i) { ctx.fillStyle = '#d83b3b'; ctx.fillText('▶', cx - 18, cy); }
    }
  }

  _moveBox(ctx) {
    const moves = this.active.moves;
    ctx.font = '19px "Trebuchet MS",sans-serif'; ctx.textAlign = 'left';
    for (let i = 0; i < moves.length; i++) {
      const mv = MOVES[moves[i]];
      const y = 528 - 92 + i * 26;
      ctx.fillStyle = '#303840';
      ctx.fillText(`${mv.name}  (${mv.type})`, 60, y);
      if (this.moveCursor === i) { ctx.fillStyle = '#d83b3b'; ctx.fillText('▶', 38, y); }
    }
    const yb = 528 - 92 + moves.length * 26;
    ctx.fillStyle = '#303840'; ctx.fillText('Retour', 60, yb);
    if (this.moveCursor === moves.length) { ctx.fillStyle = '#d83b3b'; ctx.fillText('▶', 38, yb); }
  }

  _partyBox(ctx) {
    ctx.font = '18px "Trebuchet MS",sans-serif'; ctx.textAlign = 'left';
    for (let i = 0; i < this.party.length; i++) {
      const c = this.party[i];
      const y = 528 - 96 + i * 22;
      ctx.fillStyle = c.hp > 0 ? '#303840' : '#a0a0a0';
      ctx.fillText(`${c.name}  N.${c.level}  PV ${c.hp}/${c.maxHp}` + (c === this.active ? '  (actif)' : ''), 60, y);
      if (this.partyCursor === i) { ctx.fillStyle = '#d83b3b'; ctx.fillText('▶', 38, y); }
    }
    if (!this.forcedSwitch) {
      const y = 528 - 96 + this.party.length * 22;
      ctx.fillStyle = '#303840'; ctx.fillText('Retour', 60, y);
      if (this.partyCursor === this.party.length) { ctx.fillStyle = '#d83b3b'; ctx.fillText('▶', 38, y); }
    }
  }
}

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
