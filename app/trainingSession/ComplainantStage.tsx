import { useEffect, useState } from "react";

import {
  MOOD_LABEL,
  backdropUrl,
  portraitUrl,
  type PortraitVariant,
} from "./characterAssets";
import type { ComplainantMood } from "./types";
import { useBlink, useLipSync, usePrefersReducedMotion } from "./useLipSync";

const MOODS: ComplainantMood[] = [
  "annoyed",
  "angry",
  "confused",
  "softening",
  "calm",
];

const VARIANTS: PortraitVariant[] = ["open", "blink"];

/** 표정 이미지에 공통으로 씌우는 모양 — 변형 이미지도 똑같이 써야 겹쳤을 때 어긋나지 않는다. */
const PORTRAIT_CLASS =
  "absolute inset-0 size-full object-cover object-top [mask-image:radial-gradient(ellipse_48%_62%_at_50%_40%,black_62%,transparent_100%)]";

/**
 * 훈련 무대 — 매장 배경 위에 손님이 서 있다.
 * 표정이 바뀌면 이미지가 부드럽게 겹쳐 바뀐다. 말하는 동안은 음성 음량에 맞춰 입 벌린 이미지로
 * 바뀌고(립싱크) 머리가 살짝 움직이며, 말하지 않을 때는 가끔 눈을 깜빡인다.
 * 이미지가 없으면 실루엣으로, 변형 이미지가 없으면 기본 이미지만으로 그린다.
 */
