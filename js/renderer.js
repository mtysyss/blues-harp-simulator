/**
 * Canvasを用いた2枚リード＋気流アニメーション描画クラス（モバイル視認性向上版）
 */
class ReedRenderer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext("2d");
    this.phase = 0;
    this.lastTime = performance.now();
    this.isPaused = false;
    this.stepRequested = false;

    this.reedPhysics = {
      materialLabel: "ブラス (真鍮)",
      colorActive: "#ecc94b",
      colorIdle: "#b7791f",
      flexibility: 1.0
    };

    this.particles = Array.from({ length: 28 }, () => ({
      x: Math.random() * this.canvas.width,
      y: (Math.random() - 0.5) * 95,
      speed: 0.7 + Math.random() * 0.6
    }));
  }

  setReedPhysics(reedPhysics) {
    this.reedPhysics = reedPhysics;
  }

  togglePause() {
    this.isPaused = !this.isPaused;
    this.lastTime = performance.now();
    return this.isPaused;
  }

  stepForward() {
    this.isPaused = true;
    this.stepRequested = true;
  }

  draw(frequency, volume, slowMoRatio, state) {
    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    if (this.isPaused) {
      if (this.stepRequested) {
        dt = 0.03;
        this.stepRequested = false;
      } else {
        dt = 0;
      }
    }

    const width = this.canvas.width;
    const height = this.canvas.height;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, width, height);

    const centerY = height / 2;
    const blowPlateY = centerY - 62;
    const drawPlateY = centerY + 62;
    const startX = 200;
    const reedLength = 440;

    // 1. チャンバー背景と空気の流れ
    this._drawChamberAndAirflow(ctx, width, centerY, blowPlateY, drawPlateY, dt, volume, state);

    // 2. 位相の更新
    if (frequency > 0 && volume > 0) {
      const visualFreq = frequency / slowMoRatio;
      this.phase += 2 * Math.PI * visualFreq * dt;
      if (this.phase > Math.PI * 2) {
        this.phase %= Math.PI * 2;
      }
    } else if (!this.isPaused) {
      this.phase = 0;
    }

    // 3. 上部：ブローリード
    this._drawPlate(ctx, width, blowPlateY, startX, reedLength);
    this._drawSingleReed({
      ctx,
      startX,
      plateY: blowPlateY + 6,
      reedLength,
      amp: state.blowAmp,
      offset: state.blowOffset,
      locked: state.blowLocked,
      phase: this.phase,
      isBlow: true
    });

    // 4. 下部：ドローリード
    this._drawPlate(ctx, width, drawPlateY, startX, reedLength);
    this._drawSingleReed({
      ctx,
      startX,
      plateY: drawPlateY + 6,
      reedLength,
      amp: state.drawAmp,
      offset: state.drawOffset,
      locked: state.drawLocked,
      phase: this.phase + Math.PI,
      isBlow: false
    });

    // 5. ラベル・材質・一時停止表示
    this._drawLabels(ctx, width, centerY, blowPlateY, drawPlateY, startX, state);
  }

  _drawChamberAndAirflow(ctx, width, centerY, blowPlateY, drawPlateY, dt, volume, state) {
    ctx.fillStyle = "rgba(45, 55, 72, 0.25)";
    ctx.fillRect(0, blowPlateY, width, drawPlateY - blowPlateY);

    const dir = state.airflow;
    const flowSpeed = dir !== 0 ? (180 + volume * 320) * dir : 0;

    for (const p of this.particles) {
      if (dir !== 0) {
        p.x += flowSpeed * p.speed * dt;
        if (p.x > width) p.x = 0;
        if (p.x < 0) p.x = width;

        const len = 18 * dir;
        ctx.strokeStyle = dir === 1 ? "rgba(99, 179, 237, 0.55)" : "rgba(104, 211, 145, 0.55)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x, centerY + p.y);
        ctx.lineTo(p.x + len, centerY + p.y);
        ctx.stroke();
      }
    }
  }

  _drawPlate(ctx, width, plateY, startX, reedLength) {
    ctx.fillStyle = "#4a5568";
    ctx.fillRect(0, plateY - 6, startX + 18, 12);
    ctx.fillRect(startX + reedLength + 6, plateY - 6, width - (startX + reedLength + 6), 12);

    ctx.strokeStyle = "#2d3748";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(startX + 18, plateY);
    ctx.lineTo(startX + reedLength + 6, plateY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawSingleReed({ ctx, startX, plateY, reedLength, amp, offset, locked, phase, isBlow }) {
    const flex = this.reedPhysics.flexibility || 1.0;
    const maxAmplitude = 46 * (0.85 + flex * 0.15);
    const steadyShift = offset * maxAmplitude;
    const vibration = locked ? 0 : Math.sin(phase) * maxAmplitude * amp;
    const tipOffset = steadyShift + vibration;

    const endX = startX + reedLength;
    const endY = plateY + tipOffset;
    const bendRatio = 0.35 - flex * 0.2;
    const cpX = startX + reedLength * 0.45;
    const cpY = plateY + tipOffset * bendRatio;

    if (locked) {
      ctx.strokeStyle = "#fc8181";
    } else if (amp > 0.15) {
      ctx.strokeStyle = this.reedPhysics.colorActive;
    } else {
      ctx.strokeStyle = this.reedPhysics.colorIdle;
    }

    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startX, plateY);
    ctx.quadraticCurveTo(cpX, cpY, endX, endY);
    ctx.stroke();

    ctx.fillStyle = "#cbd5e0";
    ctx.beginPath();
    ctx.arc(startX - 8, plateY - 6, 7, 0, Math.PI * 2);
    ctx.fill();

    if (locked) {
      ctx.fillStyle = "#feb2b2";
      ctx.font = "bold 15px sans-serif";
      ctx.fillText("🔒 スリット内でロック（チョーク）", startX + reedLength - 230, plateY + (isBlow ? -20 : 28));
    }
  }

  _drawLabels(ctx, width, centerY, blowPlateY, drawPlateY, startX, state) {
    ctx.fillStyle = "#cbd5e0";
    ctx.font = "bold 14px sans-serif";

    ctx.fillText("▲ ブローリード（内側）", 16, blowPlateY - 18);
    ctx.fillText("▼ ドローリード（外側）", 16, drawPlateY + 30);

    ctx.fillStyle = this.reedPhysics.colorActive;
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(`材質: ${this.reedPhysics.materialLabel}`, width - 260, 28);

    if (this.isPaused) {
      ctx.fillStyle = "#f6ad55";
      ctx.font = "bold 15px sans-serif";
      ctx.fillText("⏸ PAUSE（一時停止中）", 16, 28);
    }

    ctx.fillStyle = "#a0aec0";
    ctx.font = "13px sans-serif";
    ctx.fillText("← 口元側", 16, centerY + 5);
    ctx.fillText("外気側 →", width - 85, centerY + 5);

    if (state.airflow === 1) {
      ctx.fillStyle = "#63b3ed";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("💨 吹き込み (BLOW) ➔", startX + 110, centerY + 6);
    } else if (state.airflow === -1) {
      ctx.fillStyle = "#68d391";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("⬅ 吸い込み (DRAW) 💨", startX + 110, centerY + 6);
    }
  }
}