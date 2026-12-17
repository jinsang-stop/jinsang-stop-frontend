import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "~/api/errors";
import type { Intensity } from "~/officialCard/types";
import {
  abortTrainingSession,
  fetchCurrentTrainingSession,
  fetchTrainingSession,
  fetchTurnScore,
  startTrainingSession,
  submitUtteranceTurn,
} from "./api";
import { TrainingSessionErrorCode } from "./types";
import type {
  ComplainantMood,
  SceneJudgement,
  TrainingSession,
  TrainingSessionStatus,
  TurnScore,
  UtteranceTurnResult,
} from "./types";

/** 세션이 끝난 뒤 종료 화면으로 넘어가기 전에 마지막 장면을 보여 주는 시간 */
const ENDING_HOLD_MS = 2500;

export type SessionPhase =
  | { kind: "starting" }
  | { kind: "startFailed"; error: unknown }
  /** 시작이 거절됐는데 진행 중인 세션이 내 것이다 — 이어 하거나 중단하고 새로 시작한다. */
  | { kind: "ownSessionInProgress"; session: TrainingSession }
  | { kind: "active"; session: TrainingSession }
  /** 시스템 오류로 중단 — 백엔드가 세션을 `SYSTEM_ERROR`로 끝냈다. */
  | { kind: "aborted"; error: unknown; sessionId: number }
  /** 진정 종료 · 턴 상한 도달 · 사용자 중단 등으로 끝났다. */
  | {
      kind: "ended";
      status: TrainingSessionStatus;
      turnsToCalm: number | null;
      sessionId: number;
    };

/** 진행 중인 세션에서 지금 하고 있는 일. */
export type SessionActivity = "ready" | "submitting" | "complainantSpeaking";

/** 말하기 조작 위에 띄우는 안내. 다음 턴을 시작하면 사라진다. */
export type SessionNotice =
  /** 빈 전사 · 오디오 해독 실패 — 턴을 소모하지 않았다. 다시 말하면 된다. */
  | { kind: "speakAgain"; error: ApiError }
  /** 음성·추론 서비스 문제 — 턴을 소모하지 않았다. 같은 녹음을 다시 보낼 수 있다. */
  | { kind: "environmentNotReady"; error: ApiError }
  | { kind: "submitFailed"; error: unknown };

export type CompletedTurn = Pick<
  UtteranceTurnResult,
  "turnNumber" | "userTranscript" | "complainantLine"
>;

/** 말풍선 — 지금 손님이 하는 말. `revealMs` 동안 글자가 타자기처럼 나온다. */
export type SpeechBubbleState = {
  /** 말풍선이 바뀔 때마다 늘어난다(애니메이션을 다시 시작하는 키). */
  id: number;
  text: string;
  revealMs: number;
  /** 손님이 말을 마쳤다 — 타자 효과가 덜 끝났어도 전체 문장을 보여 준다. */
  complete?: boolean;
};

/** 직전 응답에 대한 피드백 — 화면 피드백 카드와 손님 표정에 쓴다. */
export type TurnOutcome =
  | { kind: "unheard"; mood?: ComplainantMood }
  | {
      kind: "turn";
      /** 이 대사를 할 때의 감정(백엔드가 정한다 — 목소리와 같다). */
      mood?: ComplainantMood;
      turnNumber: number;
      judgement: SceneJudgement;
      reason: string | null;
      sceneAdvanced: boolean;
      calmed: boolean;
      /** 이 턴을 받은 장면 — 통과했으면 넘어가기 전 장면이다. */
      fromScene: number;
    };

const SCORE_POLL_INTERVAL_MS = 1000;
/** 이만큼 기다려도 점수가 `PENDING`이면 그 턴은 채점되지 않은 것으로 표시한다. */
const SCORE_WAIT_LIMIT_MS = 60_000;

/**
 * 세션 화면의 흐름 — 시작, 턴 제출, `민원인` 음성 재생, 점수 수신.
 *
 * 점수는 턴 응답에 실려 오지만 채점이 연기보다 늦게 끝나면 `PENDING`으로 온다.
 * 그때는 점수 조회 API로 끝날 때까지 다시 묻는다(슬라이스 #6 공통 계약).
 */
