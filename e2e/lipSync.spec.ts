import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  LIP_SYNC,
  isMouthOpen,
  levelFromRms,
  nextBlinkDelay,
  rmsOf,
  smoothLevel,
} from "../app/trainingSession/lipSync";
import { installFakeBackend } from "./fakeBackend";
import { speechLikeWavBase64 } from "./storedResponses";

/** 손님 립싱크·눈 깜빡임(frontend#22). */

test.describe("음량 → 입 벌림 변환", () => {
  test("무음은 0, 잡음 문턱 아래도 0, 큰 소리는 1로 막힌다", () => {
    expect(rmsOf(new Uint8Array(512).fill(128))).toBe(0);
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(LIP_SYNC.noiseFloor * 0.9)).toBe(0);
    expect(levelFromRms(LIP_SYNC.fullAt)).toBe(1);
    expect(levelFromRms(0.9)).toBe(1);
    const middle = levelFromRms((LIP_SYNC.noiseFloor + LIP_SYNC.fullAt) / 2);
    expect(middle).toBeCloseTo(0.5, 5);
  });

  test("RMS는 파형 진폭을 따른다", () => {
    // 진폭 ±64(0.5)인 사각파 → RMS 0.5
    const square = Uint8Array.from({ length: 512 }, (_, i) => (i % 2 ? 192 : 64));
    expect(rmsOf(square)).toBeCloseTo(0.5, 5);
  });

  test("열 때는 빨리, 닫을 때는 천천히 따라간다", () => {
    const opening = smoothLevel(0, 1);
    const closing = 1 - smoothLevel(1, 0);
    expect(opening).toBeGreaterThan(closing);
    expect(smoothLevel(0.4, 0.4)).toBe(0.4);
  });

  test("문턱값 둘로 열고 닫아 경계에서 떨지 않는다", () => {
    const between = (LIP_SYNC.openAbove + LIP_SYNC.closeBelow) / 2;
    expect(isMouthOpen(between, false)).toBe(false);
    expect(isMouthOpen(between, true)).toBe(true);
    expect(isMouthOpen(LIP_SYNC.openAbove + 0.01, false)).toBe(true);
    expect(isMouthOpen(LIP_SYNC.closeBelow - 0.01, true)).toBe(false);
  });

  test("소리 · 쉼을 되풀이하면 입이 열렸다 닫혔다 한다", () => {
    let level = 0;
    let open = false;
    const states: boolean[] = [];
    // 60fps로 0.25초 소리(RMS 0.2), 0.15초 쉼을 세 번
    for (let cycle = 0; cycle < 3; cycle++) {
      for (let f = 0; f < 24; f++) {
        const rms = f < 15 ? 0.2 : 0;
        level = smoothLevel(level, levelFromRms(rms));
        open = isMouthOpen(level, open);
        states.push(open);
      }
    }
    const toggles = states.filter((s, i) => i > 0 && s !== states[i - 1]).length;
    expect(toggles).toBeGreaterThanOrEqual(5);
    expect(states.at(-1)).toBe(false);
  });

  test("깜빡임 간격은 2.5~6초", () => {
    expect(nextBlinkDelay(0)).toBe(2500);
    expect(nextBlinkDelay(1)).toBe(6000);
  });
});

const PUBLIC = fileURLToPath(new URL("../public/characters/1/", import.meta.url));

/** 입 벌린·눈 감은 이미지 대신 같은 카드의 기본 표정 이미지를 내준다(파일 존재만 흉내 낸다). */
async function serveVariantImages(page: Page) {
  await page.route(/\/characters\/1\/(\w+)-(open|blink)\.webp$/, (route) => {
    const mood = /\/(\w+)-(?:open|blink)\.webp$/.exec(route.request().url())![1];
    return route.fulfill({
      contentType: "image/webp",
      body: readFileSync(`${PUBLIC}${mood}.webp`),
    });
  });
}

/** 무대의 입·눈 상태가 바뀔 때마다 기록한다. */
async function recordStage(page: Page) {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __stageLog: string[] }).__stageLog = log;
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        log.push(`${r.attributeName}=${el.getAttribute(r.attributeName!)}`);
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-mouth", "data-blink"],
    });
  });
}

const stageLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { __stageLog: string[] }).__stageLog);

async function startOpeningLine(page: Page) {
  await installFakeBackend(page, { complainantAudio: speechLikeWavBase64 });
  await page.goto("/login");
  await page.getByLabel("아이디").fill("trainee01");
  await page.getByLabel("비밀번호").fill("e2e-password");
  await page.getByRole("button", { name: "로그인" }).click();
  await page.getByRole("link", { name: /영수증 없는 도시락 환불/ }).click();
  await page.getByRole("button", { name: "훈련 시작" }).click();
  await page.getByRole("button", { name: /응대 시작/ }).click();
}

test("손님이 말하는 동안 소리에 입이 열리고 쉼에 닫히며, 말이 끝나면 닫힌 입으로 돌아온다", async ({
  page,
}) => {
  await serveVariantImages(page);
  await recordStage(page);
  await startOpeningLine(page);

  const stage = page.locator("[data-mouth]");
  await expect(stage).toHaveAttribute("data-mouth", "open", { timeout: 5_000 });
  await expect(page.getByTestId("portrait-open")).toHaveClass(/opacity-100/);
  // 첫 마디(2초)가 끝나면 입이 닫히고 말하기 버튼이 돌아온다.
  await expect(page.getByRole("button", { name: /말하기 시작/ })).toBeEnabled({
    timeout: 10_000,
  });
  await expect(stage).toHaveAttribute("data-mouth", "closed");
  await expect(page.getByTestId("portrait-open")).toHaveClass(/opacity-0/);

  const mouth = (await stageLog(page)).filter((e) => e.startsWith("data-mouth"));
  // 0.4초마다 소리·쉼이 바뀌는 2초 음성 — 적어도 두 번은 열렸다 닫혔다.
  expect(mouth.filter((e) => e === "data-mouth=open").length).toBeGreaterThanOrEqual(2);

  // 말하지 않을 때는 몇 초 안에 한 번은 눈을 깜빡인다.
  await expect
    .poll(async () => (await stageLog(page)).includes("data-blink=closed"), {
      timeout: 8_000,
    })
    .toBe(true);
});

test("입 벌린·눈 감은 이미지가 없는 카드도 기본 표정으로 깨지지 않고 보인다", async ({
  page,
}) => {
  await startOpeningLine(page);
  await expect(page.locator("[data-mouth]")).toHaveAttribute("data-mouth", "open", {
    timeout: 5_000,
  });
  await expect(page.getByRole("img", { name: /손님 — / })).toBeVisible();
  await expect(page.getByTestId("portrait-open")).toHaveCount(0);
  await expect(page.getByTestId("portrait-blink")).toHaveCount(0);
});

test("움직임 줄이기 설정이면 입 움직임과 깜빡임을 멈춘다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await serveVariantImages(page);
  await recordStage(page);
  await startOpeningLine(page);
  await expect(page.getByRole("button", { name: /말하기 시작/ })).toBeEnabled({
    timeout: 10_000,
  });
  await page.waitForTimeout(6_500);
  const log = await stageLog(page);
  expect(log).not.toContain("data-mouth=open");
  expect(log).not.toContain("data-blink=closed");
});
