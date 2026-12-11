import type { SceneSummary } from "./types";

/**
 * 장면 진행 — 장면 1 → 2 → 3. 넘긴 장면은 체크, 지금 장면은 강조.
 */
export function SceneTrack({
  scenes,
  currentScene,
  calmed,
}: {
  scenes: SceneSummary[];
  currentScene: number;
  /** 마지막 장면까지 통과했는가. */
  calmed: boolean;
}) {
  if (scenes.length === 0) {
    return null;
  }
  return (
    <ol className="flex items-center gap-1.5 sm:gap-2" aria-label="장면 진행">
      {scenes.map((scene, index) => {
        const done = calmed || scene.order < currentScene;
        const active = !calmed && scene.order === currentScene;
        return (
          <li
            key={scene.order}
            className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2"
            aria-current={active ? "step" : undefined}
            data-scene-state={done ? "done" : active ? "active" : "upcoming"}
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors duration-500 ${
                done
                  ? "bg-emerald-500 text-white"
                  : active
                    ? "bg-gray-900 text-white ring-4 ring-gray-900/15 dark:bg-white dark:text-gray-900 dark:ring-white/20"
                    : "bg-gray-200 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
              }`}
            >
              {done ? "✓" : scene.order}
            </span>
            <span
              className={`truncate text-xs sm:text-sm ${
                active
                  ? "font-semibold text-gray-900 dark:text-gray-50"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {scene.title}
            </span>
            {index < scenes.length - 1 && (
              <span
                aria-hidden="true"
                className={`hidden h-0.5 flex-1 rounded sm:block ${done ? "bg-emerald-400" : "bg-gray-200 dark:bg-gray-800"}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
