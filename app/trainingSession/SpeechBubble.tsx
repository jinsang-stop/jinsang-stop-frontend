import { useEffect, useRef, useState } from "react";

import { withSubject } from "./josa";
import type { SpeechBubbleState } from "./useTrainingSession";

/**
 * 손님 말풍선 — 음성 길이에 맞춰 글자가 타자기처럼 나온다.
 * 화면 낭독기에는 처음부터 전체 문장을 읽힌다.
 */
export function SpeechBubble({
  bubble,
  roleName,
  waiting,
}: {
  bubble: SpeechBubbleState | null;
  roleName: string;
  /** 손님이 대답을 생각하는 중(응답 대기) — 점 세 개를 보여준다. */
  waiting: boolean;
}) {
  const [shown, setShown] = useState(0);
  // 음성 길이를 늦게 알게 되면 revealMs만 바뀐다 — 같은 말풍선을 다시 시작하지 않고 속도만 맞춘다.
  const revealMsRef = useRef(bubble?.revealMs ?? 0);
  revealMsRef.current = bubble?.revealMs ?? 0;

  useEffect(() => {
    if (!bubble) {
      return;
    }
    setShown(0);
    const total = bubble.text.length;
    const startedAt = performance.now();
    const timer = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const count = Math.min(
        total,
        Math.floor((elapsed / Math.max(1, revealMsRef.current)) * total),
      );
      setShown(count);
      if (count >= total) {
        clearInterval(timer);
      }
    }, 30);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubble?.id]);

  const visible = bubble?.complete ? (bubble?.text.length ?? 0) : shown;

  if (waiting) {
    return (
      <Frame roleName={roleName}>
        <span className="inline-flex gap-1" aria-label={`${withSubject(roleName)} 대답을 생각하는 중`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-2 animate-bounce rounded-full bg-white/70"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </span>
      </Frame>
    );
  }
  if (!bubble) {
    return null;
  }
  return (
    <Frame roleName={roleName}>
      <span className="sr-only">{bubble.text}</span>
      <span aria-hidden="true" data-testid="speech-bubble-text">
        {bubble.text.slice(0, visible)}
        {visible < bubble.text.length && (
          <span className="ml-0.5 inline-block h-5 w-0.5 animate-pulse bg-white/70 align-middle" />
        )}
      </span>
    </Frame>
  );
}

function Frame({
  roleName,
  children,
}: {
  roleName: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="animate-feedback absolute inset-x-3 bottom-3 rounded-2xl border border-white/15 bg-gray-950/80 p-4 pt-5 text-white shadow-2xl backdrop-blur-md sm:inset-x-8 sm:bottom-6 sm:p-5 sm:pt-6"
      aria-live="polite"
    >
      <p className="absolute -top-3 left-4 rounded-full bg-rose-600 px-3 py-0.5 text-xs font-bold text-white shadow sm:left-5">
        {roleName}
      </p>
      <p className="min-h-[1.75rem] text-lg leading-relaxed font-medium sm:text-xl">
        {children}
      </p>
    </div>
  );
}
