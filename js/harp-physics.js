/**
 * ブルースハープの音響物理モデル・奏法判定クラス（Phase 3: 機種プリセット・12キー対応）
 */
class HarpPhysics {
  constructor() {
    this.presetKey = "hohner_special20";
    this.preset = HARP_PRESETS[this.presetKey];
    this.keySemitones = 0; // C調 = 0
    this.baseFreqA4 = this.preset.baseFreqA4;

    // C調の1〜10番穴のMIDIノート番号定義（C4 = 60）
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

  /**
   * 選択中のキー・機種音律を反映した各穴のMIDIノート値（セント補正込み）を取得
   */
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
    if (freq <= 0 || volume <= 0) {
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
    const tolerance = 0.28;

    // 1〜6番穴（low）
    if (notes.type === "low") {
      if (Math.abs(midi - notes.blow) <= tolerance) {
        return {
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
      }

      if (Math.abs(midi - notes.draw) <= tolerance) {
        return {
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
      }

      if (midi < notes.draw - tolerance && midi > notes.blow + tolerance) {
        const range = notes.draw - notes.bendMin;
        const depth = Math.min(1.0, Math.max(0.0, (notes.draw - midi) / range));
        return {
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
      }

      if (midi > notes.draw + tolerance) {
        return {
          technique: "オーバーブロー (Overblow)",
          code: "OVERBLOW",
          airflow: 1,
          bendDepth: 0,
          blowAmp: 0,
          drawAmp: volume * 0.9,
          blowOffset: 0.35,
          drawOffset: 0.25,
          blowLocked: true,
          drawLocked: false
        };
      }
    }

    // 7〜10番穴（high）
    if (notes.type === "high") {
      if (Math.abs(midi - notes.blow) <= tolerance) {
        return {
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
      }

      if (Math.abs(midi - notes.draw) <= tolerance) {
        return {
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
      }

      if (midi < notes.blow - tolerance && midi > notes.draw + tolerance) {
        const range = notes.blow - notes.bendMin;
        const depth = Math.min(1.0, Math.max(0.0, (notes.blow - midi) / range));
        return {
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
      }

      if (midi > notes.blow + tolerance) {
        return {
          technique: "オーバードロー (Overdraw)",
          code: "OVERDRAW",
          airflow: -1,
          bendDepth: 0,
          blowAmp: volume * 0.9,
          drawAmp: 0,
          blowOffset: -0.25,
          drawOffset: -0.35,
          blowLocked: false,
          drawLocked: true
        };
      }
    }

    return {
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
}