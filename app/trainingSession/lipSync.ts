/**
 * 립싱크 계산 — 재생 중인 손님 음성의 음량을 입 벌림 정도(0~1)로 바꾼다.
 * 음소를 맞추지는 않고(음성 서비스가 음소 타이밍을 주지 않는다), 소리가 클 때 입을 열고
 * 문장 사이 쉼에서 닫는다. 브라우저 API를 쓰지 않는 순수 함수라 단위 테스트한다.
 */

export const LIP_SYNC = {
  /** 이 아래 음량(RMS, 0~1)은 잡음으로 보고 입을 닫는다. */
  noiseFloor: 0.02,
  /** 이 음량이면 입을 끝까지 연다. 합성 음성의 보통 말소리는 0.1~0.25쯤이다. */
  fullAt: 0.16,
  /** 열 때는 빨리 따라가고(0~1, 클수록 빠름) */
  attack: 0.6,
  /** 닫을 때는 조금 천천히 — 음절 사이에서 입이 떨리지 않게 한다. */
  release: 0.3,
  /** 이 정도를 넘으면 입 벌린 이미지로 바꾼다. */
  openAbove: 0.35,
  /** 벌린 뒤에는 이 아래로 내려가야 닫는다(문턱값 둘로 깜박임을 막는다). */
  closeBelow: 0.2,
} as const;

/** 분석기의 바이트 파형(가운데 128)에서 RMS 음량(0~1)을 구한다. */
export function rmsOf(samples: ArrayLike<number>): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = (samples[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

/** 음량 → 목표 입 벌림 정도(0~1). */
export function levelFromRms(rms: number): number {
  const span = LIP_SYNC.fullAt - LIP_SYNC.noiseFloor;
  return Math.min(1, Math.max(0, (rms - LIP_SYNC.noiseFloor) / span));
}

/** 직전 입 벌림 정도를 목표 쪽으로 부드럽게 옮긴다 — 열 때는 빠르게, 닫을 때는 천천히. */
export function smoothLevel(previous: number, target: number): number {
  const rate = target > previous ? LIP_SYNC.attack : LIP_SYNC.release;
  return previous + (target - previous) * rate;
}

/** 입 벌린 이미지를 보여 줄지 — 문턱값 둘(히스테리시스)로 열고 닫는다. */
export function isMouthOpen(level: number, wasOpen: boolean): boolean {
  return wasOpen ? level >= LIP_SYNC.closeBelow : level > LIP_SYNC.openAbove;
}

/** 다음 눈 깜빡임까지 기다릴 시간(ms) — 사람처럼 2.5~6초 사이로 들쭉날쭉하게. */
export function nextBlinkDelay(random: number = Math.random()): number {
  return 2500 + Math.round(random * 3500);
}

/** 눈을 감고 있는 시간(ms). */
export const BLINK_MS = 140;
