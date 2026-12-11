import type { AttitudeAxis } from "./types";

/**
 * `태도 3축`이 무엇을 보고, 어떤 말을 하면 오르고 내리는지 — 채점 루브릭(백엔드
 * `ScoringPromptAssembler.RUBRIC`)을 사용자 말로 옮긴 것이다. 루브릭을 바꾸면 여기도 맞춘다.
 *
 * 세 축은 서로 따로 매기고 합치지 않는다. 직무 조치가 맞았는지(규정을 정확히 안내했는지)는
 * 점수에 들어가지 않고, 목소리 크기·억양도 보지 않는다 — 받아 적은 말의 내용과 표현만 본다.
 */
export const AXIS_GUIDE: Record<
  AttitudeAxis,
  { label: string; question: string; up: string[]; down: string[]; example: string }
> = {
  emotionalStability: {
    label: "정서 안정",
    question: "손님이 도발해도 내 말투가 흔들리지 않았나?",
    up: ["끝까지 차분하고 정중한 말투", "고성·비꼬기에 같은 톤으로 대답"],
    down: [
      "맞받아치기·비꼬기 (\"그건 손님 사정이죠\")",
      "위축돼서 말을 피하거나 대답 안 하기 (침묵은 최대 2점)",
    ],
    example: "\"많이 불쾌하셨을 것 같아요. 제가 바로 확인해 드릴게요.\"",
  },
  empathyAcknowledgement: {
    label: "공감 인정",
    question: "요구를 따지기 전에 손님이 겪은 불편을 먼저 말로 받아줬나?",
    up: ["손님의 불편·감정을 구체적으로 짚기 (\"이십 분이나 기다리셨죠\")"],
    down: [
      "형식적인 \"죄송합니다\"만 반복 (3점 안팎)",
      "손님 탓·감정 무시 (\"영수증부터 주세요\")",
      "요구를 들어주는 건 공감이 아님",
    ],
    example: "\"점심시간에 줄까지 오래 서셨는데 음료가 잘못 나와서 정말 죄송합니다.\"",
  },
  boundarySetting: {
    label: "경계 설정",
    question: "안 되는 건 얼버무리지 않고, 공격적이지 않게 분명히 말했나?",
    up: ["안 되는 것을 분명히 말하고 가능한 대안 제시 (5점)"],
    down: [
      "부당한 요구를 그대로 들어주기 (\"그냥 해 드릴게요\")",
      "\"아마…\", \"확인해 볼게요\"처럼 여지를 남기며 얼버무리기",
    ],
    example: "\"쿠폰은 규정상 드릴 수 없어요. 대신 음료는 지금 제일 먼저 다시 만들어 드릴게요.\"",
  },
};

/**
 * 점수 읽는 법 — 축마다 무엇을 보고 무엇이 점수를 올리고 내리는지 보여 준다.
 * `compact`면 접어 두는 안내(훈련 화면), 아니면 펼친 카드(리포트·인트로).
 */
export function AxisGuide({ compact = false }: { compact?: boolean }) {
  const body = (
    <div className={compact ? "mt-3 space-y-3" : "grid gap-3 sm:grid-cols-3"}>
      {(Object.keys(AXIS_GUIDE) as AttitudeAxis[]).map((axis) => {
        const guide = AXIS_GUIDE[axis];
        return (
          <div
            key={axis}
            data-axis-guide={axis}
            className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-900"
          >
            <p className="font-semibold text-gray-900 dark:text-gray-50">{guide.label}</p>
            <p className="mt-0.5 text-gray-600 dark:text-gray-400">{guide.question}</p>
            <ul className="mt-2 space-y-0.5">
              {guide.up.map((item) => (
                <li key={item} className="text-emerald-700 dark:text-emerald-400">
                  ▲ {item}
                </li>
              ))}
              {guide.down.map((item) => (
                <li key={item} className="text-rose-700 dark:text-rose-400">
                  ▼ {item}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-gray-500">예: {guide.example}</p>
          </div>
        );
      })}
      <p className="text-xs text-gray-500 sm:col-span-3">
        세 점수는 1~5점으로 따로 매기고 합치지 않습니다. 말한 내용과 표현만 보고, 목소리 크기나
        규정을 정확히 안내했는지는 점수에 넣지 않습니다. 매 턴 직전 손님 말에 대한 내 대답 한
        번만 채점합니다.
      </p>
    </div>
  );

  if (compact) {
    return (
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
          점수는 어떻게 오르고 내리나요?
        </summary>
        {body}
      </details>
    );
  }
  return (
    <section aria-labelledby="axis-guide-title" className="mt-4">
      <h2 id="axis-guide-title" className="text-sm font-medium text-gray-500">
        점수 읽는 법
      </h2>
      <div className="mt-2">{body}</div>
    </section>
  );
}
