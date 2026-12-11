/** 화면 공통 바깥 틀 — 제목과 본문 폭만 맞춘다. */
export function Page({
  title,
  description,
  wide = false,
  children,
}: {
  title: string;
  description?: string;
  /** 카드 목록처럼 격자를 펼치는 화면은 넓게 쓴다. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main
      className={`mx-auto w-full px-4 py-10 ${wide ? "max-w-5xl" : "max-w-3xl"}`}
    >
      <header className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-gray-600 dark:text-gray-400">{description}</p>
        )}
      </header>
      {children}
    </main>
  );
}
