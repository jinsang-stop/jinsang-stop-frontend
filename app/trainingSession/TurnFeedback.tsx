import { withSubject } from "./josa";
import type { SceneSummary, TurnScore } from "./types";
import type { TurnOutcome } from "./useTrainingSession";

/**
 * 직전 응대에 대한 피드백 — 장면 판정과 그 근거, 그리고 채점이 끝나면 다음 한마디 조언.
 */
export function TurnFeedback({
  outcome,
  scenes,
  score,
  roleName,
}: {
  outcome: TurnOutcome | null;
  scenes: SceneSummary[];
  /** 이 턴의 점수(조언이 실려 있다). 아직 채점 중이면 `undefined`. */
  score: TurnScore | undefined;
  roleName: string;
}) {
  if (!outcome) {
    return (
      <Card tone="neutral" title="응대를 시작하세요">
        {roleName}의 말을 듣고 「말하기 시작」을 눌러 대답해 보세요. 장면마다
        넘어야 할 기준이 있습니다.
      </Card>
    );
  }

  if (outcome.kind === "unheard") {
    return (
      <Card tone="warning" title="목소리가 잘 안 들렸어요">
        턴은 줄지 않았어요. 마이크에 가까이, 조금 더 크게 다시 말해 보세요.
      </Card>
    );
  }

  const sceneTitle = (order: number) =>
    scenes.find((s) => s.order === order)?.title ?? `장면 ${order}`;
  const advice = score?.status === "SCORED" ? score.advice : null;
  const adviceLine = advice ? (
    <p className="mt-2 flex gap-1.5 text-sm">
      <span aria-hidden="true">💡</span>
      <span>
        <span className="font-semibold">다음 한마디:</span> {advice}
      </span>
    </p>
  ) : score === undefined || score.status === "PENDING" ? (
    <p className="mt-2 text-xs opacity-70">조언을 준비하는 중…</p>
  ) : null;

  if (outcome.calmed) {
    return (
      <Card tone="success" title={`${withSubject(roleName)} 진정했어요!`} turn={outcome.turnNumber}>
        {outcome.reason}
        {adviceLine}
      </Card>
    );
  }
  if (outcome.judgement === "PASSED") {
    return (
      <Card
        tone="success"
        title={`장면 통과 · ${sceneTitle(outcome.fromScene)} → ${sceneTitle(outcome.fromScene + 1)}`}
        turn={outcome.turnNumber}
      >
        {outcome.reason}
        {adviceLine}
      </Card>
    );
  }
  if (outcome.judgement === "OFF_TOPIC") {
    return (
      <Card tone="confused" title={`${withSubject(roleName)} 말을 이해하지 못했어요`} turn={outcome.turnNumber}>
        {outcome.reason ?? "지금 상황과 관계있는 말로 다시 대답해 보세요."}
        {adviceLine}
      </Card>
    );
  }
  return (
    <Card tone="warning" title={`아직 「${sceneTitle(outcome.fromScene)}」 장면이에요`} turn={outcome.turnNumber}>
      {outcome.reason}
      {adviceLine}
    </Card>
  );
}

const TONE: Record<string, string> = {
  neutral:
    "border-gray-200 bg-white text-gray-800 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200",
  success:
    "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-50",
  warning:
    "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50",
  confused:
    "border-violet-300 bg-violet-50 text-violet-950 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-50",
};

function Card({
  tone,
  title,
  turn,
  children,
}: {
  tone: keyof typeof TONE;
  title: string;
  turn?: number;
  children: React.ReactNode;
}) {
  return (
    <section
      // 판정이 바뀔 때마다 다시 튀어나오게 한다.
      key={`${title}-${turn ?? 0}`}
      role="status"
      aria-live="polite"
      data-testid="turn-feedback"
      className={`animate-feedback rounded-xl border p-4 ${TONE[tone]}`}
    >
      <p className="flex items-center justify-between gap-2 font-semibold">
        <span>{title}</span>
        {turn !== undefined && (
          <span className="text-xs font-normal opacity-70">{turn}턴</span>
        )}
      </p>
      <div className="mt-1 text-sm">{children}</div>
    </section>
  );
}
