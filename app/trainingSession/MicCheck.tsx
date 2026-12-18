import { useCallback, useEffect, useRef, useState } from "react";

import { MicLevelMeter } from "./MicLevelMeter";
import { QUIET_RMS, attachAnalyser, micConstraints } from "./micLevel";
import type { MicAnalyser } from "./micLevel";
import type { MicDevice } from "./useMicDevices";

/**
 * 마이크·스피커 확인 — 입력 장치를 고르고, 녹음하지 않은 채 파형으로 내 목소리가 들어오는지 본다.
 * 테스트 소리는 어디에도 보내지 않는다. 발표장처럼 외부 스피커를 물렸을 때는 「스피커 테스트」로
 * 손님 목소리가 나올 출력(시스템 기본 출력)에서 소리가 나는지 먼저 확인한다.
 */
export function MicCheck({
  devices,
  selectedId,
  onSelect,
  onPermissionGranted,
  disabled = false,
}: {
  devices: MicDevice[];
  selectedId: string | null;
  onSelect: (deviceId: string | null) => void;
  /** 권한을 받은 뒤 장치 이름을 다시 읽게 한다. */
  onPermissionGranted: () => void;
  /** 녹음·응답 대기 중에는 테스트를 막는다(마이크를 두 번 열지 않는다). */
  disabled?: boolean;
}) {
  const [testing, setTesting] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [heard, setHeard] = useState(false);
  const [failed, setFailed] = useState(false);
  const [speakerTested, setSpeakerTested] = useState<boolean | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MicAnalyser | null>(null);

  const stopTest = useCallback(() => {
    micRef.current?.close();
    micRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setAnalyser(null);
    setTesting(false);
  }, []);

  const startTest = useCallback(async () => {
    setFailed(false);
    setHeard(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        micConstraints(selectedId),
      );
      streamRef.current = stream;
      const mic = attachAnalyser(stream);
      micRef.current = mic;
      setAnalyser(mic?.analyser ?? null);
      setTesting(true);
      onPermissionGranted();
    } catch {
      setFailed(true);
    }
  }, [selectedId, onPermissionGranted]);

  // 테스트 중 목소리가 한 번이라도 잡혔는지 기록한다.
  useEffect(() => {
    if (!testing) {
      return;
    }
    const timer = setInterval(() => {
      if ((micRef.current?.rms() ?? 0) >= QUIET_RMS) {
        setHeard(true);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [testing]);

  // 장치를 바꾸거나, 막히거나, 화면을 떠나면 테스트를 끝낸다.
  useEffect(() => stopTest, [selectedId, stopTest]);
  useEffect(() => {
    if (disabled) {
      stopTest();
    }
  }, [disabled, stopTest]);

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 p-4 text-sm dark:border-gray-800">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 font-medium text-gray-700 dark:text-gray-300">
            마이크
          </span>
          <select
            value={selectedId ?? ""}
            onChange={(event) => onSelect(event.target.value || null)}
            className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2 py-1.5 dark:border-gray-700 dark:bg-gray-900"
          >
            <option value="">기본 마이크</option>
            {devices.map((device) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={testing ? stopTest : startTest}
          disabled={disabled}
          className="rounded-md border border-gray-300 px-3 py-1.5 font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800"
        >
          {testing ? "테스트 끝내기" : "마이크 테스트"}
        </button>
        <button
          type="button"
          onClick={() => setSpeakerTested(playSpeakerTestTone())}
          disabled={disabled}
          className="rounded-md border border-gray-300 px-3 py-1.5 font-medium hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800"
        >
          스피커 테스트
        </button>
      </div>
      {speakerTested !== null && (
        <p
          role="status"
          className={
            speakerTested
              ? "text-gray-600 dark:text-gray-400"
              : "text-red-700 dark:text-red-300"
          }
        >
          {speakerTested
            ? "\"띵동\" 소리가 들렸다면 손님 목소리도 이 스피커로 나옵니다. 안 들리면 컴퓨터의 소리 출력 장치를 확인해 주세요."
            : "이 브라우저에서 테스트 소리를 낼 수 없습니다."}
        </p>
      )}

      {testing && (
        <div className="space-y-2">
          <MicLevelMeter
            analyser={analyser}
            className="rounded-md bg-gray-50 dark:bg-gray-900"
          />
          <p
            role="status"
            className={
              heard
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-gray-600 dark:text-gray-400"
            }
          >
            {heard
              ? "목소리가 잘 들어옵니다. 이 마이크로 훈련하면 됩니다."
              : "아무 말이나 해 보세요. 파형이 초록색으로 크게 움직이면 잘 들리는 것입니다."}
          </p>
        </div>
      )}
      {failed && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          이 마이크를 열지 못했습니다. 다른 마이크를 고르거나 권한을 확인해 주세요.
        </p>
      )}
    </div>
  );
}

/** 스피커 확인용 "띵동" 두 음을 낸다. 소리를 낼 수 없는 환경이면 false. */
function playSpeakerTestTone(): boolean {
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) {
    return false;
  }
  const context = new Context();
  const notes = [880, 660];
  notes.forEach((frequency, i) => {
    const start = context.currentTime + i * 0.35;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.4, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.32);
  });
  setTimeout(() => void context.close(), 1000);
  return true;
}
