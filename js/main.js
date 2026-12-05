document.addEventListener("DOMContentLoaded", () => {
  const analyzer = new AudioAnalyzer();
  const physics = new HarpPhysics();
  const renderer = new ReedRenderer("reed-canvas");

  let selectedHole = 4;

  // UI要素
  const selectPreset = document.getElementById("select-preset");
  const selectKey = document.getElementById("select-key");
  const inputBaseFreq = document.getElementById("input-base-freq");
  const presetSpecInfo = document.getElementById("preset-spec-info");

  const holeButtonsContainer = document.getElementById("hole-buttons");
  const holeNoteGuide = document.getElementById("hole-note-guide");

  const btnMicToggle = document.getElementById("btn-mic-toggle");
  const chkManualMode = document.getElementById("chk-manual-mode");
  const manualControls = document.getElementById("manual-controls");
  const sliderFreq = document.getElementById("slider-freq");
  const sliderVol = document.getElementById("slider-vol");
  const sliderSlowmo = document.getElementById("slider-slowmo");
  const sliderNoise = document.getElementById("slider-noise");

  const btnPause = document.getElementById("btn-pause");
  const btnStep = document.getElementById("btn-step");

  const btnTestBlow = document.getElementById("btn-test-blow");
  const btnTestBlowBend = document.getElementById("btn-test-blow-bend");
  const btnTestOverblow = document.getElementById("btn-test-overblow");
  const btnTestDraw = document.getElementById("btn-test-draw");
  const btnTestDrawBend = document.getElementById("btn-test-draw-bend");
  const btnTestOverdraw = document.getElementById("btn-test-overdraw");

  const valManualFreq = document.getElementById("val-manual-freq");
  const valManualVol = document.getElementById("val-manual-vol");
  const valSlowmo = document.getElementById("val-slowmo");
  const valNoise = document.getElementById("val-noise");

  const dispTechnique = document.getElementById("disp-technique");
  const dispFreq = document.getElementById("disp-freq");
  const dispLevel = document.getElementById("disp-level");

  const ICON_MIC_ON = `
    <svg class="btn-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
      <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
      <line x1="12" y1="19" x2="12" y2="23"></line>
      <line x1="8" y1="23" x2="16" y2="23"></line>
    </svg>
    <span>マイク入力を開始</span>`;

  const ICON_MIC_STOP = `
    <svg class="btn-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2"></rect>
    </svg>
    <span>マイク入力を停止</span>`;
	
  // 機種プリセット選択肢の初期化
  Object.entries(HARP_PRESETS).forEach(([key, preset]) => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = preset.name;
    selectPreset.appendChild(opt);
  });

  // キー選択肢の初期化
  HARP_KEYS.forEach(k => {
    const opt = document.createElement("option");
    opt.value = k.semitones;
    opt.textContent = k.label;
    selectKey.appendChild(opt);
  });

  // 1〜10番穴ボタンの生成
  for (let i = 1; i <= 10; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hole-btn" + (i === selectedHole ? " selected" : "");
    btn.dataset.hole = i;
    btn.innerHTML = `<span class="hole-num">${i}</span><span class="hole-sub-notes" id="hole-sub-${i}"></span>`;
    btn.addEventListener("click", () => selectHole(i));
    holeButtonsContainer.appendChild(btn);
  }

  function freqToNoteName(freq, withOctave = true) {
    if (freq <= 0) return "---";
    const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    const midiNum = Math.round(12 * Math.log2(freq / physics.baseFreqA4) + 69);
    const noteName = noteNames[(midiNum % 12 + 12) % 12];
    if (!withOctave) return noteName;
    const octave = Math.floor(midiNum / 12) - 1;
    return `${noteName}${octave}`;
  }

  // 全穴ボタン内の音名表記を更新
  function updateAllHoleLabels() {
    for (let i = 1; i <= 10; i++) {
      const info = physics.getHoleInfo(i);
      const subEl = document.getElementById(`hole-sub-${i}`);
      if (subEl) {
        subEl.textContent = `${freqToNoteName(info.blowFreq, false)}/${freqToNoteName(info.drawFreq, false)}`;
      }
    }
  }

  function applyPreset(presetKey) {
    physics.setPreset(presetKey);
    const preset = HARP_PRESETS[presetKey];
    inputBaseFreq.value = preset.baseFreqA4.toFixed(1);
    renderer.setReedPhysics(preset.reedPhysics);
    presetSpecInfo.textContent =
      `基準ピッチ: A4=${preset.baseFreqA4}Hz / 調律: ${preset.temperamentLabel} / リード材質: ${preset.reedPhysics.materialLabel}`;
    updateAllHoleLabels();
    selectHole(selectedHole);
  }

  selectPreset.addEventListener("change", (e) => applyPreset(e.target.value));

  selectKey.addEventListener("change", (e) => {
    physics.setKey(e.target.value);
    updateAllHoleLabels();
    selectHole(selectedHole);
  });

  inputBaseFreq.addEventListener("change", (e) => {
    physics.setBaseFreqA4(e.target.value);
    updateAllHoleLabels();
    selectHole(selectedHole);
  });

  // 穴選択の更新処理
  function selectHole(holeNum) {
    selectedHole = holeNum;
    document.querySelectorAll(".hole-btn").forEach(btn => {
      btn.classList.toggle("selected", Number(btn.dataset.hole) === holeNum);
    });

    const info = physics.getHoleInfo(holeNum);
    const blowNote = freqToNoteName(info.blowFreq);
    const drawNote = freqToNoteName(info.drawFreq);

    // 倍音誤認識防止のため、この穴で鳴り得る最小〜最大周波数をアナライザーに設定
    const minPossible = Math.min(info.blowFreq, info.drawFreq, info.bendMinFreq);
    const maxPossible = info.overbendFreq || Math.max(info.blowFreq, info.drawFreq);
    analyzer.setExpectedFreqRange(minPossible, maxPossible);

    const isLow = info.type === "low";
    btnTestBlowBend.classList.toggle("hidden", isLow);
    btnTestOverblow.classList.toggle("hidden", !isLow || !info.overbendFreq);

    btnTestDrawBend.classList.toggle("hidden", !isLow);
    btnTestOverdraw.classList.toggle("hidden", isLow || !info.overbendFreq);

    const obLabel = isLow ? "OB" : "OD";
    const obText = info.overbendFreq
      ? ` / ${obLabel}:${freqToNoteName(info.overbendFreq)}(${Math.round(info.overbendFreq)}Hz)`
      : "";

    holeNoteGuide.textContent =
      `${holeNum}番穴：Blow ${blowNote}(${Math.round(info.blowFreq)}Hz) / Draw ${drawNote}(${Math.round(info.drawFreq)}Hz)${obText}`;

    setManualFrequency(Math.round(info.drawFreq));
  }

  function setManualFrequency(freq) {
    sliderFreq.value = freq;
    valManualFreq.textContent = freq;
  }

  btnTestBlow.addEventListener("click", () => {
    const info = physics.getHoleInfo(selectedHole);
    setManualFrequency(Math.round(info.blowFreq));
  });

  btnTestBlowBend.addEventListener("click", () => {
    const info = physics.getHoleInfo(selectedHole);
    const midBend = (info.blowFreq + info.bendMinFreq) / 2;
    setManualFrequency(Math.round(midBend));
  });

  btnTestOverblow.addEventListener("click", () => {
    const info = physics.getHoleInfo(selectedHole);
    if (info.overbendFreq) setManualFrequency(Math.round(info.overbendFreq));
  });

  btnTestDraw.addEventListener("click", () => {
    const info = physics.getHoleInfo(selectedHole);
    setManualFrequency(Math.round(info.drawFreq));
  });

  btnTestDrawBend.addEventListener("click", () => {
    const info = physics.getHoleInfo(selectedHole);
    const midBend = (info.drawFreq + info.bendMinFreq) / 2;
    setManualFrequency(Math.round(midBend));
  });

  btnTestOverdraw.addEventListener("click", () => {
    const info = physics.getHoleInfo(selectedHole);
    if (info.overbendFreq) setManualFrequency(Math.round(info.overbendFreq));
  });

  // マイクON/OFF切り替え
  btnMicToggle.addEventListener("click", async () => {
    if (!analyzer.isRunning) {
      try {
        await analyzer.start();
        btnMicToggle.innerHTML = ICON_MIC_STOP;
        btnMicToggle.classList.add("active");
        chkManualMode.checked = false;
        manualControls.classList.add("hidden");
      } catch (err) {
        alert("マイクへのアクセスが許可されませんでした。\nエラー: " + err.message);
      }
    } else {
      analyzer.stop();
      btnMicToggle.innerHTML = ICON_MIC_ON;
      btnMicToggle.classList.remove("active");
    }
  });

  // マニュアルテストモード切り替え
  chkManualMode.addEventListener("change", (e) => {
    if (e.target.checked) {
      if (analyzer.isRunning) {
        analyzer.stop();
        btnMicToggle.innerHTML = ICON_MIC_ON;
        btnMicToggle.classList.remove("active");
      }
      manualControls.classList.remove("hidden");
    } else {
      manualControls.classList.add("hidden");
    }
  });

  sliderFreq.addEventListener("input", () => {
    valManualFreq.textContent = sliderFreq.value;
  });
  sliderVol.addEventListener("input", () => {
    valManualVol.textContent = sliderVol.value;
  });
  sliderSlowmo.addEventListener("input", () => {
    valSlowmo.textContent = sliderSlowmo.value;
  });
  sliderNoise.addEventListener("input", () => {
    valNoise.textContent = Number(sliderNoise.value).toFixed(1);
    analyzer.setNoiseThreshold(Number(sliderNoise.value) / 100);
  });

  // 一時停止・コマ送りボタン
  btnPause.addEventListener("click", () => {
    renderer.togglePause();
  });

  btnStep.addEventListener("click", () => {
    renderer.stepForward();
  });

  // 初期プリセット・穴情報の適用
  applyPreset(selectPreset.value);

  // メインアニメーションループ
  function loop() {
    let freq = 0;
    let vol = 0;

    if (chkManualMode.checked) {
      freq = Number(sliderFreq.value);
      vol = Number(sliderVol.value) / 100;
    } else if (analyzer.isRunning) {
      const data = analyzer.getPitchData();
      freq = data.frequency;
      vol = data.volume;
    }

    const slowMoRatio = Number(sliderSlowmo.value);
    const state = physics.analyzeState(selectedHole, freq, vol);

    dispTechnique.textContent = state.technique;
    dispFreq.textContent = freq > 0 ? `${freq.toFixed(1)} Hz (${freqToNoteName(freq)})` : "--- Hz (---)";
    dispLevel.textContent = `${Math.round(vol * 100)} %`;

    renderer.draw(freq, vol, slowMoRatio, state);

    requestAnimationFrame(loop);
  }

  loop();
});