import type { OfficialCard } from "~/officialCard/types";
import { AXIS_GUIDE } from "./AxisGuide";
import { withSubject } from "./josa";
import type { AttitudeAxis } from "./types";
import type { SceneSummary } from "./types";

/**
 * 상황 소개 — 응대를 시작하기 전에 어떤 상황인지, 어떤 장면을 넘어야 하는지 보여준다.
 * 「응대 시작」을 누르면 손님이 다가와 첫 마디를 건넨다(누른 순간 소리가 나므로 자동 재생 제한에 걸리지 않는다).
 */
export function SessionIntro({
  card,
  scenes,
  onBegin,
}: {
  card: OfficialCard;
  scenes: SceneSummary[];
  onBegin: () => void;
}) {
  return (
    <div className="animate-feedback absolute inset-0 flex items-start justify-center overflow-y-auto bg-black/65 p-4 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 text-gray-900 shadow-2xl dark:bg-gray-900 dark:text-gray-50">
        <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
          상황
        </p>
        <h2 className="mt-1 text-xl font-bold">{card.name}</h2>
        <p className="mt-3 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
          {card.situation}
        </p>
        {scenes.length > 1 && (
          <>
            <p className="mt-5 text-xs font-semibold text-gray-500 dark:text-gray-400">
              넘어야 할 장면
            </p>
            <ol className="mt-2 space-y-1.5 text-sm">
              {scenes.map((scene) => (
                <li key={scene.order} className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-gray-100 text-xs font-bold dark:bg-gray-800">
                    {scene.order}
                  </span>
                  {scene.title}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
              응대가 장면의 기준을 넘으면 다음 장면으로 넘어갑니다. 마지막 장면을
              넘기면 {withSubject(card.complainantRoleName)} 진정합니다.
            </p>
          </>
        )}
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
          {card.hardTurnLimit}턴 안에 진정시키지 못하면 실패로 끝나고, 실패도 성장 기록에 남습니다.
        </p>
        <p className="mt-5 text-xs font-semibold text-gray-500 dark:text-gray-400">
          내 말은 이렇게 채점돼요
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          {(Object.keys(AXIS_GUIDE) as AttitudeAxis[]).map((axis) => (
            <li key={axis}>
              <span className="font-semibold">{AXIS_GUIDE[axis].label}</span>{" "}
              <span className="text-gray-600 dark:text-gray-400">
                — {AXIS_GUIDE[axis].question}
              </span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onBegin}
          className="mt-6 w-full rounded-xl bg-gray-900 px-5 py-3.5 font-semibold text-white hover:bg-gray-700 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-300"
        >
          응대 시작 — {withSubject(card.complainantRoleName)} 다가옵니다
        </button>
      </div>
    </div>
  );
}
