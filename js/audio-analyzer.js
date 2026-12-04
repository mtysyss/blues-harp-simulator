/**
 * Web Audio API を用いたマイク入力・基本周波数（ピッチ）検出クラス（Phase 4: 倍音ガード・感度調整対応）
 */
class AudioAnalyzer {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.mediaStream = null;
    this.buffer = null;
    this.isRunning = false;
    this.noiseThreshold = 0.015; // ノイズゲートしきい値 (RMS)

    // 倍音誤認識防止用の探索周波数レンジ（デフォルトは全帯域）
    this.minTargetFreq = 120;
    this.maxTargetFreq = 2800;
  }

  setNoiseThreshold(val) {
    this.noiseThreshold = Number(val);
  }

  /**
   * 選択中の穴とキーに応じた「あり得る周波数範囲」をセットしてオクターブ誤認識を防止
   */
  setExpectedFreqRange(minFreq, maxFreq) {
    // 余裕を持たせて下限0.82倍〜上限1.22倍の範囲に限定
    this.minTargetFreq = Math.max(80, minFreq * 0.82);
    this.maxTargetFreq = Math.min(3500, maxFreq * 1.22);
  }

  async start() {
    if (this.isRunning) return;

    // HTTPS / localhost 以外（http://192.168... 等）で開かれた場合の事前ガード
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        "現在の接続（HTTP）ではブラウザのセキュリティ制限によりマイクを使用できません。\n" +
        "GitHub Pagesなどの「https://」で始まるURLからアクセスしてください。"
      );
    }

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });

    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume();
    }
    const source = this.audioCtx.createMediaStreamSource(this.mediaStream);

    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.buffer = new Float32Array(this.analyser.fftSize);

    source.connect(this.analyser);
    this.isRunning = true;
  }

  stop() {
    if (!this.isRunning) return;

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
    }
    if (this.audioCtx) {
      this.audioCtx.close();
    }
    this.isRunning = false;
  }

  getPitchData() {
    if (!this.isRunning || !this.analyser) {
      return { frequency: 0, volume: 0 };
    }

    this.analyser.getFloatTimeDomainData(this.buffer);

    let sumSquares = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      sumSquares += this.buffer[i] * this.buffer[i];
    }
    const rms = Math.sqrt(sumSquares / this.buffer.length);

    if (rms < this.noiseThreshold) {
      return { frequency: 0, volume: 0 };
    }

    const frequency = this._autoCorrelate(this.buffer, this.audioCtx.sampleRate);
    const normalizedVolume = Math.min(1.0, (rms - this.noiseThreshold) / 0.22);

    return {
      frequency: frequency > 0 ? frequency : 0,
      volume: frequency > 0 ? normalizedVolume : 0
    };
  }

  _autoCorrelate(buf, sampleRate) {
    const size = buf.length;
    const maxSamples = Math.floor(size / 2);
    let bestOffset = -1;
    let bestCorrelation = 0;
    let foundGoodCorrelation = false;
    const correlations = new Array(maxSamples);

    // ターゲット帯域に探索範囲を絞り込むことで、2倍音・3倍音への飛び移りを防止
    const minOffset = Math.max(2, Math.floor(sampleRate / this.maxTargetFreq));
    const maxOffset = Math.min(maxSamples - 1, Math.ceil(sampleRate / this.minTargetFreq));

    let lastCorrelation = 1;
    for (let offset = minOffset; offset <= maxOffset; offset++) {
      let correlation = 0;
      for (let i = 0; i < maxSamples; i++) {
        correlation += Math.abs(buf[i] - buf[i + offset]);
      }
      correlation = 1 - (correlation / maxSamples);
      correlations[offset] = correlation;

      if (correlation > 0.88 && correlation > lastCorrelation) {
        foundGoodCorrelation = true;
        if (correlation > bestCorrelation) {
          bestCorrelation = correlation;
          bestOffset = offset;
        }
      } else if (foundGoodCorrelation) {
        const shift = (correlations[bestOffset + 1] - correlations[bestOffset - 1]) / correlations[bestOffset];
        return sampleRate / (bestOffset + 8 * shift);
      }
      lastCorrelation = correlation;
    }

    if (bestCorrelation > 0.90 && bestOffset !== -1) {
      return sampleRate / bestOffset;
    }
    return -1;
  }
}