/**
 * ブルースハープの音響物理モデル・奏法判定クラス（実吹奏・オーバーブロー切り替わり検証強化版）
 */
class HarpPhysics {
  constructor() {
    this.presetKey = "hohner_special20";
    this.preset = HARP_PRESETS[this.presetKey];
    this.keySemitones = 0;
    this.baseFreqA4 = this.preset.baseFreqA4;

    // 瞬間的な無音（チョーク移行時など）を繋ぐためのホールド用状態
    this.lastActiveState = null;
    this.lastActiveTime = 0;
    this.holdDurationMs = 120; // 120ms以内の瞬断は直前の状態を維持

    this.baseHoleNotes = {
      1:  { blow: 60, draw: 62, bendMin: 61, overbend: 63, type: "low" },
      2:  { blow: 64, draw: 67, bendMin: 65, overbend: null, type: "low" },
      3:  { blow: 67, draw: 71, bendMin: 68, overbend: null, type: "low" },
      4:  { blow: 72, draw: 74, bendMin: 73, overbend: 75, type: "low" },
      5:  { blow: 76, draw: 77, bendMin: 76.5, overbend: 78, type: "low" },
      6:  { blow: 79, draw: 81, bendMin: 80, overbend: 82, type: "low" },
      7:  { blow: 84, draw: 83, bendMin: 83.5, overbend: 85, type: "high" },
      8:  { blow: 88, draw: 86, bendMin: 87, overbend: null, type: "high" },
      9:  { blow: 91, draw: 89, bendMin: 90, overbend: 92, type: "high" },
      10: { blow: 96, draw: 93, bendMin: 94, overbend: 97, type: "high" }
    };
  }

  setPreset(presetKey) {
    if (HARP_PRESETS[presetKey]) {
      this.presetKey = presetKey;
      this.preset = HARP_PRESETS[presetKey];
      this.baseFreqA4 = this.preset.baseFreqA4;
    }
  }

  setKey(semitones) {
    this.keySemitones = Number(semitones);
  }

  setBaseFreqA4(freq) {
    this.baseFreqA4 = Number(freq);
  }

  midiToFreq(midi) {
    return this.baseFreqA4 * Math.pow(2, (midi - 69) / 12);
  }

  freqToMidi(freq) {
    if (freq <= 0) return 0;
    return 69 + 12 * Math.log2(freq / this.baseFreqA4);
  }

  _getAdjustedHoleNotes(holeNum) {
    const def = this.baseHoleNotes[holeNum];
    const blowCentOffset = this.preset.centsOffset.blow[holeNum - 1] / 100;
    const drawCentOffset = this.preset.centsOffset.draw[holeNum - 1] / 100;

    return {
      type: def.type,
      blow: def.blow + this.keySemitones + blowCentOffset,
      draw: def.draw + this.keySemitones + drawCentOffset,
      bendMin: def.bendMin + this.keySemitones,
      overbend: def.overbend !== null ? def.overbend + this.keySemitones : null
    };
  }

  getHoleInfo(holeNum) {
    const notes = this._getAdjustedHoleNotes(holeNum);
    return {
      hole: holeNum,
      type: notes.type,
      blowFreq: this.midiToFreq(notes.blow),
      drawFreq: this.midiToFreq(notes.draw),
      bendMinFreq: this.midiToFreq(notes.bendMin),
      overbendFreq: notes.overbend !== null ? this.midiToFreq(notes.overbend) : null
    };
  }

