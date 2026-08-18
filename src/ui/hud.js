// ---------------------------------------------------------------------------
// In-game HUD: hearts, stamina wheel, minimap, notifications, prompts,
// crosshair, quest tracker, damage flash.
// ---------------------------------------------------------------------------

export class HUD {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.notices = [];
    this._build();
  }

  _build() {
    const r = this.root;
    // hearts canvas (top-left)
    this.hearts = document.createElement('canvas');
    this.hearts.width = 260; this.hearts.height = 56;
    this.hearts.style.cssText = 'position:absolute;left:18px;top:14px;';
    r.appendChild(this.hearts);
    // stamina canvas (bottom-left)
    this.staminaCv = document.createElement('canvas');
    this.staminaCv.width = 160; this.staminaCv.height = 160;
    this.staminaCv.style.cssText = 'position:absolute;left:12px;bottom:8px;';
    r.appendChild(this.staminaCv);
    // minimap (top-right)
    this.minimap = document.createElement('canvas');
    this.minimap.width = 190; this.minimap.height = 190;
    this.minimap.style.cssText = 'position:absolute;right:14px;top:14px;border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.5);border:2px solid rgba(217,164,65,.55);';
    r.appendChild(this.minimap);
    // notifications
    this.noticeBox = document.createElement('div');
    this.noticeBox.style.cssText = 'position:absolute;top:80px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;';
    r.appendChild(this.noticeBox);
    // prompt
    this.prompt = document.createElement('div');
    this.prompt.style.cssText = 'position:absolute;bottom:26%;left:50%;transform:translateX(-50%);font-size:15px;letter-spacing:1px;color:#fff;background:rgba(10,14,22,.75);border:1px solid rgba(217,164,65,.7);padding:8px 18px;border-radius:20px;opacity:0;transition:opacity .15s;backdrop-filter:blur(3px);';
    r.appendChild(this.prompt);
    // crosshair
    this.cross = document.createElement('div');
    this.cross.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.85);opacity:0;box-shadow:0 0 6px rgba(255,255,255,.8);';
    r.appendChild(this.cross);
    // arrow count under crosshair
    this.arrowCount = document.createElement('div');
    this.arrowCount.style.cssText = 'position:absolute;left:50%;top:calc(50% + 22px);transform:translateX(-50%);font-size:13px;color:#ffe9a0;opacity:0;text-shadow:0 1px 3px #000;';
    r.appendChild(this.arrowCount);
    // quest tracker (bottom-right)
    this.quest = document.createElement('div');
    this.quest.style.cssText = 'position:absolute;right:18px;bottom:16px;font-size:12px;color:rgba(255,244,214,.75);text-align:right;text-shadow:0 1px 4px #000;letter-spacing:.5px;line-height:1.7;';
    r.appendChild(this.quest);
    // stamina-out warning
    this.warn = document.createElement('div');
    this.warn.style.cssText = 'position:absolute;left:50%;bottom:24%;transform:translateX(-50%);font-size:15px;color:#ff8a80;opacity:0;transition:opacity .2s;text-shadow:0 1px 4px #000;';
    r.appendChild(this.warn);
    // intro hint
    this.hint = document.createElement('div');
    this.hint.style.cssText = 'position:absolute;left:50%;bottom:34px;transform:translateX(-50%);font-size:13px;color:rgba(255,255,255,.8);text-shadow:0 1px 4px #000;opacity:0;transition:opacity .6s;text-align:center;pointer-events:none;';
    r.appendChild(this.hint);
  }

  notify(text, kind = 'info', dur = 2.6) {
    const el = document.createElement('div');
    const colors = {
      info: 'rgba(220,228,240,.92)',
      quest: '#ffe9a0',
      orb: '#ffd78a',
      korok: '#8affb4',
      heart: '#ff8a90',
      rupee: '#7fd8f0',
      enemy: '#ff9a80',
      warn: '#ff8a80',
      loot: '#ffd78a',
    };
    el.textContent = text;
    el.style.cssText = `font-size:14px;letter-spacing:.5px;color:${colors[kind] || colors.info};background:rgba(10,14,22,.72);border-radius:16px;padding:7px 16px;opacity:0;transform:translateY(-6px);transition:all .25s;box-shadow:0 2px 10px rgba(0,0,0,.4);`;
    this.noticeBox.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'translateY(0)'; });
    this.notices.push({ el, t: 0, dur });
    // keep max 4
    while (this.notices.length > 4) {
      const old = this.notices.shift();
      if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }

  hintMsg(text, dur = 0) {
    this.hint.textContent = text;
    this.hint.style.opacity = '1';
    this.hintT = dur;
  }

  pulse(kind) {
    // small center flash for pickups
  }

  setPrompt(label) {
    if (label) {
      this.prompt.innerHTML = `<span style="color:#ffe9a0;font-weight:700">E</span> — ${label}`;
      this.prompt.style.opacity = '1';
    } else {
      this.prompt.style.opacity = '0';
    }
  }

  update(dt) {
    const s = this.game.save;
    const p = this.game.player;
    this._drawHearts();
    this._drawStamina();
    this._drawMinimap();
    this._drawCrosshair(p);
    this._drawQuest();
    this._updateNotices(dt);
    if (this.hintT !== undefined && this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.hint.style.opacity = '0';
    }
    // stamina warning
    const low = p.stamina <= 0.001 && (p.state === 'climb' || p.aiming);
    this.warn.style.opacity = low ? '1' : '0';
  }

  _drawHearts() {
    const cv = this.hearts, ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    const h = this.game.player.hearts;
    const max = this.game.player.maxHearts;
    for (let i = 0; i < max; i++) {
      const row = Math.floor(i / 5), col = i % 5;
      const x = 14 + col * 46, y = 10 + row * 42;
      const filled = h >= i + 1;
      const half = !filled && h > i;
      this._heart(ctx, x, y, 16, filled ? '#ff4454' : '#3a1a1e', '#ff8894');
      if (half) this._heart(ctx, x, y, 16, '#ff4454', '#ff8894', 0.5);
    }
  }

  _heart(ctx, x, y, s, fill, stroke, half = 1) {
    ctx.save();
    if (half < 1) ctx.beginPath(); // clip left half for half hearts
    if (half < 1) ctx.rect(x - s, y - s, s, s * 2);
    if (half < 1) ctx.clip();
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.7);
    ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.6, y - s * 1.2, x, y - s * 0.25);
    ctx.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.4, y - s * 0.1, x, y + s * 0.7);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawStamina() {
    const cv = this.staminaCv, ctx = cv.getContext('2d');
    const cx = 80, cy = 80, R = 62;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const frac = this.game.player.stamina / this.game.player.maxStamina;
    const startA = Math.PI * 0.85, sweep = Math.PI * 1.3;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    // bg
    ctx.beginPath();
    ctx.arc(cx, cy, R, startA, startA + sweep);
    ctx.strokeStyle = 'rgba(12,16,24,.6)';
    ctx.stroke();
    // value
    ctx.beginPath();
    ctx.arc(cx, cy, R, startA, startA + sweep * frac);
    ctx.strokeStyle = frac < 0.25 ? '#ff8a80' : '#ffe9a0';
    ctx.shadowColor = '#ffe9a0';
    ctx.shadowBlur = frac < 0.25 ? 14 : 6;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // spokes
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 10; i++) {
      const a = startA + (sweep * i) / 10;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (R - 10), cy + Math.sin(a) * (R - 10));
      ctx.lineTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10));
      ctx.stroke();
    }
    // stamina icon (lightning) when draining
    if (this.game.player.state === 'climb' || this.game.player.aiming || (this.game.input.isDown('shift'))) {
      ctx.fillStyle = 'rgba(255,233,160,.9)';
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 26);
      ctx.lineTo(cx - 12, cy + 2);
      ctx.lineTo(cx - 2, cy + 2);
      ctx.lineTo(cx - 4, cy + 26);
      ctx.lineTo(cx + 12, cy - 4);
      ctx.lineTo(cx + 2, cy - 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawMinimap() {
    const cv = this.minimap, ctx = cv.getContext('2d');
    const N = cv.width;
    ctx.clearRect(0, 0, N, N);
    const t = this.game.terrain;
    // rotate to player heading
    ctx.save();
    ctx.translate(N / 2, N / 2);
    ctx.rotate(-this.game.player.yaw);
    const px = this.game.player.pos.x, pz = this.game.player.pos.z;
    // terrain shade
    for (let i = 0; i < 26; i++) {
      for (let j = 0; j < 26; j++) {
        const wx = px + (i - 13) * 12;
        const wz = pz + (j - 13) * 12;
        const h = t.heightAt(wx, wz);
        const g = Math.min(1, Math.max(0, (h - 4) / 100));
        ctx.fillStyle = `rgba(${30 + g * 30},${70 + g * 80},${45 + g * 40},0.9)`;
        ctx.fillRect((i - 13) * (N / 26) - 1, (j - 13) * (N / 26) - 1, N / 26 + 2, N / 26 + 2);
      }
    }
    // water
    for (let i = 0; i < 26; i++) {
      for (let j = 0; j < 26; j++) {
        const wx = px + (i - 13) * 12;
        const wz = pz + (j - 13) * 12;
        const h = t.heightAt(wx, wz);
        if (h < 8.4) {
          ctx.fillStyle = 'rgba(70,140,200,.75)';
          ctx.fillRect((i - 13) * (N / 26) - 1, (j - 13) * (N / 26) - 1, N / 26 + 2, N / 26 + 2);
        }
      }
    }
    // landmarks (world-space dots, rotated with player)
    const toPx = (wx, wz) => {
      const dx = wx - px, dz = wz - pz;
      const k = N / (2 * 240);
      return [dx * k, dz * k];
    };
    const dot = (wx, wz, color, size) => {
      const [dx, dz] = toPx(wx, wz);
      if (Math.hypot(dx, dz) > N * 0.72) return; // off-map
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(dx, dz, size, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const sh of this.game.sanctuaries) {
      dot(sh.x, sh.z, sh.cleared ? '#40d0a0' : '#4ac8ff', 4);
    }
    if (this.game.watcher && !this.game.save.watcherDead) {
      dot(this.game.watcher.pos.x, this.game.watcher.pos.z, '#ff5566', 4);
    }
    // seeds (found)
    for (const [sx, sz] of this.game.save.seedsFound) dot(sx, sz, '#7dffa8', 2);
    // player
    ctx.beginPath();
    ctx.fillStyle = '#ffffff';
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -8);
    ctx.stroke();
    ctx.restore();
    // north indicator
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.font = '11px Inter';
    ctx.textAlign = 'center';
    ctx.fillText('N', N / 2, 14);
  }

  _drawCrosshair(p) {
    this.cross.style.opacity = p.aiming ? '1' : '0';
    this.arrowCount.style.opacity = p.aiming ? '1' : '0';
    if (p.aiming) {
      this.arrowCount.textContent = `▲ ${p.arrows}`;
      // aim reticle (dynamic ring)
      const size = 26 + (this.game.input.mouse.rmbPressed ? -4 : 0);
      this.cross.style.width = this.cross.style.height = `${Math.max(4, size * 0.4)}px`;
    } else {
      this.cross.style.width = this.cross.style.height = '6px';
    }
  }

  _drawQuest() {
    const s = this.game.save;
    const cleared = s.sanctuaries.length;
    const total = this.game.sanctuaries.length;
    let lines = [];
    if (cleared < total) {
      lines.push(`✦ Sanctuaries  ${cleared} / ${total}`);
    } else if (!s.watcherDead) {
      lines.push('✦ Face the Watcher of the Mountain');
    } else if (!this.game.endingShown) {
      lines.push('✦ The wilds are at peace');
    }
    lines.push(`✦ Seed Spirits  ${s.seedsFound.length} / ${s.seedTotal}`);
    if (s.orbs > 0 && s.orbs < 4) lines.push(`✦ Spirit Orbs  ${s.orbs} / 4 — offer them at the Goddess Statue`);
    this.quest.innerHTML = lines.map(l => `<div>${l}</div>`).join('');
  }

  _updateNotices(dt) {
    for (let i = this.notices.length - 1; i >= 0; i--) {
      const n = this.notices[i];
      n.t += dt;
      if (n.t > n.dur) {
        n.el.style.opacity = '0';
        n.el.style.transform = 'translateY(-6px)';
        if (n.t > n.dur + 0.4) {
          if (n.el.parentNode) n.el.parentNode.removeChild(n.el);
          this.notices.splice(i, 1);
        }
      }
    }
  }

  damageFlash() {
    const f = document.getElementById('flash');
    if (!f) return;
    f.style.opacity = '0.85';
    setTimeout(() => { f.style.opacity = '0'; }, 120);
  }
}