export function ComplainantStage({
  cardId,
  mood,
  speaking,
  speechAudio = null,
  roleName,
  children,
}: {
  cardId: number;
  mood: ComplainantMood;
  speaking: boolean;
  /** 재생 중인 손님 음성 — 음량을 읽어 입을 움직인다. 없으면 입은 닫혀 있다. */
  speechAudio?: HTMLAudioElement | null;
  roleName: string;
  /** 무대 위에 겹쳐 띄울 것(말풍선 등). */
  children?: React.ReactNode;
}) {
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const [backdropMissing, setBackdropMissing] = useState(false);

  // 표정·변형 이미지를 미리 받아 둬서 전환할 때 깜박이지 않게 한다.
  useEffect(() => {
    for (const m of MOODS) {
      for (const variant of [undefined, ...VARIANTS]) {
        const image = new Image();
        image.src = portraitUrl(cardId, m, variant);
      }
    }
  }, [cardId]);

  const portraitMissing = missing[mood] === true;
  const reducedMotion = usePrefersReducedMotion();
  const lipSync = useLipSync(speaking ? speechAudio : null, !reducedMotion);
  const mouthOpen = speaking && lipSync.open;
  const blinking = useBlink(!reducedMotion && !speaking && !portraitMissing);
  const variantShown: Record<PortraitVariant, boolean> = {
    open: mouthOpen,
    blink: blinking,
  };

  return (
    <div
      className="relative h-[min(58vh,36rem)] min-h-[22rem] w-full overflow-hidden rounded-3xl bg-gradient-to-b from-slate-700 via-slate-800 to-slate-950 shadow-2xl ring-1 ring-black/10"
      data-mood={mood}
      data-mouth={mouthOpen ? "open" : "closed"}
      data-blink={blinking ? "closed" : "open"}
    >
      {!backdropMissing && (
        <img
          src={backdropUrl(cardId)}
          alt=""
          aria-hidden="true"
          onError={() => setBackdropMissing(true)}
          className="absolute inset-0 size-full scale-105 object-cover opacity-90 blur-[3px] brightness-75 saturate-[.85]"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/30" />
      {/* 감정에 따라 무대 가장자리 조명 색이 바뀐다 — 화나면 붉게, 진정하면 푸르게 */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-[box-shadow] duration-700 ${MOOD_GLOW[mood]}`}
      />

      {/* 손님 */}
      <div className="animate-enter absolute inset-x-0 bottom-0 flex h-[92%] justify-center">
        <div
          className={`relative h-full aspect-[3/4] origin-bottom ${speaking ? "animate-speak" : "animate-breathe"}`}
        >
          {/* 음량에 맞춰 머리 쪽을 살짝 끄덕인다 — 얼굴 높이를 축으로 돌려 몸은 거의 움직이지 않는다 */}
          <div
            className="absolute inset-0 origin-[50%_38%] transition-transform duration-100 ease-out"
            style={
              lipSync.level > 0
                ? {
                    transform: `translateY(${(-lipSync.level * 0.5).toFixed(2)}%) rotate(${(lipSync.level * 0.6).toFixed(2)}deg)`,
                  }
                : undefined
            }
          >
            {portraitMissing ? (
              <Silhouette mood={mood} />
            ) : (
              <>
                {MOODS.filter((m) => !missing[m]).map((m) => (
                  <img
                    key={m}
                    src={portraitUrl(cardId, m)}
                    alt={m === mood ? `${roleName} — ${MOOD_LABEL[m]}` : ""}
                    aria-hidden={m === mood ? undefined : true}
                    onError={() => setMissing((prev) => ({ ...prev, [m]: true }))}
                    className={`${PORTRAIT_CLASS} transition-opacity duration-700 ${m === mood ? "opacity-100" : "opacity-0"}`}
                  />
                ))}
                {/* 지금 표정의 입 벌린·눈 감은 이미지를 위에 겹쳐 두고 켰다 껐다 한다 */}
                {VARIANTS.filter((v) => !missing[`${mood}-${v}`]).map((v) => (
                  <img
                    key={`${mood}-${v}`}
                    src={portraitUrl(cardId, mood, v)}
                    alt=""
                    aria-hidden="true"
                    data-testid={`portrait-${v}`}
                    onError={() =>
                      setMissing((prev) => ({ ...prev, [`${mood}-${v}`]: true }))
                    }
                    className={`${PORTRAIT_CLASS} transition-opacity duration-75 ${variantShown[v] ? "opacity-100" : "opacity-0"}`}
                  />
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 진상 게이지 — 손님이 얼마나 화가 나 있는지 */}
      <TemperGauge mood={mood} />

      {/* 이름표 · 감정 */}
      <div className="absolute left-3 top-3 flex items-center gap-2">
        <span className="rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white backdrop-blur">
          {roleName}
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium backdrop-blur ${MOOD_BADGE[mood]}`}
          data-testid="complainant-mood"
        >
          {MOOD_LABEL[mood]}
        </span>
      </div>

      {children}
    </div>
  );
}

const MOOD_GLOW: Record<ComplainantMood, string> = {
  annoyed: "shadow-[inset_0_0_80px_rgba(245,158,11,0.25)]",
  angry: "shadow-[inset_0_0_120px_rgba(220,38,38,0.45)]",
  confused: "shadow-[inset_0_0_80px_rgba(139,92,246,0.25)]",
  softening: "shadow-[inset_0_0_80px_rgba(14,165,233,0.2)]",
  calm: "shadow-[inset_0_0_80px_rgba(16,185,129,0.25)]",
};

/** 감정 → 화난 정도(0~4). 게이지 칸 수다. */
export const TEMPER_LEVEL: Record<ComplainantMood, number> = {
  calm: 0,
  softening: 1,
  confused: 2,
  annoyed: 3,
  angry: 4,
};

function TemperGauge({ mood }: { mood: ComplainantMood }) {
  const level = TEMPER_LEVEL[mood];
  const colors = ["bg-emerald-400", "bg-lime-400", "bg-amber-400", "bg-orange-500", "bg-red-600"];
  return (
    <div
      className="absolute right-3 top-3 rounded-full bg-black/55 px-3 py-1.5 backdrop-blur"
      role="meter"
      aria-label="손님 화난 정도"
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={level}
      data-testid="temper-gauge"
    >
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold text-white/80">진상 게이지</span>
        <div className="flex gap-0.5">
          {colors.map((color, i) => (
            <span
              key={color}
              className={`h-2.5 w-3.5 rounded-sm transition-colors duration-500 first:rounded-l-full last:rounded-r-full ${i < level || (level === 0 && i === 0) ? color : "bg-white/15"} ${level === 4 && i < level ? "animate-pulse" : ""}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

const MOOD_BADGE: Record<ComplainantMood, string> = {
  annoyed: "bg-amber-500/80 text-amber-50",
  angry: "bg-red-600/80 text-red-50",
  confused: "bg-violet-500/80 text-violet-50",
  softening: "bg-sky-500/80 text-sky-50",
  calm: "bg-emerald-500/80 text-emerald-50",
};

/** 이미지가 없을 때 쓰는 실루엣 — 표정 대신 색으로 감정을 보여준다. */
function Silhouette({ mood }: { mood: ComplainantMood }) {
  const fill: Record<ComplainantMood, string> = {
    annoyed: "#b45309",
    angry: "#b91c1c",
    confused: "#6d28d9",
    softening: "#0369a1",
    calm: "#047857",
  };
  return (
    <svg
      viewBox="0 0 300 400"
      aria-hidden="true"
      className="absolute inset-0 size-full transition-colors duration-700"
    >
      <circle cx="150" cy="120" r="70" fill={fill[mood]} opacity="0.85" />
      <path
        d="M30 400 C40 270 90 215 150 215 C210 215 260 270 270 400 Z"
        fill={fill[mood]}
        opacity="0.85"
      />
    </svg>
  );
}
