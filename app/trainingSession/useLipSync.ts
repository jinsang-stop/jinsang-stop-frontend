import { useEffect, useState } from "react";

import {
  BLINK_MS,
  isMouthOpen,
  levelFromRms,
  nextBlinkDelay,
  rmsOf,
  smoothLevel,
} from "./lipSync";

/** 페이지에 하나만 둔다 — 브라우저마다 동시에 열 수 있는 AudioContext 수가 정해져 있다. */
let sharedContext: AudioContext | null = null;
/** 한 `<audio>`는 소스 노드를 한 번만 만들 수 있다(두 번째는 예외). */
const analysers = new WeakMap<HTMLAudioElement, AnalyserNode>();

function analyserFor(audio: HTMLAudioElement): AnalyserNode | null {
  const known = analysers.get(audio);
  if (known) {
    return known;
  }
  const context = sharedContext;
  if (!context) {
    return null;
  }
  const source = context.createMediaElementSource(audio);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  // 소스를 만들면 소리는 이 그래프로만 나간다 — 스피커까지 꼭 이어 준다.
  source.connect(analyser);
  analyser.connect(context.destination);
  analysers.set(audio, analyser);
  return analyser;
}

export type LipSync = {
  /** 입 벌린 이미지를 보여 줄지. */
  open: boolean;
  /** 입 벌림 정도(0~1, 0.05 단위) — 머리를 살짝 움직이는 데 쓴다. */
  level: number;
};

const CLOSED: LipSync = { open: false, level: 0 };

/**
 * 재생 중인 손님 음성의 음량을 읽어 입 벌림 상태를 돌려준다.
 * `audio`가 없거나 `enabled`가 거짓이면(움직임 줄이기 설정) 입은 닫혀 있다.
 *
 * 오디오 그래프를 쓸 수 없으면(구형 브라우저, 컨텍스트가 깨어나지 않음) 그래프에 잇지 않는다 —
 * 그래야 소리가 원래대로 나온다. 그때 입은 닫힌 채로 둔다.
 */
export function useLipSync(
  audio: HTMLAudioElement | null,
  enabled: boolean,
): LipSync {
  const [state, setState] = useState<LipSync>(CLOSED);

  useEffect(() => {
    if (!audio || !enabled || typeof window === "undefined") {
      setState(CLOSED);
      return;
    }
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    let cancelled = false;
    let frame = 0;
    let level = 0;
    let open = false;
    let shown: LipSync = CLOSED;

    try {
      sharedContext ??= new AudioContextClass();
    } catch {
      return;
    }
    const context = sharedContext;
    void context
      .resume()
      .then(() => {
        // 깨어나지 않은 컨텍스트에 이으면 소리가 끊긴다 — 그때는 잇지 않는다.
        if (cancelled || context.state !== "running") {
          return;
        }
        const analyser = analyserFor(audio);
        if (!analyser) {
          return;
        }
        const samples = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(samples);
          level = smoothLevel(level, levelFromRms(rmsOf(samples)));
          open = isMouthOpen(level, open);
          const next = { open, level: Math.round(level * 20) / 20 };
          // 바뀔 때만 다시 그린다 — 매 프레임 렌더하지 않게.
          if (next.open !== shown.open || next.level !== shown.level) {
            shown = next;
            setState(next);
          }
          frame = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      // 그래프 연결은 끊지 않는다 — 재생 중에 끊으면 소리가 멈춘다. 재생이 끝난 `<audio>`는 버려진다.
      setState(CLOSED);
    };
  }, [audio, enabled]);

  return state;
}

/** 몇 초마다 잠깐 눈을 감는다. `enabled`가 거짓이면 늘 뜬 눈이다. */
export function useBlink(enabled: boolean): boolean {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setClosed(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        setClosed(true);
        timer = setTimeout(() => {
          setClosed(false);
          schedule();
        }, BLINK_MS);
      }, nextBlinkDelay());
    };
    schedule();
    return () => {
      clearTimeout(timer);
      setClosed(false);
    };
  }, [enabled]);

  return closed;
}

/** 운영체제의 "움직임 줄이기" 설정. 서버 렌더 때는 거짓으로 본다. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
