import { useCallback, useEffect, useRef, useState } from "react";

import { QUIET_RMS, attachAnalyser, micConstraints } from "./micLevel";
import type { MicAnalyser } from "./micLevel";

export type RecorderStatus = "idle" | "requesting" | "recording";

/** 직전 녹음 한 덩어리의 입력 세기 요약. */
export type TakeLevel = {
  /** 녹음 중 가장 컸던 순간의 RMS. 측정하지 못했으면 `null`. */
  peakRms: number | null;
  /** 녹음 내내 사실상 무음이었는가 — 마이크 선택·음소거를 의심한다. */
  quiet: boolean;
};

/** 녹음 중 이만큼 연속으로 무음이면 "목소리가 잘 안 잡힌다"고 알린다. */
const LIVE_QUIET_MS = 1500;

/**
 * 마이크를 열지 못한 이유.
 * - `denied`: 사용자가 권한을 거부했다.
 * - `unavailable`: 마이크가 없거나, 브라우저가 녹음을 지원하지 않거나, 다른 앱이 쓰고 있다.
 */
export type RecorderError = "denied" | "unavailable";

/**
 * 마이크로 `발화 턴` 한 덩어리를 녹음한다.
 *
 * 턴은 언제나 사용자가 닫는다(ADR-0001) — 자동 발화 종료 감지는 하지 않고
 * `stop()`이 불릴 때까지 녹음한다. 턴마다 마이크를 열고 닫아, 말하지 않는 동안은
 * 브라우저의 녹음 표시가 꺼져 있게 한다.
 */
export function useRecorder(deviceId: string | null = null) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [error, setError] = useState<RecorderError | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  /** 녹음 중 파형을 그릴 분석기. 녹음 중이 아니면 `null`. */
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  /** 녹음 중 지금 목소리가 잡히지 않는 상태가 이어지고 있는가. */
  const [liveQuiet, setLiveQuiet] = useState(false);
  /** 직전에 끝낸 녹음의 입력 세기. */
  const [lastTake, setLastTake] = useState<TakeLevel | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  /** 녹음을 버렸는가 — 권한 대기 중에 버려지면 마이크를 열지 않는다. */
  const discardedRef = useRef(false);
  const micRef = useRef<MicAnalyser | null>(null);
  const peakRef = useRef(0);
  const quietSinceRef = useRef(0);

  useEffect(() => {
    if (status !== "recording") {
      return;
    }
    const timer = setInterval(() => {
      const now = Date.now();
      setElapsedMs(now - startedAtRef.current);
      const mic = micRef.current;
      if (!mic) {
        return;
      }
      const rms = mic.rms();
      peakRef.current = Math.max(peakRef.current, rms);
      if (rms >= QUIET_RMS) {
        quietSinceRef.current = now;
      }
      setLiveQuiet(now - quietSinceRef.current >= LIVE_QUIET_MS);
    }, 100);
    return () => clearInterval(timer);
  }, [status]);

  const closeMic = useCallback(() => {
    micRef.current?.close();
    micRef.current = null;
    setAnalyser(null);
    setLiveQuiet(false);
  }, []);

  // 화면을 떠나면 마이크를 반드시 닫는다.
  useEffect(
    () => () => {
      micRef.current?.close();
      releaseStream(recorderRef.current);
    },
    [],
  );

  const start = useCallback(async (): Promise<boolean> => {
    setError(null);
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError("unavailable");
      return false;
    }

    discardedRef.current = false;
    setStatus("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(
        micConstraints(deviceId),
      );
    } catch (cause) {
      setStatus("idle");
      setError(
        cause instanceof DOMException && cause.name === "NotAllowedError"
          ? "denied"
          : "unavailable",
      );
      return false;
    }
    if (discardedRef.current) {
      // 권한을 기다리는 사이 버려졌다(세션 중단 등) — 마이크를 열지 않고 닫는다.
      stream.getTracks().forEach((track) => track.stop());
      return false;
    }

    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorderRef.current = recorder;
    const mic = attachAnalyser(stream);
    micRef.current = mic;
    setAnalyser(mic?.analyser ?? null);
    peakRef.current = 0;
    recorder.start();
    startedAtRef.current = Date.now();
    quietSinceRef.current = startedAtRef.current;
    setElapsedMs(0);
    setLiveQuiet(false);
    setLastTake(null);
    setStatus("recording");
    return true;
  }, [deviceId]);

  /** 녹음을 닫고 오디오를 돌려준다. 녹음 중이 아니면 `null`. */
  const stop = useCallback((): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      return Promise.resolve(null);
    }
    const measured = micRef.current !== null;
    const peak = peakRef.current;
    setLastTake({
      peakRms: measured ? peak : null,
      quiet: measured && peak < QUIET_RMS,
    });
    closeMic();
    return new Promise((resolve) => {
      recorder.onstop = () => {
        releaseStream(recorder);
        recorderRef.current = null;
        setStatus("idle");
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType }));
        chunksRef.current = [];
      };
      recorder.stop();
    });
  }, [closeMic]);

  /** 녹음을 보내지 않고 버린다. 권한 대기 중이어도 마이크를 닫는다. */
  const discard = useCallback(() => {
    discardedRef.current = true;
    closeMic();
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      releaseStream(recorder);
      recorderRef.current = null;
    }
    chunksRef.current = [];
    setStatus("idle");
  }, [closeMic]);

  return {
    status,
    error,
    elapsedMs,
    analyser,
    liveQuiet,
    lastTake,
    start,
    stop,
    discard,
  };
}

function releaseStream(recorder: MediaRecorder | null) {
  recorder?.stream.getTracks().forEach((track) => track.stop());
}
