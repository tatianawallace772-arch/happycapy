// ---------------------------------------------------------------------------
// Title / pause / game-over / upgrade / intro / ending overlays.
// ---------------------------------------------------------------------------
import { audio } from '../core/audio.js';

const btn = (label, primary = false) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.style.cssText = `font-family:Inter,sans-serif;font-size:15px;letter-spacing:2px;padding:14px 46px;border-radius:30px;cursor:pointer;transition:all .15s;
    color:${primary ? '#10141c' : '#ffe9a0'};
    background:${primary ? 'linear-gradient(180deg,#f3d27a,#d9a441)' : 'rgba(255,255,255,.05)'};
    border:${primary ? 'none' : '1px solid rgba(217,164,65,.55)'};`;
  b.onmouseover = () => { if (!primary) b.style.background = 'rgba(217,164,65,.15)'; };
  b.onmouseout = () => { if (!primary) b.style.background = 'rgba(255,255,255,.05)'; };
  return b;
};

export class Menus {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this._buildTitle();
    this._buildPause();
    this._buildGameOver();
    this._buildUpgrade();
    this._buildIntro();
    this._buildEnding();
    this._buildControlsModal();
  }

  _overlay(id, display = 'none') {
    const d = document.createElement('div');
    d.id = id;
    d.style.cssText = `position:absolute;inset:0;display:${display};flex-direction:column;align-items:center;justify-content:center;gap:18px;
      background:radial-gradient(ellipse at 50% 40%, rgba(10,16,28,.88) 0%, rgba(4,6,10,.96) 75%);
      z-index:50;pointer-events:auto;text-align:center;padding:20px;`;
    this.root.appendChild(d);
    return d;
  }

  // ------------------------------------------------------------ title screen
  _buildTitle() {
    const t = this._overlay('title', 'flex');
    const logo = document.createElement('div');
    logo.style.cssText = "font-family:'Cinzel',serif;font-weight:900;font-size:clamp(38px,7vw,74px);letter-spacing:10px;color:#f3d27a;text-shadow:0 0 40px rgba(217,164,65,.45), 0 4px 0 #7a5a1e;";
    logo.textContent = 'WILD HORIZON';
    const sub = document.createElement('div');
    sub.style.cssText = 'font-size:13px;letter-spacing:5px;color:#9aa7b8;text-transform:uppercase;';
    sub.textContent = 'an open-world tribute to Breath of the Wild';
    const tag = document.createElement('div');
    tag.style.cssText = 'font-size:12px;color:#6b7686;margin-bottom:14px;max-width:520px;line-height:1.7;';
    tag.textContent = 'Climb the Great Plateau, glide across the wilds, solve sanctuary puzzles, and face the Watcher of the Mountain. Everything is procedurally generated — terrain, forests, sounds, and light.';
    t.appendChild(logo);
    t.appendChild(sub);
    t.appendChild(tag);
    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
    this.titleBtns = btns;
    const newBtn = btn('NEW GAME', true);
    newBtn.onclick = () => this.game.startNewGame();
    btns.appendChild(newBtn);
    this.contBtn = null;
    if (this.game.hasSaveData) {
      const cont = btn('CONTINUE');
      cont.onclick = () => this.game.continueGame();
      btns.appendChild(cont);
      this.contBtn = cont;
    }
    const how = btn('HOW TO PLAY');
    how.onclick = () => { audio.uiClick(); this.showControls(); };
    btns.appendChild(how);
    t.appendChild(btns);
    const foot = document.createElement('div');
    foot.style.cssText = 'position:absolute;bottom:16px;font-size:11px;color:#556070;';
    foot.textContent = 'Original fan-made tribute · all art, music & sound generated in code';
    t.appendChild(foot);
    this.title = t;
  }

  // ------------------------------------------------------------ pause menu
  _buildPause() {
    const p = this._overlay('pause');
    const h = document.createElement('div');
    h.style.cssText = "font-family:'Cinzel',serif;font-size:34px;letter-spacing:8px;color:#ffe9a0;text-shadow:0 2px 0 #7a5a1e;";
    h.textContent = 'PAUSED';
    p.appendChild(h);
    const resume = btn('RESUME');
    resume.onclick = () => this.game.togglePause(false);
    const slate = btn('THE SLATE');
    slate.onclick = () => { this.game.togglePause(false); this.game.slate.toggle(true); };
    const how = btn('CONTROLS');
    how.onclick = () => this.showControls();
    const quit = btn('SAVE & QUIT TO TITLE');
    quit.onclick = () => this.game.quitToTitle();
    for (const b of [resume, slate, how, quit]) p.appendChild(b);
    this.pause = p;
  }

  // ------------------------------------------------------------ game over
  _buildGameOver() {
    const g = this._overlay('gameover');
    const h = document.createElement('div');
    h.style.cssText = "font-family:'Cinzel',serif;font-size:30px;letter-spacing:4px;color:#ff8a80;text-shadow:0 0 30px rgba(255,60,50,.4);";
    h.textContent = 'You fell in battle…';
    const sub = document.createElement('div');
    sub.style.cssText = 'font-size:13px;color:#9aa7b8;max-width:420px;line-height:1.7;';
    sub.textContent = 'But the wilds remember you. The world returns you to your last sanctuary, and your enemies stir once more.';
    g.appendChild(h);
    g.appendChild(sub);
    const respawn = btn('RETURN TO THE WILDS', true);
    respawn.onclick = () => this.game.respawn();
    g.appendChild(respawn);
    this.gameOver = g;
  }

  // ------------------------------------------------------------ upgrade
  _buildUpgrade() {
    const u = this._overlay('upgrade');
    const h = document.createElement('div');
    h.style.cssText = "font-family:'Cinzel',serif;font-size:26px;letter-spacing:3px;color:#ffe9a0;";
    h.textContent = 'The Goddess smiles upon you';
    const body = document.createElement('div');
    body.style.cssText = 'font-size:14px;color:#cdd6e4;max-width:430px;line-height:1.7;';
    body.textContent = 'Offer four Spirit Orbs to grow stronger. Choose your blessing:';
    u.appendChild(h);
    u.appendChild(body);
    const heartB = btn('❤  +1 HEART', true);
    heartB.onclick = () => { this.game.chooseUpgrade('heart'); this.hide('upgrade'); };
    const stamB = btn('✦  +1 STAMINA RING');
    stamB.onclick = () => { this.game.chooseUpgrade('stamina'); this.hide('upgrade'); };
    const cancel = btn('DECLINE');
    cancel.onclick = () => { audio.uiBack(); this.hide('upgrade'); this.game.pause(false); };
    u.appendChild(heartB);
    u.appendChild(stamB);
    u.appendChild(cancel);
    this.upgrade = u;
  }

  // ------------------------------------------------------------ intro
  _buildIntro() {
    const i = this._overlay('intro');
    i.style.background = 'rgba(3,4,7,.93)';
    const lines = [
      'One hundred years ago, the wilds fell silent.',
      'A lone wanderer was laid to rest in the mountain chamber…',
      'and the wilds held their breath, waiting.',
      'Today, the chamber stirs.',
      'Wake up, traveller.',
    ];
    const text = document.createElement('div');
    text.style.cssText = "font-family:'Cinzel',serif;font-size:clamp(18px,2.6vw,30px);color:#e8e4d8;letter-spacing:2px;line-height:1.9;text-shadow:0 0 24px rgba(217,164,65,.25);";
    text.textContent = '';
    i.appendChild(text);
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:12px;color:#6b7686;letter-spacing:2px;';
    hint.textContent = 'click to skip';
    i.appendChild(hint);
    this.intro = i;
    this.introLines = lines;
  }

  // ------------------------------------------------------------ ending
  _buildEnding() {
    const e = this._overlay('ending');
    const h = document.createElement('div');
    h.style.cssText = "font-family:'Cinzel',serif;font-size:clamp(28px,4vw,44px);letter-spacing:6px;color:#ffe9a0;text-shadow:0 0 40px rgba(217,164,65,.5);";
    h.textContent = 'THE WILDS RESTORED';
    const body = document.createElement('div');
    body.style.cssText = 'font-size:14px;color:#cdd6e4;max-width:480px;line-height:1.8;';
    this.endBody = body;
    e.appendChild(h);
    e.appendChild(body);
    const free = btn('CONTINUE EXPLORING', true);
    free.onclick = () => { audio.uiClick(); this.hide('ending'); this.game.endingShown = true; this.game.pause(false); };
    e.appendChild(free);
    this.ending = e;
  }

  // ------------------------------------------------------------ controls modal
  _buildControlsModal() {
    const m = this._overlay('controls', 'none');
    const box = document.createElement('div');
    box.style.cssText = 'background:rgba(10,14,22,.92);border:1px solid rgba(217,164,65,.4);border-radius:18px;padding:26px 34px;max-width:560px;width:90%;';
    const h = document.createElement('div');
    h.style.cssText = "font-family:'Cinzel',serif;font-size:22px;letter-spacing:3px;color:#ffe9a0;margin-bottom:16px;";
    h.textContent = 'HOW TO PLAY';
    box.appendChild(h);
    const rows = [
      ['W A S D', 'Move'],
      ['Shift', 'Sprint — drains the stamina wheel'],
      ['Space', 'Jump · hold in air for the paraglider · jump off walls while climbing'],
      ['Left Click', 'Sword — 3-hit combo'],
      ['Right Click', 'Aim the bow (slow-motion) — click to fire'],
      ['E', 'Interact: enter sanctuaries, lift rocks, open chests, talk'],
      ['Tab', 'The Slate (map · inventory · quests)'],
      ['Esc', 'Pause'],
      ['Mouse', 'Look · scroll to zoom'],
      ['', 'Climb any steep cliff. Glide from the plateau. Swim the lake. Find all 4 sanctuaries, offer your orbs at the Goddess Statue, then face the Watcher.'],
    ];
    for (const [k, v] of rows) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:16px;padding:7px 0;font-size:13px;border-bottom:1px solid rgba(255,255,255,.06);';
      const kd = document.createElement('span');
      kd.textContent = k;
      kd.style.cssText = 'color:#ffe9a0;font-weight:600;min-width:110px;';
      const vd = document.createElement('span');
      vd.textContent = v;
      vd.style.cssText = 'color:#b9c3d0;';
      row.appendChild(kd); row.appendChild(vd);
      box.appendChild(row);
    }
    const close = btn('GOT IT', true);
    close.onclick = () => { audio.uiClick(); this.hide('controls'); };
    box.appendChild(close);
    m.appendChild(box);
  }

  refreshSaveButton(hasSave) {
    if (hasSave && !this.contBtn) {
      this.contBtn = btn('CONTINUE');
      this.contBtn.onclick = () => this.game.continueGame();
      this.titleBtns.insertBefore(this.contBtn, this.titleBtns.children[1]);
    } else if (!hasSave && this.contBtn) {
      this.contBtn.remove();
      this.contBtn = null;
    }
  }

  showControls() {
    audio.uiClick();
    this.show('controls');
  }

  // ------------------------------------------------------------ show/hide
  show(id) { const el = document.getElementById(id); if (el) { el.style.display = 'flex'; } }
  hide(id) { const el = document.getElementById(id); if (el) { el.style.display = 'none'; } }
  visible(id) { const el = document.getElementById(id); return el && el.style.display === 'flex'; }
  setPaused(menuId, paused) {
    if (menuId === 'pause') { this.pause.style.display = paused ? 'flex' : 'none'; }
    else if (menuId === 'title') { this.title.style.display = paused ? 'flex' : 'none'; }
  }

  // intro animation
  runIntro(onDone) {
    const i = this.intro;
    i.style.display = 'flex';
    const text = i.querySelector('div');
    let idx = 0;
    const step = () => {
      if (idx >= this.introLines.length) {
        i.style.display = 'none';
        onDone();
        return;
      }
      text.textContent = this.introLines[idx];
      idx++;
      this._introT = setTimeout(step, 2100);
    };
    const skip = () => {
      clearTimeout(this._introT);
      i.style.display = 'none';
      onDone();
    };
    i.onclick = skip;
    step();
  }
}
