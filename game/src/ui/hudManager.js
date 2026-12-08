// Broadcast HUD manager, tactical minimap renderer, kickoff/pause/fulltime modals.
import { CLUBS, MENTALITIES, PITCH } from '../config/matchConfig.js';

export class HudManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.selectedClubId = CLUBS[0].id;
    this.selectedMode = 'quick';
    this.selectedDiff = 'pro';

    this.el = {
      homeSwatch: document.getElementById('home-swatch'),
      awaySwatch: document.getElementById('away-swatch'),
      homeCode: document.getElementById('home-code'),
      awayCode: document.getElementById('away-code'),
      homeScore: document.getElementById('home-score'),
      awayScore: document.getElementById('away-score'),
      halfLabel: document.getElementById('half-label'),
      clockReadout: document.getElementById('clock-readout'),
      cupBadge: document.getElementById('cup-badge'),
      btnCamera: document.getElementById('btn-camera'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),
      activeName: document.getElementById('active-player-name'),
      tacticTag: document.getElementById('tactic-tag'),
      staminaPct: document.getElementById('stamina-pct'),
      staminaFill: document.getElementById('stamina-fill'),
      shotPct: document.getElementById('shot-pct'),
      shotFill: document.getElementById('shot-fill'),
      goalBanner: document.getElementById('goal-banner'),
      goalKicker: document.getElementById('goal-banner-kicker'),
      goalTitle: document.getElementById('goal-banner-title'),
      goalSub: document.getElementById('goal-banner-sub'),
      commentaryTicker: document.getElementById('commentary-ticker'),
      commentaryText: document.getElementById('commentary-text'),
      kickoffModal: document.getElementById('kickoff-modal'),
      clubGrid: document.getElementById('club-grid'),
      pauseModal: document.getElementById('pause-modal'),
      pauseClock: document.getElementById('pause-clock'),
      fulltimeModal: document.getElementById('fulltime-modal'),
      ftHeadline: document.getElementById('ft-headline'),
      ftSub: document.getElementById('ft-sub'),
      ftHomeName: document.getElementById('ft-home-name'),
      ftAwayName: document.getElementById('ft-away-name'),
      ftScoreLine: document.getElementById('ft-score-line'),
      ftStatsBody: document.querySelector('#ft-stats-table tbody'),
      ftScorers: document.getElementById('ft-scorers'),
      btnPlayAgain: document.getElementById('btn-play-again'),
      minimapCanvas: document.getElementById('minimap-canvas'),
      shotmapCanvas: document.getElementById('shotmap-canvas'),
    };
    this.miniCtx = this.el.minimapCanvas.getContext('2d');
    this.shotCtx = this.el.shotmapCanvas ? this.el.shotmapCanvas.getContext('2d') : null;
    this.initClubCards();
    this.bindButtons();
  }

  initClubCards() {
    this.el.clubGrid.innerHTML = '';
    CLUBS.forEach((club) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `club-option${club.id === this.selectedClubId ? ' selected' : ''}`;
      btn.dataset.clubId = club.id;
      btn.innerHTML = `
        <span class="club-chip" style="background: linear-gradient(135deg, ${club.primary} 55%, ${club.secondary} 55%)"></span>
        <span>
          <div class="club-meta-name">${club.name} (${club.code})</div>
          <div class="club-meta-style">${club.styleLabel}</div>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.selectedClubId = club.id;
        this.el.clubGrid.querySelectorAll('.club-option').forEach((n) => {
          n.classList.toggle('selected', n.dataset.clubId === club.id);
        });
      });
      this.el.clubGrid.appendChild(btn);
    });
  }

  bindButtons() {
    document.querySelectorAll('#mode-group .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode;
        document.querySelectorAll('#mode-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.querySelectorAll('#diff-group .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedDiff = btn.dataset.diff;
        document.querySelectorAll('#diff-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('btn-kickoff').addEventListener('click', () => {
      this.el.kickoffModal.hidden = true;
      this.callbacks.onKickoff(this.selectedClubId, this.selectedMode, this.selectedDiff);
    });

    this.el.btnCamera.addEventListener('click', () => this.callbacks.onToggleCamera());
    this.el.btnMute.addEventListener('click', () => this.callbacks.onToggleMute());
    this.el.btnPause.addEventListener('click', () => this.callbacks.onTogglePause());
    document.getElementById('btn-resume-match').addEventListener('click', () => this.callbacks.onTogglePause());
    document.getElementById('btn-restart-match').addEventListener('click', () => {
      this.el.pauseModal.hidden = true;
      this.callbacks.onRestart();
    });

    document.getElementById('btn-change-club').addEventListener('click', () => {
      this.el.fulltimeModal.hidden = true;
      this.el.kickoffModal.hidden = false;
      this.callbacks.onBackToMenu();
    });

    this.el.btnPlayAgain.addEventListener('click', () => {
      this.el.fulltimeModal.hidden = true;
      this.callbacks.onPlayAgain();
    });
  }

  hideAllModals() {
    this.el.kickoffModal.hidden = true;
    this.el.pauseModal.hidden = true;
    this.el.fulltimeModal.hidden = true;
  }

  showBanner(kicker, title, sub, borderHex = '#fbbf24') {
    this.el.goalKicker.textContent = kicker;
    this.el.goalTitle.textContent = title;
    this.el.goalSub.textContent = sub;
    this.el.goalBanner.style.borderColor = borderHex;
    this.el.goalBanner.hidden = false;
  }

  hideBanner() {
    this.el.goalBanner.hidden = true;
  }

  showCommentary(text) {
    this.el.commentaryText.textContent = text;
    this.el.commentaryTicker.hidden = false;
  }

  hideCommentary() {
    this.el.commentaryTicker.hidden = true;
  }

  setPauseModal(visible, clockText) {
    this.el.pauseModal.hidden = !visible;
    this.el.pauseClock.textContent = clockText;
  }

  setCameraLabel(label) {
    this.el.btnCamera.textContent = `CAM: ${label} [T]`;
  }

  setMuteLabel(muted) {
    this.el.btnMute.textContent = muted ? 'MUTED [M]' : 'AUDIO ON [M]';
  }

  showFullTime(engine) {
    const { home, away } = engine.score;
    const won = home > away;
    const draw = home === away;
    const roundNames = ['QUARTER-FINAL', 'SEMI-FINAL', 'SOLARIS CUP FINAL'];
    if (engine.mode === 'cup') {
      this.el.ftHeadline.textContent = won
        ? engine.cupRound === 3
          ? 'SOLARIS CUP CHAMPIONS!'
          : `${roundNames[engine.cupRound - 1]} VICTORY`
        : draw
          ? 'CUP DRAW · REPLAY'
          : 'KNOCKED OUT';
      this.el.btnPlayAgain.textContent = won && engine.cupRound < 3 ? 'Next Cup Round' : 'Play Rematch';
    } else {
      this.el.ftHeadline.textContent = won ? 'FULL TIME · VICTORY' : draw ? 'FULL TIME · DRAW' : 'FULL TIME · DEFEAT';
      this.el.btnPlayAgain.textContent = 'Play Rematch';
    }

    this.el.ftSub.textContent = `90:00 FT · ${engine.difficulty.label.toUpperCase()} DIFFICULTY`;
    this.el.ftHomeName.textContent = engine.homeClub.name;
    this.el.ftAwayName.textContent = engine.awayClub.name;
    this.el.ftScoreLine.textContent = `${home} - ${away}`;

    const totalPoss = Math.max(0.01, engine.stats.homePossSec + engine.stats.awayPossSec);
    const homePoss = Math.round((engine.stats.homePossSec / totalPoss) * 100);
    const awayPoss = 100 - homePoss;

    const rows = [
      [`${homePoss}%`, 'Possession', `${awayPoss}%`],
      [engine.stats.homeShots, 'Total Shots', engine.stats.awayShots],
      [engine.stats.homeOnTarget, 'Shots on Target', engine.stats.awayOnTarget],
      [engine.stats.homePasses, 'Completed Passes', engine.stats.awayPasses],
      [engine.stats.homeTackles, 'Tackles Won', engine.stats.awayTackles],
    ];
    this.el.ftStatsBody.innerHTML = rows
      .map(([l, label, r]) => `<tr><td>${l}</td><td>${label}</td><td>${r}</td></tr>`)
      .join('');

    if (engine.stats.scorers.length > 0) {
      this.el.ftScorers.innerHTML =
        '<strong>Goals:</strong> ' +
        engine.stats.scorers
          .map((s) => `${s.name} (${s.team === 'home' ? engine.homeClub.code : engine.awayClub.code} ${s.minute}')`)
          .join(' · ');
    } else {
      this.el.ftScorers.textContent = 'Clean sheets for both keepers.';
    }
    this.drawShotMap(engine);
    this.el.fulltimeModal.hidden = false;
  }

  drawShotMap(engine) {
    const ctx = this.shotCtx;
    if (!ctx) return;
    const w = this.el.shotmapCanvas.width;
    const h = this.el.shotmapCanvas.height;

    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.beginPath();
    ctx.moveTo(w / 2, 8);
    ctx.lineTo(w / 2, h - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(8, h * 0.25, 48, h * 0.5);
    ctx.strokeRect(w - 56, h * 0.25, 48, h * 0.5);

    const mapX = (wx) => 10 + ((wx + PITCH.halfLength) / PITCH.length) * (w - 20);
    const mapY = (wz) => 10 + ((wz + PITCH.halfWidth) / PITCH.width) * (h - 20);

    for (const s of engine.stats.shotEvents || []) {
      const sx = mapX(s.x);
      const sy = mapY(s.z);
      ctx.beginPath();
      ctx.arc(sx, sy, s.goal ? 5.5 : 4.0, 0, Math.PI * 2);
      ctx.fillStyle = s.goal ? '#fbbf24' : s.onTarget ? '#38bdf8' : 'rgba(148, 163, 184, 0.85)';
      ctx.fill();
      if (s.goal) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  update(engine, chargeRatio) {
    this.el.homeSwatch.style.background = engine.homeClub.primary;
    this.el.awaySwatch.style.background = engine.awayClub.primary;
    this.el.homeCode.textContent = engine.homeClub.code;
    this.el.awayCode.textContent = engine.awayClub.code;
    this.el.homeScore.textContent = String(engine.score.home);
    this.el.awayScore.textContent = String(engine.score.away);

    this.el.halfLabel.textContent =
      engine.phase === 'fulltime' ? 'FT' : engine.half === 1 ? '1ST' : engine.half === 2 ? '2ND' : 'ET';
    this.el.clockReadout.textContent = engine.phase === 'fulltime' ? '90:00' : engine.getDisplayClock();

    if (engine.mode === 'cup') {
      const rounds = ['CUP QF', 'CUP SF', 'CUP FINAL'];
      this.el.cupBadge.textContent = `SOLARIS CUP · ${rounds[engine.cupRound - 1]}`;
    } else {
      this.el.cupBadge.textContent = `SOLARIS CUP · ${engine.difficulty.label.toUpperCase()}`;
    }

    const ctrl = engine.controlledPlayer;
    if (ctrl) {
      this.el.activeName.textContent = `#${ctrl.number} ${ctrl.name.toUpperCase()} · ${ctrl.role}`;
      const stam = Math.round(ctrl.stamina);
      this.el.staminaPct.textContent = `${stam}%`;
      this.el.staminaFill.style.width = `${stam}%`;
      this.el.staminaFill.style.background = stam > 50 ? '#10b981' : stam > 24 ? '#f59e0b' : '#f43f5e';
    }

    const shotPct = Math.round(chargeRatio * 100);
    this.el.shotPct.textContent = `${shotPct}%`;
    this.el.shotFill.style.width = `${shotPct}%`;

    const ment = MENTALITIES[engine.homeMentality] || MENTALITIES.balanced;
    this.el.tacticTag.textContent = `${ment.label.toUpperCase()} [1/2/3]`;

    this.drawMinimap(engine);
  }

  drawMinimap(engine) {
    const ctx = this.miniCtx;
    const w = this.el.minimapCanvas.width;
    const h = this.el.minimapCanvas.height;

    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.beginPath();
    ctx.moveTo(w / 2, 4);
    ctx.lineTo(w / 2, h - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2);
    ctx.stroke();

    const mapX = (wx) => 6 + ((wx + PITCH.halfLength) / PITCH.length) * (w - 12);
    const mapY = (wz) => 6 + ((wz + PITCH.halfWidth) / PITCH.width) * (h - 12);

    for (const p of engine.players) {
      const px = mapX(p.x);
      const py = mapY(p.z);
      ctx.beginPath();
      ctx.arc(px, py, p.isControlled ? 4.4 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = p.team === 'home' ? engine.homeClub.primary : engine.awayClub.primary;
      ctx.fill();
      if (p.isControlled) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    // Ball dot
    ctx.beginPath();
    ctx.arc(mapX(engine.ball.pos.x), mapY(engine.ball.pos.z), 3.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
