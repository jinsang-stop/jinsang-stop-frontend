/**
 * 마이크 입력 세기 측정 — 녹음 중 파형 표시와 "목소리가 너무 작다" 판정에 쓴다.
 *
 * 오디오는 브라우저 안에서만 분석하고 어디에도 보내거나 저장하지 않는다(ADR-0006).
 */

/** 이 RMS보다 작으면 사실상 무음이다(전사 쪽 VAD가 전부 걸러낸다). */
export const QUIET_RMS = 0.01;

export type MicAnalyser = {
  analyser: AnalyserNode;
  /** 지금 이 순간의 RMS(0~1). */
  rms: () => number;
  close: () => void;
};

/** 스트림에 분석기를 붙인다. 브라우저가 Web Audio를 지원하지 않으면 `null`. */
export function attachAnalyser(stream: MediaStream): MicAnalyser | null {
  const AudioContextClass =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext);
  if (!AudioContextClass) {
    return null;
  }
  const context = new AudioContextClass();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.6;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);

  return {
    analyser,
    rms: () => {
      analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (const sample of buffer) {
        sum += sample * sample;
      }
      return Math.sqrt(sum / buffer.length);
    },
    close: () => {
      source.disconnect();
      void context.close();
    },
  };
}

/** RMS를 사람 눈에 맞는 0~1 막대 높이로 바꾼다(로그 척도, 약 -60dB~0dB). */
export function rmsToMeter(rms: number): number {
  if (rms <= 0) {
    return 0;
  }
  const db = 20 * Math.log10(rms);
  return Math.min(1, Math.max(0, (db + 60) / 60));
}

/** 브라우저에 요청할 마이크 조건. 고른 장치가 있으면 그것만 쓴다. */
export function micConstraints(deviceId: string | null): MediaStreamConstraints {
  return {
    audio: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      echoCancellation: true,
      noiseSuppression: true,
      // 작게 들어오는 마이크를 브라우저가 키워 준다.
      autoGainControl: true,
    },
  };
}