export function useTrainingSession(cardId: number, intensity: Intensity) {
  const [phase, setPhase] = useState<SessionPhase>({ kind: "starting" });
  const [activity, setActivity] = useState<SessionActivity>("ready");
  const [turns, setTurns] = useState<CompletedTurn[]>([]);
  /** 확정된 턴 수. 이어 하는 세션은 이전 턴 기록 없이 수만 이어받는다. */
  const [turnCount, setTurnCount] = useState(0);
  const [scores, setScores] = useState<Record<number, TurnScore>>({});
  const [speakingTurnNumber, setSpeakingTurnNumber] = useState<number | null>(
    null,
  );
  const [notice, setNotice] = useState<SessionNotice | null>(null);
  /** 지금 장면(1부터). */
  const [currentScene, setCurrentScene] = useState(1);
  /** 인트로(상황 소개)를 지나 응대를 시작했는가. */
  const [introDone, setIntroDone] = useState(false);
  const [bubble, setBubble] = useState<SpeechBubbleState | null>(null);
  const [outcome, setOutcome] = useState<TurnOutcome | null>(null);
  /** 지금 장면에서 연달아 미달한 횟수 — 손님이 점점 더 화를 낸다. */
  const [missStreak, setMissStreak] = useState(0);
  /** 손님이 지금 말하고 있는가(첫 마디 포함). */
  const [speaking, setSpeaking] = useState(false);
  /** 지금 재생 중인 손님 음성 — 화면이 음량을 읽어 입을 움직인다(립싱크). 음성 없이 글로만 보일 때는 `null`. */
  const [speechAudio, setSpeechAudio] = useState<HTMLAudioElement | null>(null);

  const startedRef = useRef(false);
  const bubbleIdRef = useRef(0);
  const unmountedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** 환경 미준비로 거절된 녹음 — 턴이 소모되지 않아 그대로 다시 보낼 수 있다. */
  const unsentAudioRef = useRef<Blob | null>(null);
  /** 사용자가 중단했다 — 늦게 도착하는 턴 응답과 재생 종료를 무시한다. */
  const stoppedRef = useRef(false);

  const activate = useCallback((session: TrainingSession) => {
    stoppedRef.current = false;
    setTurnCount(session.turnCount);
    setCurrentScene(session.currentScene ?? 1);
    // 이어 하는 세션은 이미 대화가 오간 뒤라 인트로를 건너뛴다.
    setIntroDone(session.turnCount > 0);
    setPhase({ kind: "active", session });
  }, []);

  const start = useCallback(async () => {
    setPhase({ kind: "starting" });
    try {
      activate(await startTrainingSession({ cardId, intensity }));
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === TrainingSessionErrorCode.busy
      ) {
        // 진행 중인 세션이 내 것이면(새로고침 등) 이어 하거나 중단할 수 있게 한다.
        const mine = await fetchCurrentTrainingSession().catch(() => null);
        if (mine) {
          setPhase({ kind: "ownSessionInProgress", session: mine });
          return;
        }
      }
      setPhase({ kind: "startFailed", error });
    }
  }, [activate, cardId, intensity]);

  useEffect(() => {
    // 개발 모드의 StrictMode가 이펙트를 두 번 돌려도 세션은 한 번만 시작한다.
    if (!startedRef.current) {
      startedRef.current = true;
      void start();
    }
  }, [start]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      audioRef.current?.pause();
    };
  }, []);

  /** 진행 중인 내 세션을 이어 한다. */
  const resume = useCallback(
    (session: TrainingSession) => activate(session),
    [activate],
  );

  /** 진행 중인 내 세션을 중단하고 지금 고른 카드·강도로 새로 시작한다. */
  const abortAndRestart = useCallback(
    async (session: TrainingSession) => {
      setPhase({ kind: "starting" });
      try {
        await abortTrainingSession(session.sessionId);
      } catch (error) {
        setPhase({ kind: "startFailed", error });
        return;
      }
      await start();
    },
    [start],
  );

  /**
   * 손님의 말을 재생하고 말풍선에 띄운다. 음성이 없거나 재생이 막히면 글로만 보여 준다.
   * `turnNumber`는 대화 기록에서 지금 말하는 턴을 강조할 때 쓴다(첫 마디·안 들림은 `null`).
   */
  const playComplainantSpeech = useCallback(
    (
      speech: { line: string; audio: string | null | undefined; contentType: string | null | undefined },
      turnNumber: number | null,
      onFinished: () => void,
    ) => {
      bubbleIdRef.current += 1;
      const bubbleId = bubbleIdRef.current;
      // 음성 길이를 모르는 동안은 한국어 합성 속도(초당 약 7자)로 어림한다.
      setBubble({ id: bubbleId, text: speech.line, revealMs: speech.line.length * 140 });
      setSpeaking(true);
      setSpeakingTurnNumber(turnNumber);
      setActivity("complainantSpeaking");

      const done = () => {
        setBubble((prev) =>
          prev && prev.id === bubbleId ? { ...prev, complete: true } : prev,
        );
        setSpeaking(false);
        setSpeechAudio(null);
        setSpeakingTurnNumber(null);
        setActivity("ready");
        onFinished();
      };
      if (!speech.audio) {
        setTimeout(done, Math.min(4000, speech.line.length * 140));
        return;
      }
      const url = URL.createObjectURL(
        base64ToBlob(speech.audio, speech.contentType || "audio/wav"),
      );
      const audio = new Audio(url);
      audioRef.current = audio;
      setSpeechAudio(audio);
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setBubble((prev) =>
            prev && prev.id === bubbleId
              ? { ...prev, revealMs: audio.duration * 1000 * 0.92 }
              : prev,
          );
        }
      };
      const finish = () => {
        URL.revokeObjectURL(url);
        if (audioRef.current === audio) {
          audioRef.current = null;
          done();
        }
      };
      audio.onended = finish;
      audio.onerror = finish;
      // 자동 재생이 막히면 대사 텍스트만 남기고 다음 턴으로 넘어간다.
      audio.play().catch(finish);
    },
    [],
  );

  /**
   * 인트로를 닫고 응대를 시작한다 — 손님이 첫 마디를 건넨다.
   * 사용자가 누른 버튼에서 부르므로 브라우저 자동 재생 제한에 걸리지 않는다.
   */
  const beginEncounter = useCallback(() => {
    if (phase.kind !== "active") {
      return;
    }
    setIntroDone(true);
    const { openingLine, openingAudio, openingAudioContentType } = phase.session;
    if (openingLine) {
      playComplainantSpeech(
        { line: openingLine, audio: openingAudio, contentType: openingAudioContentType },
        null,
        () => {},
      );
    }
  }, [phase, playComplainantSpeech]);

  const pollScore = useCallback(
    async (sessionId: number, turnNumber: number) => {
      const deadline = Date.now() + SCORE_WAIT_LIMIT_MS;
      while (!unmountedRef.current && Date.now() < deadline) {
        await wait(SCORE_POLL_INTERVAL_MS);
        try {
          const score = await fetchTurnScore(sessionId, turnNumber);
          if (score.status !== "PENDING") {
            setScores((prev) => ({ ...prev, [turnNumber]: score }));
            return;
          }
        } catch {
          // 일시적인 실패는 다음 시도에서 다시 묻는다.
        }
      }
      if (!unmountedRef.current) {
        setScores((prev) => ({ ...prev, [turnNumber]: unscoredTurn(turnNumber) }));
      }
    },
    [],
  );

  const submitTurn = useCallback(
    async (audio: Blob) => {
      if (phase.kind !== "active") {
        return;
      }
      const { sessionId } = phase.session;
      setNotice(null);
      setActivity("submitting");
      unsentAudioRef.current = null;
      let result: UtteranceTurnResult;
      try {
        result = await submitUtteranceTurn(sessionId, audio);
      } catch (error) {
        if (unmountedRef.current || stoppedRef.current) {
          return;
        }
        setActivity("ready");
        if (error instanceof ApiError) {
          switch (error.code) {
            case TrainingSessionErrorCode.emptyTranscript:
            case TrainingSessionErrorCode.audioUnreadable:
              setNotice({ kind: "speakAgain", error });
              return;
            case TrainingSessionErrorCode.environmentNotReady:
              unsentAudioRef.current = audio;
              setNotice({ kind: "environmentNotReady", error });
              return;
            case TrainingSessionErrorCode.endedBySystemError:
              setPhase({ kind: "aborted", error, sessionId });
              return;
          }
        }
        setNotice({ kind: "submitFailed", error });
        return;
      }
      if (unmountedRef.current || stoppedRef.current) {
        // 응답을 기다리는 사이 사용자가 중단했다 — 결과를 화면에 올리지 않는다.
        return;
      }
      const speech = {
        line: result.complainantLine,
        audio: result.complainantAudio,
        contentType: result.complainantAudioContentType,
      };
      if (result.kind === "UNHEARD") {
        // 턴을 소모하지 않았다 — 손님이 크게 말해 달라고 되묻는다.
        setOutcome({ kind: "unheard", mood: result.complainantMood });
        playComplainantSpeech(speech, null, () => {});
        return;
      }
      const fromScene = currentScene;
      setTurns((prev) => [
        ...prev,
        {
          turnNumber: result.turnNumber,
          userTranscript: result.userTranscript,
          complainantLine: result.complainantLine,
        },
      ]);
      setTurnCount(result.turnNumber);
      setCurrentScene(result.sceneOrder);
      const judgement = result.judgement ?? "NOT_YET";
      setMissStreak((streak) =>
        judgement === "PASSED" ? 0 : judgement === "NOT_YET" ? streak + 1 : streak,
      );
      setOutcome({
        kind: "turn",
        mood: result.complainantMood,
        turnNumber: result.turnNumber,
        judgement,
        reason: result.judgementReason,
        sceneAdvanced: result.sceneAdvanced,
        calmed: result.calmed,
        fromScene,
      });
      const score = result.score;
      if (!score || score.status === "PENDING") {
        void pollScore(sessionId, result.turnNumber);
      } else {
        setScores((prev) => ({ ...prev, [result.turnNumber]: score }));
      }
      // 세션이 끝난 턴이면 `민원인`의 마지막 말을 다 들려주고, 진정한 표정과 마지막 말풍선을
      // 잠깐 보여 준 뒤 종료 화면으로 넘어간다(바로 넘기면 마지막 말을 읽을 틈이 없다).
      playComplainantSpeech(speech, result.turnNumber, () => {
        if (result.sessionStatus !== "IN_PROGRESS") {
          setTimeout(
            () =>
              setPhase({
                kind: "ended",
                status: result.sessionStatus,
                turnsToCalm: result.turnsToCalm,
                sessionId,
              }),
            ENDING_HOLD_MS,
          );
        }
      });
    },
    [phase, currentScene, playComplainantSpeech, pollScore],
  );

  /** 환경 미준비로 거절된 녹음을 그대로 다시 보낸다. */
  const resendUnsentTurn = useCallback(async () => {
    const audio = unsentAudioRef.current;
    if (audio) {
      await submitTurn(audio);
    }
  }, [submitTurn]);

  /**
   * 사용자 중단 — 확인창 없이 한 번에 끝낸다. 녹음 정리는 화면이 하고, 여기서는
   * 재생을 멈추고 진행 중인 응답을 버린 뒤 백엔드에 중단을 알린다.
   */
  const abort = useCallback(async () => {
    if (phase.kind !== "active" || stoppedRef.current) {
      return;
    }
    const { sessionId } = phase.session;
    stoppedRef.current = true;
    audioRef.current?.pause();
    audioRef.current = null;
    unsentAudioRef.current = null;
    setSpeaking(false);
    setSpeechAudio(null);
    setSpeakingTurnNumber(null);
    setActivity("ready");
    setNotice(null);
    let ended: TrainingSession;
    try {
      ended = await abortTrainingSession(sessionId);
    } catch {
      // 그사이 다른 사유로 끝났으면(409) 실제 종료 사유를 다시 받아 보여 준다.
      ended = await fetchTrainingSession(sessionId).catch(() => ({
        ...phase.session,
        status: "ABORTED" as const,
      }));
    }
    if (!unmountedRef.current) {
      setPhase({
        kind: "ended",
        status: ended.status,
        turnsToCalm: ended.turnsToCalm,
        sessionId,
      });
    }
  }, [phase]);

  const clearNotice = useCallback(() => {
    unsentAudioRef.current = null;
    setNotice(null);
  }, []);

  return {
    phase,
    activity,
    turns,
    turnCount,
    scores,
    speakingTurnNumber,
    notice,
    currentScene,
    introDone,
    bubble,
    outcome,
    missStreak,
    speaking,
    speechAudio,
    beginEncounter,
    retryStart: start,
    resume,
    abortAndRestart,
    submitTurn,
    resendUnsentTurn,
    abort,
    clearNotice,
  };
}

/**
 * 기다려도 점수가 오지 않은 턴을 화면에서 "채점되지 않음"으로 두기 위한 값.
 * 0점으로 채우지 않는다 — 세 축 모두 `정보 없음`이다.
 */
function unscoredTurn(turnNumber: number): TurnScore {
  return {
    turnNumber,
    status: "FAILED",
    advice: null,
    emotionalStability: null,
    empathyAcknowledgement: null,
    boundarySetting: null,
  };
}

function base64ToBlob(base64: string, contentType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: contentType });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
