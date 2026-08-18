// ---------------------------------------------------------------------------
// The Slate (Tab): full map, inventory, quest log, controls reference.
// ---------------------------------------------------------------------------

export class Slate {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.open = false;
    this.tab = 'map';
    this._build();
  }

  _build() {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;inset:0;background:rgba(6,9,15,.92);backdrop-filter:blur(6px);display:none;pointer-events:auto;font-family:Inter,sans-serif;';
    this.el = el;
    this.root.appendChild(el);

    // header
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:16px 26px;border-bottom:1px solid rgba(217,164,65,.3);';
    const title = document.createElement('div');
    title.style.cssText = "font-family:'Cinzel',serif;font-size:22px;letter-spacing:4px;color:#ffe9a0;";
    title.textContent = 'THE SLATE';
    head.appendChild(title);
    const close = document.createElement('button');
    close.textContent = 'Close [Tab]';
    close.style.cssText = 'font-family:Inter;font-size:13px;padding:8px 18px;border-radius:16px;border:1px solid rgba(217,164,65,.5);background:rgba(217,164,65,.12);color:#ffe9a0;cursor:pointer;';
    close.onclick = () => this.toggle(false);
    head.appendChild(close);
    el.appendChild(head);

    // tabs
    const tabs = document.createElement('div');
    tabs.style.cssText = 'display:flex;gap:6px;padding:10px 26px;';
    this.tabBtns = {};
    for (const [id, label] of [['map', 'Map'], ['inventory', 'Inventory'], ['quests', 'Quests'], ['controls', 'Controls']]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'font-family:Inter;font-size:13px;letter-spacing:1px;padding:7px 18px;border-radius:14px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.05);color:#cdd6e4;cursor:pointer;';
      b.onclick = () => this.setTab(id);
      tabs.appendChild(b);
      this.tabBtns[id] = b;
    }
    el.appendChild(tabs);

    // content
    this.content = document.createElement('div');
    this.content.style.cssText = 'flex:1;overflow:auto;padding:16px 26px;display:flex;';
    el.appendChild(this.content);
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    this._buildMap();
    this._buildInventory();
    this._buildQuests();
    this._buildControls();
  }

  _panel() {
    const d = document.createElement('div');
    d.style.cssText = 'flex:1;min-width:0;';
    return d;
  }

  _buildMap() {
    const p = this._panel();
    const cv = document.createElement('canvas');
    cv.width = 760; cv.height = 760;
    cv.style.cssText = 'max-width:100%;aspect-ratio:1;border-radius:12px;border:2px solid rgba(217,164,65,.4);';
    this.mapCv = cv;
    p.appendChild(cv);
    const leg = document.createElement('div');
    leg.style.cssText = 'margin-top:10px;font-size:12px;color:#9aa7b8;';
    leg.innerHTML = '<span style="color:#4ac8ff">■</span> Sanctuary&nbsp;&nbsp;<span style="color:#40d0a0">■</span> Cleared&nbsp;&nbsp;<span style="color:#7dffa8">●</span> Seed Spirit&nbsp;&nbsp;<span style="color:#ff5566">■</span> The Watcher';
    p.appendChild(leg);
    this.mapPanel = p;
    this.content.appendChild(p);
  }

  _drawMap() {
    if (!this.open || this.tab !== 'map' || !this.mapCv) return;
    const cv = this.mapCv, ctx = cv.getContext('2d');
    const N = cv.width;
    const t = this.game.terrain;
    const step = N / 160;
    for (let i = 0; i < 160; i++) {
      for (let j = 0; j < 160; j++) {
        const wx = -800 + (i / 160) * 1600 + step / 2;
        const wz = -800 + (j / 160) * 1600 + step / 2;
        const h = t.heightAt(wx, wz);
        let col;
        if (h < 8.4) col = 'rgba(64,130,190,.9)';
        else {
          const g = Math.min(1, Math.max(0, (h - 4) / 110));
          col = `rgb(${Math.round(34 + g * 40)},${Math.round(80 + g * 90)},${Math.round(50 + g * 44)})`;
        }
        ctx.fillStyle = col;
        ctx.fillRect(i * step, j * step, step + 0.5, step + 0.5);
      }
    }
    // landmarks
    const k = N / 1600;
    const mark = (x, z, color, size, label) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc((x + 800) * k, (z + 800) * k, size, 0, Math.PI * 2);
      ctx.fill();
      if (label) {
        ctx.font = '12px Inter';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#dfe6f0';
        ctx.fillText(label, (x + 800) * k, (z + 800) * k - 14);
      }
    };
    for (const sh of this.game.sanctuaries) {
      mark(sh.x, sh.z, sh.cleared ? '#40d0a0' : '#4ac8ff', 7, sh.site.name.split(' of ').pop());
    }
    if (this.game.watcher && !this.game.save.watcherDead) mark(this.game.watcher.pos.x, this.game.watcher.pos.z, '#ff5566', 8, 'The Watcher');
    for (const [sx, sz] of this.game.save.seedsFound) mark(sx, sz, '#7dffa8', 3.5);
    // player
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc((this.game.player.pos.x + 800) * k, (this.game.player.pos.z + 800) * k, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe9a0';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  _buildInventory() {
    const p = this._panel();
    p.style.display = 'none';
    p.innerHTML = '';
    const s = this.game.save;
    const items = [
      ['Blade of the Wilds', 'A well-worn sword. Three-hit combos, heavy finisher.', '⚔️', s => ''],
      ['Hunter\u2019s Bow', 'Held with the right mouse button. Slow-motion aim drains stamina.', '🏹', s => `Arrows: ${this.game.player.arrows}`],
      ['Spirit Orbs', 'Offer four at the Goddess Statue to grow stronger.', '🔮', s => `Held: ${s.orbs}`],
      ['Gems', 'The currency of the wilds. Dropped by enemies and chests.', '💎', s => `Held: ${s.rupees}`],
      ['Seed Spirits', 'Hidden throughout the land. Find them all.', '🌱', s => `Found: ${s.seedsFound.length} / ${s.seedTotal}`],
      ['Wildlings Slain', 'Scout creatures that guard camps across the wilds.', '👹', s => `Slain: ${s.wildlingsKilled}`],
    ];
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;';
    for (const [name, desc, icon, val] of items) {
      const card = document.createElement('div');
      card.style.cssText = 'background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:16px;';
      card.innerHTML = `<div style="font-size:26px;margin-bottom:6px">${icon}</div>
        <div style="color:#ffe9a0;font-weight:600;margin-bottom:4px">${name}</div>
        <div style="font-size:12px;color:#9aa7b8;line-height:1.5">${desc}</div>
        <div style="font-size:13px;color:#cdd6e4;margin-top:8px">${val(s)}</div>`;
      grid.appendChild(card);
    }
    p.appendChild(grid);
    this.invPanel = p;
    this.content.appendChild(p);
  }

  _buildQuests() {
    const p = this._panel();
    p.style.display = 'none';
    this.questPanel = p;
    this.content.appendChild(p);
  }

  _drawQuests() {
    if (!this.questPanel) return;
    const p = this.questPanel;
    const s = this.game.save;
    const cleared = s.sanctuaries.length, total = this.game.sanctuaries.length;
    p.innerHTML = '';
    const h = document.createElement('div');
    h.style.cssText = "font-family:'Cinzel',serif;color:#ffe9a0;letter-spacing:2px;font-size:18px;margin-bottom:14px;";
    h.textContent = 'Journal';
    p.appendChild(h);
    const quests = [
      {
        name: 'Awaken',
        desc: 'Wake on the Great Plateau, find the exit of the Resurrection Chamber, and step into the wilds.',
        done: s.introDone,
      },
      {
        name: 'Seek the Sanctuaries',
        desc: `Clear all ${total} sanctuaries scattered across the land. Each holds a puzzle — and a Spirit Orb.`,
        done: cleared >= total,
        prog: `${cleared} / ${total}`,
      },
      {
        name: 'Face the Watcher',
        desc: 'An ancient sentinel slumbers on the mountain. Destroy it and claim its treasure.',
        done: s.watcherDead,
      },
      {
        name: 'Gather Seed Spirits',
        desc: `${s.seedTotal} spirits hide across the wilds — under rocks, on stumps, atop peaks.`,
        prog: `${s.seedsFound.length} / ${s.seedTotal}`,
      },
      {
        name: 'Grow Stronger',
        desc: 'Offer 4 Spirit Orbs at the Goddess Statue in the Resurrection Chamber to earn a heart or more stamina.',
        prog: `${s.orbs} / 4 orbs`,
      },
    ];
    for (const q of quests) {
      const row = document.createElement('div');
      row.style.cssText = `background:rgba(255,255,255,${q.done ? '.03' : '.06'});border:1px solid ${q.done ? 'rgba(64,208,160,.4)' : 'rgba(255,255,255,.12)'};border-radius:12px;padding:14px 18px;margin-bottom:10px;`;
      row.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center">
          <span style="color:${q.done ? '#40d0a0' : '#ffe9a0'};font-weight:600">${q.done ? '✓ ' : '◈ '}${q.name}</span>
          ${q.prog ? `<span style="color:#9aa7b8;font-size:12px">${q.prog}</span>` : ''}
        </div>
        <div style="font-size:12px;color:#9aa7b8;margin-top:5px;line-height:1.5">${q.desc}</div>`;
      p.appendChild(row);
    }
  }

  _buildControls() {
    const p = this._panel();
    p.style.display = 'none';
    const rows = [
      ['W A S D', 'Move'],
      ['Shift', 'Sprint (drains stamina)'],
      ['Space', 'Jump · hold in air to glide · jump off walls while climbing'],
      ['Left Mouse', 'Sword attack (3-hit combo)'],
      ['Right Mouse', 'Aim bow (slow-motion, drains stamina)'],
      ['E', 'Interact / talk / open / collect'],
      ['Tab', 'Open the Slate'],
      ['Esc', 'Pause'],
      ['Mouse', 'Look around · scroll to zoom camera'],
      ['—', 'Climb any steep wall. Watch your stamina!'],
      ['—', 'Swim across lakes, or jump out near the shore.'],
    ];
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:auto 1fr;gap:10px 22px;align-content:start;font-size:14px;';
    for (const [k, v] of rows) {
      const kd = document.createElement('div');
      kd.textContent = k;
      kd.style.cssText = 'color:#ffe9a0;font-weight:600;min-width:120px;';
      const vd = document.createElement('div');
      vd.textContent = v;
      vd.style.cssText = 'color:#cdd6e4;';
      grid.appendChild(kd);
      grid.appendChild(vd);
    }
    p.appendChild(grid);
    this.ctrlPanel = p;
    this.content.appendChild(p);
  }

  setTab(tab) {
    this.tab = tab;
    for (const [id, b] of Object.entries(this.tabBtns)) {
      b.style.background = id === tab ? 'rgba(217,164,65,.25)' : 'rgba(255,255,255,.05)';
      b.style.borderColor = id === tab ? 'rgba(217,164,65,.7)' : 'rgba(255,255,255,.15)';
    }
    this.mapPanel.style.display = tab === 'map' ? 'block' : 'none';
    this.invPanel.style.display = tab === 'inventory' ? 'block' : 'none';
    this.questPanel.style.display = tab === 'quests' ? 'block' : 'none';
    this.ctrlPanel.style.display = tab === 'controls' ? 'block' : 'none';
    if (tab === 'quests') this._drawQuests();
    if (tab === 'inventory') this._buildInventory();
    if (tab === 'map') this._drawMap();
  }

  toggle(force) {
    const next = force !== undefined ? force : !this.open;
    if (next === this.open) return;
    this.open = next;
    this.el.style.display = next ? 'flex' : 'none';
    if (next) {
      this.setTab(this.tab);
      this.game.pause(true);
    } else {
      this.game.pause(false);
    }
  }

  update(dt) {
    if (this.open && this.tab === 'map') this._drawMap();
  }
}
