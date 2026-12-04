/**
 * Web Audio API を用いたマイク入力・基本周波数（ピッチ）検出クラス（モバイル高感度・安定化版）
 */
class AudioAnalyzer {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.mediaStream = null;
    this.buffer = null;
    this.isRunning = false;
    // スマホマイクの小さな入力も拾えるよう初期しきい値を0.004(0.4%)に緩和
    this.noiseThreshold = 0.004;

    // 倍音誤認識防止用の探索周波数レンジ
    this.minTargetFreq = 120;
    this.maxTargetFreq = 2800;
  }

  setNoiseThreshold(val) {
    // UIスライダー(0.5%〜8.0%)の値をスマホ向けにスケーリング
    this.noiseThreshold = Number(val) * 0.3;
  }

  setExpectedFreqRange(minFreq, maxFreq) {
    this.minTargetFreq = Math.max(80, minFreq * 0.82);
    this.maxTargetFreq = Math.min(3500, maxFreq * 1.22);
  }

  async start() {
    if (this.isRunning) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        "現在の接続（HTTP）ではブラウザのセキュリティ制限によりマイクを使用できません。\n" +
        "GitHub Pagesなどの「https://」で始まるURLからアクセスしてください。"
      );
    }

    // スマホ端末で入力レベルが極端に小さくなるのを防ぐため autoGainControl はブラウザ標準に任せる
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false
      }
    });

    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume();
    }
    const source = this.audioCtx.createMediaStreamSource(this.mediaStream);

    // 入力信号を増幅するGainNodeを挟んでスマホマイクの感度不足を補う
    const gainNode = this.audioCtx.createGain();
    gainNode.gain.value = 2.5;

    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.buffer = new Float32Array(this.analyser.fftSize);

    source.connect(gainNode);
    gainNode.connect(this.analyser);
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
    // スマホ入力でも振幅が大きく見えるよう正規化係数を調整
    const normalizedVolume = Math.min(1.0, (rms - this.noiseThreshold) / 0.12);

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

      // スマホの環境音混入を考慮し、検出のしきい値を 0.88 -> 0.72 に緩和
      if (correlation > 0.72 && correlation > lastCorrelation) {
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

    if (bestCorrelation > 0.75 && bestOffset !== -1) {
      return sampleRate / bestOffset;
    }
    return -1;
  }
}