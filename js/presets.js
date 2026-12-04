/**
 * 主要ブルースハープ機種プリセット & 12キー定義データ（Phase 3）
 */
const HARP_PRESETS = {
  hohner_special20: {
    name: "HOHNER Special 20",
    baseFreqA4: 443.0,
    temperamentLabel: "コンプロマイズド調律",
    // 各穴(1〜10)のブロー/ドローの平均律からのズレ(セント)
    centsOffset: {
      blow: [0, -7, 0, 0, -7, 0, 0, -7, 0, 0],
      draw: [0, 0, -5, 0, 0, 0, -7, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "ブラス (真鍮)",
      colorActive: "#ecc94b",
      colorIdle: "#b7791f",
      flexibility: 1.0
    }
  },
  hohner_marine_band: {
    name: "HOHNER Marine Band 1896",
    baseFreqA4: 443.0,
    temperamentLabel: "19限界純正律 (Just Intonation)",
    centsOffset: {
      blow: [0, -14, 0, 0, -14, 0, 0, -14, 0, 0],
      draw: [0, 0, -14, 0, 0, 0, -14, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "ブラス (真鍮)",
      colorActive: "#ecc94b",
      colorIdle: "#b7791f",
      flexibility: 1.0
    }
  },
  hohner_golden_melody: {
    name: "HOHNER Golden Melody",
    baseFreqA4: 443.0,
    temperamentLabel: "平均律 (Equal Temperament)",
    centsOffset: {
      blow: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      draw: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "ブラス (真鍮)",
      colorActive: "#ecc94b",
      colorIdle: "#b7791f",
      flexibility: 1.0
    }
  },
  hohner_crossover: {
    name: "HOHNER Marine Band Crossover",
    baseFreqA4: 443.0,
    temperamentLabel: "コンプロマイズド調律",
    centsOffset: {
      blow: [0, -6, 0, 0, -6, 0, 0, -6, 0, 0],
      draw: [0, 0, -4, 0, 0, 0, -6, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "ブラス (真鍮)",
      colorActive: "#ecc94b",
      colorIdle: "#b7791f",
      flexibility: 0.95
    }
  },
  suzuki_manji: {
    name: "SUZUKI MANJI (M-20)",
    baseFreqA4: 442.0,
    temperamentLabel: "コンプロマイズド調律",
    centsOffset: {
      blow: [0, -8, 0, 0, -8, 0, 0, -8, 0, 0],
      draw: [0, 0, -6, 0, 0, 0, -8, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "リン青銅 (Phosphor Bronze)",
      colorActive: "#ed8936",
      colorIdle: "#9c4221",
      flexibility: 0.9
    }
  },
  suzuki_olive: {
    name: "SUZUKI OLIVE (C-20)",
    baseFreqA4: 442.0,
    temperamentLabel: "平均律寄り調律",
    centsOffset: {
      blow: [0, -3, 0, 0, -3, 0, 0, -3, 0, 0],
      draw: [0, 0, -2, 0, 0, 0, -3, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "リン青銅 (Phosphor Bronze)",
      colorActive: "#ed8936",
      colorIdle: "#9c4221",
      flexibility: 0.9
    }
  },
  tombo_lee_oskar: {
    name: "TOMBO Lee Oskar (メジャーボーイ)",
    baseFreqA4: 442.0,
    temperamentLabel: "コンプロマイズド調律",
    centsOffset: {
      blow: [0, -7, 0, 0, -7, 0, 0, -7, 0, 0],
      draw: [0, 0, -5, 0, 0, 0, -7, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "ブラス (真鍮)",
      colorActive: "#ecc94b",
      colorIdle: "#b7791f",
      flexibility: 0.95
    }
  },
  seydel_1847: {
    name: "SEYDEL 1847 Classic / Silver",
    baseFreqA4: 442.0,
    temperamentLabel: "コンプロマイズド調律",
    centsOffset: {
      blow: [0, -7, 0, 0, -7, 0, 0, -7, 0, 0],
      draw: [0, 0, -5, 0, 0, 0, -7, 0, 0, 0]
    },
    reedPhysics: {
      materialLabel: "ステンレススチール (Stainless)",
      colorActive: "#e2e8f0",
      colorIdle: "#718096",
      flexibility: 0.78
    }
  }
};

// C調を基準(0)とした各キーの半音シフト量
const HARP_KEYS = [
  { id: "C",     label: "C (標準)",     semitones: 0 },
  { id: "Db",    label: "Db / C#",     semitones: 1 },
  { id: "D",     label: "D",           semitones: 2 },
  { id: "Eb",    label: "Eb / D#",     semitones: 3 },
  { id: "E",     label: "E",           semitones: 4 },
  { id: "F",     label: "F",           semitones: 5 },
  { id: "Gb",    label: "F# / Gb",     semitones: 6 },
  { id: "G",     label: "G",           semitones: -5 },
  { id: "Ab",    label: "Ab / G#",     semitones: -4 },
  { id: "A",     label: "A",           semitones: -3 },
  { id: "Bb",    label: "Bb / A#",     semitones: -2 },
  { id: "B",     label: "B",           semitones: -1 },
  { id: "Low-F", label: "Low-F (低音)", semitones: -7 },
  { id: "Low-D", label: "Low-D (低音)", semitones: -10 }
];