import { Link, useRevalidator } from "react-router";

import type { Route } from "./+types/cards";
import { ErrorNotice } from "~/components/ErrorNotice";
import { Page } from "~/components/Page";
import { fetchOfficialCards } from "~/officialCard/api";
import { backdropUrl, portraitUrl } from "~/trainingSession/characterAssets";

export function meta(_: Route.MetaArgs) {
  return [{ title: "공식 카드 — 진상 멈춰" }];
}

/**
 * 브라우저에서 직접 Spring 백엔드를 부른다 — 프론트가 백엔드하고만 통신한다는
 * 모듈 경계를 네트워크 탭에서 그대로 확인할 수 있어야 한다.
 */
export async function clientLoader() {
  return { cards: await fetchOfficialCards() };
}

export function HydrateFallback() {
  return <Page title="공식 카드">불러오는 중…</Page>;
}

export default function Cards({ loaderData }: Route.ComponentProps) {
  const { cards } = loaderData;

  return (
    <Page
      title="오늘은 어떤 손님을 상대할까요?"
      description="상황을 하나 고르세요. 손님의 억지를 정중하지만 단호하게 멈추는 연습입니다."
      wide
    >
      {cards.length === 0 ? (
        <p className="text-gray-600 dark:text-gray-400">
          아직 제공되는 카드가 없습니다.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {cards.map((card) => (
            <li key={card.cardId}>
              <Link
                to={`/cards/${card.cardId}`}
                className="group block overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="relative h-44 overflow-hidden bg-gradient-to-b from-slate-700 to-slate-900">
                  <img
                    src={backdropUrl(card.cardId)}
                    alt=""
                    aria-hidden="true"
                    onError={(e) => (e.currentTarget.style.display = "none")}
                    className="absolute inset-0 size-full object-cover opacity-70 blur-[2px] brightness-75"
                  />
                  <img
                    src={portraitUrl(card.cardId, "annoyed")}
                    alt=""
                    aria-hidden="true"
                    onError={(e) => (e.currentTarget.style.display = "none")}
                    className="absolute inset-x-0 bottom-0 mx-auto h-[115%] object-cover object-top transition duration-500 [mask-image:radial-gradient(ellipse_48%_62%_at_50%_40%,black_60%,transparent_100%)] group-hover:scale-105"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
                    {card.complainantRoleName}
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-rose-600/90 px-2.5 py-1 text-xs font-semibold text-white">
                    최대 {card.hardTurnLimit}턴
                  </span>
                </div>
                <div className="p-5">
                  <h2 className="text-lg font-bold text-gray-900 group-hover:text-rose-600 dark:text-gray-50">
                    {card.name}
                  </h2>
                  <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                    {card.situation}
                  </p>
                  <p className="mt-4 text-sm font-semibold text-rose-600">
                    응대하러 가기 →
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const revalidator = useRevalidator();
  return (
    <Page title="공식 카드">
      <ErrorNotice error={error} onRetry={() => revalidator.revalidate()} />
    </Page>
  );
}
