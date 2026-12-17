import type {
  ComplainantMood,
  SceneJudgement,
  SceneSummary,
} from "./types";

/** 표정 이미지의 변형 — 입 벌린(립싱크)·눈 감은(깜빡임) 이미지. 없으면 기본 이미지만 쓴다. */
export type PortraitVariant = "open" | "blink";

/**
 * 손님 캐릭터 이미지 — 카드마다 표정 5종과 배경 1장, 표정마다 입 벌린·눈 감은 변형.
 * 이미지는 로컬 AI(SDXL)로 만든 가상 인물이다(`scripts/characters/`).
 * 없으면 화면이 실루엣으로 대신 그린다.
 */
export function portraitUrl(
  cardId: number,
  mood: ComplainantMood,
  variant?: PortraitVariant,
): string {
  return `/characters/${cardId}/${mood}${variant ? `-${variant}` : ""}.webp`;
}

export function backdropUrl(cardId: number): string {
  return `/scenes/${cardId}.webp`;
}

export const MOOD_LABEL: Record<ComplainantMood, string> = {
  annoyed: "짜증",
  angry: "분노",
  confused: "어리둥절",
  softening: "누그러짐",
  calm: "진정",
};

/** 화면에 띄울 표정을 정하는 데 필요한 것. */
export type MoodInput = {
  scenes: SceneSummary[];
  currentScene: number;
  /** 직전 응답 — 아직 없으면 `null`(첫 마디 단계). */
  last:
    | { kind: "unheard"; mood?: ComplainantMood }
    | {
        kind: "turn";
        /** 백엔드가 정한 이 대사의 감정 — 목소리와 같다. 있으면 말하는 동안 이것을 쓴다. */
        mood?: ComplainantMood;
        judgement: SceneJudgement;
        sceneAdvanced: boolean;
        calmed: boolean;
      }
    | null;
  /** 지금 장면에서 연달아 미달한 횟수. */
  missStreak: number;
  /** 손님이 지금 말하고 있는가 — 말하는 동안은 직전 응답의 표정, 끝나면 장면 표정으로 돌아간다. */
  speaking: boolean;
};

/**
 * 손님 표정.
 * - 안 들림 · 동문서답 → 어리둥절
 * - 마지막 장면 통과(진정) → 진정
 * - 장면 통과 → 말하는 동안 누그러짐, 끝나면 다음 장면의 표정
 * - 미달이 두 번 넘게 이어지면 → 분노
 * - 그 밖에는 지금 장면의 기본 표정
 */
export function moodFor(input: MoodInput): ComplainantMood {
  const scene =
    input.scenes.find((s) => s.order === input.currentScene) ??
    input.scenes.at(-1);
  const sceneMood: ComplainantMood = scene?.mood ?? "annoyed";
  const last = input.last;
  if (!last) {
    return sceneMood;
  }
  // 말하는 동안은 백엔드가 목소리에 입힌 감정과 같은 표정을 보여 준다.
  if (input.speaking && last.mood) {
    return last.mood;
  }
  if (last.kind === "unheard") {
    return input.speaking ? "confused" : sceneMood;
  }
  if (last.calmed) {
    return "calm";
  }
  if (last.judgement === "OFF_TOPIC") {
    return input.speaking ? "confused" : sceneMood;
  }
  if (last.judgement === "PASSED") {
    return input.speaking ? "softening" : sceneMood;
  }
  return input.missStreak >= 2 ? "angry" : sceneMood;
}
