import { MicCheck } from "./MicCheck";
import { MicLevelMeter } from "./MicLevelMeter";
import type { MicDevice } from "./useMicDevices";
import type { RecorderError, RecorderStatus, TakeLevel } from "./useRecorder";

/** 마이크 고르기·테스트에 필요한 값. */
export type MicSettings = {
  devices: MicDevice[];
  selectedId: string | null;
  onSelect: (deviceId: string | null) => void;
  onPermissionGranted: () => void;
};

/**
 * 말하기 조작 — 녹음 시작과 "말하기 끝내기".
 *
 * 턴은 사용자가 닫는다(ADR-0001). 응답을 기다리거나 `민원인` 음성이 재생되는
 * 동안에는 새 턴을 시작할 수 없어 버튼 대신 지금 무엇을 기다리는지 보여준다.
 */
export function SpeakControl({
  recorderStatus,
  recorderError,
  elapsedMs,
  waitingFor,
  complainantRoleName,
  analyser,
  liveQuiet,
  lastTake,
  mic,
  disabled = false,
  onStart,
  onStop,
}: {
  /** 아직 말할 수 없다(인트로 중) — 말하기 버튼을 감추고 마이크 확인만 보여준다. */
  disabled?: boolean;
  recorderStatus: RecorderStatus;
  recorderError: RecorderError | null;
  elapsedMs: number;
  /** 새 턴을 막고 있는 것. 없으면 말할 수 있다. */
  waitingFor: "response" | "complainantSpeech" | null;
  complainantRoleName: string;
  /** 녹음 중 파형을 그릴 분석기. */
  analyser: AnalyserNode | null;
  /** 녹음 중 목소리가 잡히지 않는 상태가 이어지고 있다. */
  liveQuiet: boolean;
  /** 직전 녹음의 입력 세기. */
  lastTake: TakeLevel | null;
  mic: MicSettings;
  onStart: () => void;
  onStop: () => void;
}) {
  return (
    <div className="space-y-3">
      {recorderError && <MicErrorNotice error={recorderError} />}

      {recorderStatus === "recording" ? (
        <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 pl-5 dark:border-red-900 dark:bg-red-950">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2.5 text-sm font-medium text-red-900 dark:text-red-100">
              <span className="relative flex size-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex size-3 rounded-full bg-red-600" />
              </span>
              듣고 있습니다
              <span className="tabular-nums text-red-700 dark:text-red-300">
                {formatElapsed(elapsedMs)}
              </span>
            </span>
            <button
              type="button"
              onClick={onStop}
              className="rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white hover:bg-red-700"
            >
              말하기 끝내기
            </button>
          </div>
          <MicLevelMeter
            analyser={analyser}
            className="rounded-md bg-white/70 dark:bg-black/30"
          />
          {liveQuiet && (
            <p
              role="status"
              className="text-sm font-medium text-amber-800 dark:text-amber-200"
            >
              목소리가 잘 잡히지 않아요. 마이크에 조금 더 가까이, 크게 말해 주세요.
            </p>
          )}
        </div>
      ) : waitingFor ? (
        <p
          className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 p-4 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-400"
          aria-live="polite"
        >
          <span className="size-2 animate-pulse rounded-full bg-gray-400" />
          {waitingFor === "response"
            ? `${complainantRoleName}의 응답을 기다리는 중…`
            : `${complainantRoleName}의 말을 듣는 중입니다. 말이 끝나면 이어서 말할 수 있습니다.`}
        </p>
      ) : disabled ? null : (
        <>
          {lastTake?.quiet && (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
            >
              <p className="font-medium">
                방금 녹음에서 목소리가 거의 들리지 않았습니다.
              </p>
              <p className="mt-1">
                아래 「마이크 테스트」로 파형이 움직이는지 확인하고, 움직이지 않으면
                다른 마이크를 골라 주세요. 윈도 소리 설정에서 마이크가 음소거되지
                않았는지도 확인해 주세요.
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onStart}
            disabled={recorderStatus === "requesting"}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 to-orange-500 px-5 py-4 text-lg font-bold text-white shadow-lg shadow-rose-600/25 transition hover:brightness-110 active:scale-[.99] disabled:cursor-wait disabled:from-gray-400 disabled:to-gray-400 disabled:shadow-none"
          >
            <MicIcon />
            {recorderStatus === "requesting"
              ? "마이크 권한을 기다리는 중…"
              : "말하기 시작"}
          </button>
        </>
      )}

      {recorderStatus !== "recording" && (
        <MicCheck
          devices={mic.devices}
          selectedId={mic.selectedId}
          onSelect={mic.onSelect}
          onPermissionGranted={mic.onPermissionGranted}
          disabled={recorderStatus === "requesting" || waitingFor !== null}
        />
      )}
    </div>
  );
}

function MicErrorNotice({ error }: { error: RecorderError }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
    >
      {error === "denied" ? (
        <>
          <p className="font-medium">마이크 권한이 거부되었습니다.</p>
          <p className="mt-1">
            주소창 왼쪽의 사이트 설정에서 마이크를 허용한 뒤 「말하기 시작」을
            다시 눌러 주세요.
          </p>
        </>
      ) : (
        <>
          <p className="font-medium">마이크를 사용할 수 없습니다.</p>
          <p className="mt-1">
            마이크가 연결돼 있는지, 다른 프로그램이 마이크를 쓰고 있지 않은지
            확인해 주세요.
          </p>
        </>
      )}
    </div>
  );
}

function MicIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10v1a7 7 0 0 0 14 0v-1" />
      <path d="M12 18v4" />
    </svg>
  );
}

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
