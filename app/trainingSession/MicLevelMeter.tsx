import { useEffect, useRef } from "react";

import { QUIET_RMS, rmsToMeter } from "./micLevel";

/**
 * 마이크 파형 — 지금 들어오는 소리를 실시간으로 그린다.
 * 목소리가 잡히면 초록, 거의 무음이면 회색으로 그려 "마이크가 듣고 있는지"를 바로 보여준다.
 */
export function MicLevelMeter({
  analyser,
  className = "",
}: {
  analyser: AnalyserNode | null;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !analyser) {
      return;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;

    const draw = () => {
      frame = requestAnimationFrame(draw);
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
        canvas.width = width * ratio;
        canvas.height = height * ratio;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        sum += sample * sample;
      }
      const rms = Math.sqrt(sum / samples.length);
      const speaking = rms >= QUIET_RMS;

      // 세기 막대(왼쪽) — 로그 척도
      const meter = rmsToMeter(rms);
      context.fillStyle = speaking ? "#10b981" : "#9ca3af";
      context.fillRect(0, height * (1 - meter), 6, height * meter);

      // 파형 — 작은 소리도 보이게 키워서 그린다
      const gain = Math.min(8, 0.35 / Math.max(rms, 0.005));
      context.lineWidth = 2;
      context.strokeStyle = speaking ? "#10b981" : "#9ca3af";
      context.beginPath();
      const left = 14;
      const span = width - left;
      const step = Math.max(1, Math.floor(samples.length / span));
      for (let x = 0; x < span; x++) {
        const sample = samples[Math.min(samples.length - 1, x * step)] ?? 0;
        const y = height / 2 - sample * gain * (height / 2);
        if (x === 0) {
          context.moveTo(left + x, y);
        } else {
          context.lineTo(left + x, y);
        }
      }
      context.stroke();
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="mic-level-meter"
      className={`h-12 w-full ${className}`}
    />
  );
}
