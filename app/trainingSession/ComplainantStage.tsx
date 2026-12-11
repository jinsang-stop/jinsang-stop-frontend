import { useEffect, useState } from "react";

import { MOOD_LABEL, backdropUrl, portraitUrl } from "./characterAssets";
import type { ComplainantMood } from "./types";

const MOODS: ComplainantMood[] = [
  "annoyed",
  "angry",
  "confused",
  "softening",
  "calm",
];

/**
 * 훈련 무대 — 매장 배경 위에 손님이 서 있다.
 * 표정이 바뀌면 이미지가 부드럽게 겹쳐 바뀌고, 말하는 동안은 살짝 들썩인다.
 * 이미지가 없으면 실루엣으로 대신 그린다.
 */
export function ComplainantStage({
  cardId,
  mood,
  speaking,
  roleName,
  children,
}: {
  cardId: number;
  mood: ComplainantMood;
  speaking: boolean;
  roleName: string;
  /** 무대 위에 겹쳐 띄울 것(말풍선 등). */
  children?: React.ReactNode;
}) {
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const [backdropMissing, setBackdropMissing] = useState(false);

  // 표정 이미지를 미리 받아 둬서 전환할 때 깜박이지 않게 한다.
  useEffect(() => {
    for (const m of MOODS) {
      const image = new Image();
      image.src = portraitUrl(cardId, m);
    }
  }, [cardId]);

  const portraitMissing = missing[mood] === true;

  return (
    <div
      className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-gradient-to-b from-slate-700 via-slate-800 to-slate-950 shadow-xl sm:aspect-[16/10]"
      data-mood={mood}
    >
      {!backdropMissing && (
        <img
          src={backdropUrl(cardId)}
          alt=""
          aria-hidden="true"
          onError={() => setBackdropMissing(true)}
          className="absolute inset-0 size-full scale-105 object-cover opacity-80 blur-[2px]"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />

      {/* 손님 */}
      <div className="animate-enter absolute inset-x-0 bottom-0 flex h-[92%] justify-center">
        <div
          className={`relative h-full aspect-[3/4] origin-bottom ${speaking ? "animate-speak" : "animate-breathe"}`}
        >
          {portraitMissing ? (
            <Silhouette mood={mood} />
          ) : (
            MOODS.filter((m) => !missing[m]).map((m) => (
              <img
                key={m}
                src={portraitUrl(cardId, m)}
                alt={m === mood ? `${roleName} — ${MOOD_LABEL[m]}` : ""}
                aria-hidden={m === mood ? undefined : true}
                onError={() => setMissing((prev) => ({ ...prev, [m]: true }))}
                className={`absolute inset-0 size-full rounded-t-[40%] object-cover object-top transition-opacity duration-700 [mask-image:linear-gradient(to_bottom,black_75%,transparent)] ${m === mood ? "opacity-100" : "opacity-0"}`}
              />
            ))
          )}
        </div>
      </div>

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