  analyzeState(holeNum, freq, volume) {
    const now = performance.now();

    // 無音時：チョーク移行などの瞬断（120ms以内）なら直前状態をホールド
    if (freq <= 0 || volume <= 0) {
      if (this.lastActiveState && (now - this.lastActiveTime) < this.holdDurationMs) {
        return {
          ...this.lastActiveState,
          blowAmp: this.lastActiveState.blowAmp * 0.5,
          drawAmp: this.lastActiveState.drawAmp * 0.5
        };
      }
      this.lastActiveState = null;
      return {
        technique: "待機中 (無音)",
        code: "IDLE",
        airflow: 0,
        bendDepth: 0,
        blowAmp: 0,
        drawAmp: 0,
        blowOffset: 0,
        drawOffset: 0,
        blowLocked: false,
        drawLocked: false
      };
    }

    const notes = this._getAdjustedHoleNotes(holeNum);
    const midi = this.freqToMidi(freq);
    const tolerance = 0.32; // 通常音の許容幅（約±32セント）

    let result = null;

    // ==========================================
    // 1〜6番穴（low: ドロー音 > ブロー音）
    // ==========================================
    if (notes.type === "low") {
      if (Math.abs(midi - notes.blow) <= tolerance) {
        // 通常ブロー（息圧が高いほどロックに近づく予兆をわずかに反映）
        const chokeApproach = Math.max(0, (volume - 0.65) / 0.35);
        result = {
          technique: "通常ブロー (Blow)",
          code: "BLOW",
          airflow: 1,
          bendDepth: 0,
          blowAmp: volume,
          drawAmp: volume * 0.05,
          blowOffset: chokeApproach * 0.12,
          drawOffset: volume * 0.15,
          blowLocked: false,
          drawLocked: false
        };
      } else if (Math.abs(midi - notes.draw) <= tolerance) {
        result = {
          technique: "通常ドロー (Draw)",
          code: "DRAW",
          airflow: -1,
          bendDepth: 0,
          blowAmp: volume * 0.05,
          drawAmp: volume,
          blowOffset: -volume * 0.15,
          drawOffset: 0,
          blowLocked: false,
          drawLocked: false
        };
      } else if (midi < notes.draw - tolerance && midi > notes.blow + tolerance) {
        const range = notes.draw - notes.bendMin;
        const depth = Math.min(1.0, Math.max(0.0, (notes.draw - midi) / range));
        result = {
          technique: `ドローベンド (${Math.round(depth * 100)}%)`,
          code: "DRAW_BEND",
          airflow: -1,
          bendDepth: depth,
          blowAmp: volume * (0.2 + depth * 0.75),
          drawAmp: volume * (1.0 - depth * 0.65),
          blowOffset: -volume * 0.1,
          drawOffset: -volume * 0.1,
          blowLocked: false,
          drawLocked: false
        };
      } else if (midi > notes.draw + tolerance && midi <= notes.draw + 2.5) {
        // オーバーブロー（立ち上がりのピッチ揺れも含めて広く捕捉）
        const centDiff = Math.round((midi - (notes.overbend || notes.draw + 1)) * 100);
        const diffLabel = Math.abs(centDiff) <= 15 ? "ジャスト" : `${centDiff > 0 ? "+" : ""}${centDiff}ct`;
        result = {
          technique: `オーバーブロー (${diffLabel})`,
          code: "OVERBLOW",
          airflow: 1,
          bendDepth: 0,
          blowAmp: 0,
          drawAmp: volume * 0.95,
          blowOffset: 0.35,
          drawOffset: 0.25,
          blowLocked: true,
          drawLocked: false
        };
      }
    }

    // ==========================================
    // 7〜10番穴（high: ブロー音 > ドロー音）
    // ==========================================
    if (!result && notes.type === "high") {
      if (Math.abs(midi - notes.blow) <= tolerance) {
        result = {
          technique: "通常ブロー (Blow)",
          code: "BLOW",
          airflow: 1,
          bendDepth: 0,
          blowAmp: volume,
          drawAmp: volume * 0.05,
          blowOffset: 0,
          drawOffset: volume * 0.15,
          blowLocked: false,
          drawLocked: false
        };
      } else if (Math.abs(midi - notes.draw) <= tolerance) {
        result = {
          technique: "通常ドロー (Draw)",
          code: "DRAW",
          airflow: -1,
          bendDepth: 0,
          blowAmp: volume * 0.05,
          drawAmp: volume,
          blowOffset: -volume * 0.15,
          drawOffset: 0,
          blowLocked: false,
          drawLocked: false
        };
      } else if (midi < notes.blow - tolerance && midi > notes.draw + tolerance) {
        const range = notes.blow - notes.bendMin;
        const depth = Math.min(1.0, Math.max(0.0, (notes.blow - midi) / range));
        result = {
          technique: `ブローベンド (${Math.round(depth * 100)}%)`,
          code: "BLOW_BEND",
          airflow: 1,
          bendDepth: depth,
          blowAmp: volume * (1.0 - depth * 0.65),
          drawAmp: volume * (0.2 + depth * 0.75),
          blowOffset: volume * 0.1,
          drawOffset: volume * 0.1,
          blowLocked: false,
          drawLocked: false
        };
      } else if (midi > notes.blow + tolerance && midi <= notes.blow + 2.5) {
        const centDiff = Math.round((midi - (notes.overbend || notes.blow + 1)) * 100);
        const diffLabel = Math.abs(centDiff) <= 15 ? "ジャスト" : `${centDiff > 0 ? "+" : ""}${centDiff}ct`;
        result = {
          technique: `オーバードロー (${diffLabel})`,
          code: "OVERDRAW",
          airflow: -1,
          bendDepth: 0,
          blowAmp: volume * 0.95,
          drawAmp: 0,
          blowOffset: -0.25,
          drawOffset: -0.35,
          blowLocked: false,
          drawLocked: true
        };
      }
    }

    if (!result) {
      result = {
        technique: "音程範囲外（穴・キーを確認）",
        code: "OUT_OF_RANGE",
        airflow: 0,
        bendDepth: 0,
        blowAmp: volume * 0.15,
        drawAmp: volume * 0.15,
        blowOffset: 0,
        drawOffset: 0,
        blowLocked: false,
        drawLocked: false
      };
    }

    if (result.code !== "OUT_OF_RANGE") {
      this.lastActiveState = result;
      this.lastActiveTime = now;
    }

    return result;
  }
}