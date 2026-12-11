/**
 * `성장 기록` 관련 타입.
 *
 * 필드 모양은 백엔드 `GET /api/growth-records?cardId=&intensity=`(슬라이스
 * jinsang-stop/jinsang-stop#9)와 같다. 한 응답은 한 카드·한 `강도`의 시계열이다 —
 * 강도가 다른 세션은 섞이지 않는다(ADR-0004).
 */

import type { Intensity } from "~/officialCard/types";

/** 그래프의 점 하나 = 끝까지 한 훈련 하나(진정 성공 또는 턴 상한 실패). */
export type GrowthPoint = {
  /** 점을 누르면 그 세션의 리포트로 간다. */
  sessionId: number;
  /** x축 — 세션 종료 시각. */
  endedAt: string;
  /** 진정시켰는가 — `false`면 턴 상한에 닿아 실패한 훈련. */
  calmed: boolean;
  /** y축(주지표) — 성공이면 `소요 턴 수`, 실패면 쓴 턴 수(턴 상한). 작을수록 빨리 진정시켰다. */
  turns: number;
  /** 성공일 때만 있다. */
  turnsToCalm: number | null;
  /** 보조 지표 — 세션의 축별 평균(채점된 턴 기준). 채점된 턴이 없으면 null. 합산하지 않는다. */
  emotionalStability: number | null;
  empathyAcknowledgement: number | null;
  boundarySetting: number | null;
};

export type GrowthRecord = {
  cardId: number;
  cardName: string;
  intensity: Intensity;
  /** `true`면 경계 설정 평균이 하한선 아래인 세션은 점이 되지 않는다. */
  boundaryThresholdConfigured: boolean;
  /** 종료 시각 오름차순. */
  points: GrowthPoint[];
};
