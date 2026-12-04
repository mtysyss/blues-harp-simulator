/**
 * Canvasを用いた2枚リード＋気流アニメーション描画クラス
 * 実物のコーム断面構造（左：口元オープン / 右：コーム奥壁で閉塞 / 上下スリットから外気へ抜ける気流）準拠版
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

    // 気流パーティクル（progress: 0.0=口元 〜 0.5=スリット通過 〜 1.0=外気）
    this.particles = Array.from({ length: 36 }, (_, i) => ({
      progress: i / 36,
      laneOffset: (Math.random() - 0.5) * 32, // チャンバー内の高さばらつき
      slitPos: 0.25 + Math.random() * 0.7,    // スリットのどの位置を抜けるか
      speed: 0.85 + Math.random() * 0.3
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

    // レイアウト基準座標
    const centerY = height / 2;
    const blowPlateY = centerY - 58; // 上部ブロープレート
    const drawPlateY = centerY + 58; // 下部ドロープレート
    const mouthX = 75;               // 左端：マウスピース（口元）開口部
    const backWallX = 685;           // 右端：コームの奥の壁（行き止まり）
    const startX = 210;              // リベット固定位置
    const reedLength = 420;          // リードの長さ（先端は x = 630）

    // 1. コーム構造（左オープン・右閉塞）と外気エリアの描画
    this._drawChamberStructure(ctx, width, height, centerY, blowPlateY, drawPlateY, mouthX, backWallX, state);

    // 2. 実構造に沿った気流アニメーション（口元 ⇄ スリット ⇄ 外気）
    this._drawSlitAirflow(ctx, centerY, blowPlateY, drawPlateY, mouthX, backWallX, startX, reedLength, dt, volume, state);

    // 3. 位相の更新
    if (frequency > 0 && volume > 0) {
      const visualFreq = frequency / slowMoRatio;
      this.phase += 2 * Math.PI * visualFreq * dt;
      if (this.phase > Math.PI * 2) {
        this.phase %= Math.PI * 2;
      }
    } else if (!this.isPaused) {
      this.phase = 0;
    }

    // 4. 上部：ブローリードプレート＆ブローリード（プレート内側＝チャンバー側に取り付け）
    this._drawPlate(ctx, mouthX, backWallX, blowPlateY, startX, reedLength);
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

    // 5. 下部：ドローリードプレート＆ドローリード（プレート外側＝外気側に取り付け）
    this._drawPlate(ctx, mouthX, backWallX, drawPlateY, startX, reedLength);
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

    // 6. 各部の案内ラベル
    this._drawLabels(ctx, width, height, centerY, blowPlateY, drawPlateY, mouthX, backWallX, startX, state);
  }

  /**
   * チャンバー（左オープン・右壁閉塞）と外気領域の背景描画
   */
  _drawChamberStructure(ctx, width, height, centerY, blowPlateY, drawPlateY, mouthX, backWallX, state) {
    // 上下の外気領域（カバープレート内の空間）
    ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
    ctx.fillRect(0, 0, width, blowPlateY);
    ctx.fillRect(0, drawPlateY, width, height - drawPlateY);

    // チャンバー（空気室）内部の背景（圧力に応じた淡い色変化）
    if (state.airflow === 1) {
      ctx.fillStyle = "rgba(49, 130, 206, 0.16)"; // 吹き込み：正圧（青系）
    } else if (state.airflow === -1) {
      ctx.fillStyle = "rgba(56, 161, 105, 0.16)"; // 吸い込み：負圧（緑系）
    } else {
      ctx.fillStyle = "rgba(45, 55, 72, 0.25)";
    }
    ctx.fillRect(mouthX, blowPlateY, backWallX - mouthX, drawPlateY - blowPlateY);

    // 右側のコーム奥壁（行き止まり壁）を描画
    ctx.fillStyle = "#2d3748";
    ctx.fillRect(backWallX, blowPlateY - 6, 22, (drawPlateY - blowPlateY) + 12);
    ctx.strokeStyle = "#718096";
    ctx.lineWidth = 2;
    ctx.strokeRect(backWallX, blowPlateY - 6, 22, (drawPlateY - blowPlateY) + 12);

    // 奥壁の斜線ハッチング（閉塞壁であることを視覚化）
    ctx.strokeStyle = "rgba(160, 174, 192, 0.35)";
    ctx.lineWidth = 1.5;
    for (let y = blowPlateY; y < drawPlateY; y += 12) {
      ctx.beginPath();
      ctx.moveTo(backWallX + 3, y);
      ctx.lineTo(backWallX + 19, y + 10);
      ctx.stroke();
    }
  }

  /**
   * 実際の気流ルート（口元 ↔ チャンバー内 ↔ リードとスリットの隙間 ↔ 外気）を描画
   */
  _drawSlitAirflow(ctx, centerY, blowPlateY, drawPlateY, mouthX, backWallX, startX, reedLength, dt, volume, state) {
    const dir = state.airflow; // +1: ブロー（口元→スリット→外気）, -1: ドロー（外気→スリット→口元）
    if (dir === 0) return;

    // どのスリットを空気が通過するかを判定
    // ・通常ブロー：上側（ブローリードのスリット）から外気へ抜ける
    // ・オーバーブロー：上側がロックしているため、下側（ドローリードのスリット）から外気へ抜ける
    // ・通常ドロー：下側（ドローリードのスリット）から吸い込む
    // ・オーバードロー：下側がロックしているため、上側（ブローリードのスリット）から吸い込む
    // ・ベンド時：メイン側とサブ側の両方を通過
    let targetUpperRatio = 0.5;
    if (state.code === "BLOW") targetUpperRatio = 1.0;
    else if (state.code === "OVERBLOW") targetUpperRatio = 0.0; // 下側へ迂回
    else if (state.code === "DRAW") targetUpperRatio = 0.0;
    else if (state.code === "OVERDRAW") targetUpperRatio = 1.0; // 上側へ迂回
    else if (state.code === "DRAW_BEND") targetUpperRatio = 0.2 + state.bendDepth * 0.5;
    else if (state.code === "BLOW_BEND") targetUpperRatio = 0.8 - state.bendDepth * 0.5;

    const speedRate = (0.55 + volume * 0.75);
    const color = dir === 1 ? "rgba(99, 179, 237, 0.75)" : "rgba(104, 211, 145, 0.75)";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;

    this.particles.forEach((p, idx) => {
      p.progress += speedRate * p.speed * dt;
      if (p.progress > 1.0) p.progress -= 1.0;

      // パーティクルごとに上側スリットを通るか下側スリットを通るかを割り振り
      const useUpper = ((idx % 10) / 10) < targetUpperRatio;
      const plateY = useUpper ? blowPlateY : drawPlateY;
      const outsideSign = useUpper ? -1 : 1; // 上外気ならマイナス方向、下外気ならプラス方向

      // スリットを通過するX座標（リベットより先の隙間部分、先端側ほど隙間が大きいので重み付け）
      const slitX = startX + 35 + Math.pow(p.slitPos, 0.7) * (reedLength - 40);

      // progress (0 -> 1) に沿った軌道計算（ブロー基準）
      // t = 0.0 〜 0.55: 口元(mouthX-30) から チャンバー内を通り slitX へ接近
      // t = 0.55 〜 1.0: slitX でプレートの隙間を垂直に抜け、外気側へ拡散
      const t = dir === 1 ? p.progress : (1.0 - p.progress);
      const pos = this._getStreamPoint(t, mouthX - 35, slitX, centerY + p.laneOffset, plateY, outsideSign);
      const prevT = Math.max(0, Math.min(1, t - 0.035 * dir));
      const prevPos = this._getStreamPoint(prevT, mouthX - 35, slitX, centerY + p.laneOffset, plateY, outsideSign);

      // 流線を描画
      ctx.beginPath();
      ctx.moveTo(prevPos.x, prevPos.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();

      // 先端に小さな矢印ヘッドを描画
      const angle = Math.atan2(pos.y - prevPos.y, pos.x - prevPos.x);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pos.x - 6 * Math.cos(angle - 0.45), pos.y - 6 * Math.sin(angle - 0.45));
      ctx.lineTo(pos.x - 6 * Math.cos(angle + 0.45), pos.y - 6 * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();
    });
  }

  /**
   * 気流の滑らかなL字カーブ座標を算出（t=0: 口元, t=0.55: スリット隙間, t=1.0: 外気）
   */
  _getStreamPoint(t, startMouthX, slitX, chamberY, plateY, outsideSign) {
    const turnT = 0.55;
    if (t <= turnT) {
      const u = t / turnT;
      // 水平移動しながら徐々にスリット方向へ曲がる
      const easeX = startMouthX + (slitX - startMouthX) * (1 - Math.pow(1 - u, 1.3));
      const bendY = chamberY + (plateY - chamberY) * Math.pow(u, 2.4);
      return { x: easeX, y: bendY };
    } else {
      const u = (t - turnT) / (1.0 - turnT);
      // スリットを抜けて外気空間へ噴出（わずかに外へ広がる）
      const driftX = slitX + u * 22;
      const outY = plateY + outsideSign * (u * 52);
      return { x: driftX, y: outY };
    }
  }

  _drawPlate(ctx, mouthX, backWallX, plateY, startX, reedLength) {
    ctx.fillStyle = "#4a5568";
    // 左側（マウスピース側からリベット固定側まで）
    ctx.fillRect(mouthX, plateY - 6, (startX + 18) - mouthX, 12);
    // 右側（スリット先端から奥壁まで）
    ctx.fillRect(startX + reedLength + 6, plateY - 6, backWallX - (startX + reedLength + 6), 12);

    // スリット（リードが通り抜ける隙間）の点線ガイド
    ctx.strokeStyle = "#718096";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(startX + 18, plateY);
    ctx.lineTo(startX + reedLength + 6, plateY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawSingleReed({ ctx, startX, plateY, reedLength, amp, offset, locked, phase, isBlow }) {
    const flex = this.reedPhysics.flexibility || 1.0;
    const maxAmplitude = 44 * (0.85 + flex * 0.15);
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

    // リベット描画
    ctx.fillStyle = "#cbd5e0";
    ctx.beginPath();
    ctx.arc(startX - 8, plateY - 6, 7, 0, Math.PI * 2);
    ctx.fill();

    if (locked) {
      ctx.fillStyle = "#feb2b2";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("🔒 スリット閉塞（ロック）", startX + reedLength - 190, plateY + (isBlow ? -20 : 28));
    }
  }

  _drawLabels(ctx, width, height, centerY, blowPlateY, drawPlateY, mouthX, backWallX, startX, state) {
    // 外気エリアのラベル（上下）
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("▲ 外気側（上カバー内空間）", 16, 24);
    ctx.fillText("▼ 外気側（下カバー内空間）", 16, height - 14);

    // リード名称
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("ブローリード（内側）", mouthX + 10, blowPlateY - 14);
    ctx.fillText("ドローリード（外側）", mouthX + 10, drawPlateY + 26);

    // 材質表示（右上）
    ctx.fillStyle = this.reedPhysics.colorActive;
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(`材質: ${this.reedPhysics.materialLabel}`, width - 245, 24);

    if (this.isPaused) {
      ctx.fillStyle = "#f6ad55";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("⏸ PAUSE", width - 330, 24);
    }

    // 左端（口元オープン）と右端（コーム閉塞壁）のラベル
    ctx.fillStyle = "#cbd5e0";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("口元", 18, centerY - 6);
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("(オープン)", 10, centerY + 12);

    ctx.fillStyle = "#cbd5e0";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("コーム壁", backWallX + 30, centerY - 6);
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("(閉塞)", backWallX + 36, centerY + 12);

    // 中央の気流ルート説明
    if (state.airflow === 1) {
      ctx.fillStyle = "#63b3ed";
      ctx.font = "bold 15px sans-serif";
      const routeText = state.code === "OVERBLOW"
        ? "💨 吹き込み：上スリット閉塞 → 下スリットから外気へ"
        : "💨 吹き込み：口元 → 上リードの隙間 → 外気へ";
      ctx.fillText(routeText, startX + 35, centerY + 5);
    } else if (state.airflow === -1) {
      ctx.fillStyle = "#68d391";
      ctx.font = "bold 15px sans-serif";
      const routeText = state.code === "OVERDRAW"
        ? "💨 吸い込み：下スリット閉塞 → 上スリットから口元へ"
        : "💨 吸い込み：外気 → 下リードの隙間 → 口元へ";
      ctx.fillText(routeText, startX + 35, centerY + 5);
    }
  }
}