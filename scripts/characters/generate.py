"""손님 캐릭터·배경 이미지 생성 — 로컬 SDXL(stabilityai/stable-diffusion-xl-base-1.0).

실존 인물이 아닌 가상 인물을 만든다. 서비스 실행 중에는 쓰지 않고, 미리 만든 이미지만 public/에 둔다.
생성 중에는 VRAM 8GB를 혼자 써야 하므로 추론 서비스·음성 서비스를 잠시 끈다.

준비(가상환경·모델 받기·VRAM)는 같은 폴더의 README.md 를 본다.

사용법 (README 대로 만든 가상환경의 파이썬으로):
  python generate.py candidates --card 1 --seeds 11 22 33 44   # 기본 표정(짜증) 후보 → out/candidates/1/<seed>.png
  python generate.py moods --card 1 --seed 22                  # 고른 후보로 표정 5종 → public/characters/1/<mood>.webp
  python generate.py backdrops                                 # 카드별 배경 → public/scenes/<card>.webp
  python generate.py parts --card 1 --preview                  # regions.json 의 입·눈 영역을 표정 5종 위에 그려 out/parts/ 에 저장(확인용)
  python generate.py parts --card 1                            # 표정마다 입 벌린·눈 감은 이미지 → public/characters/1/<mood>-open.webp, <mood>-blink.webp
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import torch
from diffusers import (
    AutoencoderKL,
    StableDiffusionXLImg2ImgPipeline,
    StableDiffusionXLInpaintPipeline,
    StableDiffusionXLPipeline,
)
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
FRONTEND = HERE.parent.parent
PROMPTS = json.loads((HERE / "prompts.json").read_text(encoding="utf-8"))
REGIONS = json.loads((HERE / "regions.json").read_text(encoding="utf-8"))
_LEGACY_HF = Path(r"C:\Users\user\Desktop\jinsang-stop-voice\tools\imagegen\hf")
# 모델 폴더: 환경변수 > 예전 위치(처음 만든 PC) > 이 폴더의 hf/
HF_CACHE = Path(os.environ.get("JINSANGSTOP_IMAGEGEN_HF") or (_LEGACY_HF if _LEGACY_HF.exists() else HERE / "hf"))
# VRAM 6GB 이하면 1로 — 층 단위로 GPU에 올려 느리지만(3~4배) 메모리가 모자라지 않는다
LOW_VRAM = os.environ.get("JINSANGSTOP_IMAGEGEN_LOWVRAM") == "1"
OUT = HERE / "out"

PORTRAIT_SIZE = (832, 1216)  # SDXL이 잘 그리는 세로 해상도
BACKDROP_SIZE = (1344, 768)
STEPS = 34
GUIDANCE = 6.5


def local_snapshot(repo_id: str) -> Path:
    """필요한 파일만 받아 둔 로컬 스냅샷 폴더 — 저장소 전체가 없어도 쓴다(snapshot_download는 전체를 요구한다)."""
    snapshots = HF_CACHE / f"models--{repo_id.replace('/', '--')}" / "snapshots"
    found = sorted(p for p in snapshots.glob("*") if p.is_dir())
    if not found:
        raise SystemExit(f"{repo_id} 가 {HF_CACHE} 에 없다 — README.md 의 '모델 받기'를 먼저 한다")
    return found[-1]


def load_base(pipeline_class=StableDiffusionXLPipeline):
    base = local_snapshot("stabilityai/stable-diffusion-xl-base-1.0")
    vae_dir = local_snapshot("madebyollin/sdxl-vae-fp16-fix")
    vae = AutoencoderKL.from_pretrained(vae_dir, torch_dtype=torch.float16)
    pipe = pipeline_class.from_pretrained(
        base, vae=vae, torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
    # 8GB에서 안전하게 — 쓰는 부분만 GPU에 올린다. 6GB 이하는 층 단위로
    if LOW_VRAM:
        pipe.enable_sequential_cpu_offload()
    else:
        pipe.enable_model_cpu_offload()
    pipe.vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)
    return pipe


def person_prompt(card: str, mood: str) -> str:
    # CLIP은 앞 77토큰만 읽는다 — 표정을 맨 앞에, 화풍을 맨 뒤에 둔다(잘려도 표정은 남게)
    return f"{PROMPTS['moods'][mood]['expression']}, {PROMPTS['cards'][card]['person']}, {PROMPTS['style']}"


def to_portrait_webp(image: Image.Image, path: Path) -> None:
    """768×1024로 맞춰(가운데 위쪽 기준 크롭) webp로 저장한다."""
    path.parent.mkdir(parents=True, exist_ok=True)
    target_w, target_h = 768, 1024
    scale = max(target_w / image.width, target_h / image.height)
    resized = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    left = (resized.width - target_w) // 2
    top = max(0, (resized.height - target_h) // 4)
    resized.crop((left, top, left + target_w, top + target_h)).save(path, "WEBP", quality=84, method=6)


def candidates(card: str, seeds: list[int]) -> None:
    pipe = load_base()
    out_dir = OUT / "candidates" / card
    out_dir.mkdir(parents=True, exist_ok=True)
    for seed in seeds:
        image = pipe(
            prompt=person_prompt(card, "annoyed"),
            negative_prompt=PROMPTS["negative"],
            width=PORTRAIT_SIZE[0], height=PORTRAIT_SIZE[1],
            num_inference_steps=STEPS, guidance_scale=GUIDANCE,
            generator=torch.Generator("cpu").manual_seed(seed),
        ).images[0]
        image.save(out_dir / f"{seed}.png")
        print(f"candidate card={card} seed={seed} -> {out_dir / f'{seed}.png'}", flush=True)


def moods(card: str, seed: int, only: list[str] | None = None) -> None:
    base_image = Image.open(OUT / "candidates" / card / f"{seed}.png").convert("RGB")
    pipe = load_base(StableDiffusionXLImg2ImgPipeline)
    for mood, spec in PROMPTS["moods"].items():
        if only and mood not in only:
            continue
        target = FRONTEND / "public" / "characters" / card / f"{mood}.webp"
        if spec["strength"] <= 0:
            # 기본 표정은 고른 후보 그대로 쓴다
            to_portrait_webp(base_image, target)
        else:
            image = pipe(
                prompt=person_prompt(card, mood),
                negative_prompt=PROMPTS["negative"],
                image=base_image,
                strength=spec["strength"],
                num_inference_steps=STEPS, guidance_scale=GUIDANCE,
                generator=torch.Generator("cpu").manual_seed(seed),
            ).images[0]
            image.save(OUT / "candidates" / card / f"{seed}-{mood}.png")
            to_portrait_webp(image, target)
        print(f"mood card={card} mood={mood} -> {target}", flush=True)


def backdrops() -> None:
    pipe = load_base()
    for card, spec in PROMPTS["cards"].items():
        image = pipe(
            prompt=spec["backdrop"],
            negative_prompt=PROMPTS["negative"] + ", person, people, face",
            width=BACKDROP_SIZE[0], height=BACKDROP_SIZE[1],
            num_inference_steps=STEPS, guidance_scale=GUIDANCE,
            generator=torch.Generator("cpu").manual_seed(7),
        ).images[0]
        target = FRONTEND / "public" / "scenes" / f"{card}.webp"
        target.parent.mkdir(parents=True, exist_ok=True)
        image.resize((1280, 731), Image.LANCZOS).save(target, "WEBP", quality=80, method=6)
        print(f"backdrop card={card} -> {target}", flush=True)


# 립싱크·눈 깜빡임용 부분 이미지(frontend#22) — 표정 이미지에서 입·눈 영역만 인페인팅으로 바꿔
# 얼굴은 그대로 두고 입만 벌리거나 눈만 감게 한다. 화면은 닫힌/벌린 이미지를 음량에 맞춰 바꿔 보여 준다.
PARTS = {
    "open": {
        "region": "mouth",
        "prompt": "mouth open mid speech, talking, lips parted showing upper teeth",
        "strength": 0.82,
    },
    "blink": {
        "region": "eyes",
        "prompt": "eyes closed, blinking, relaxed eyelids",
        "strength": 0.78,
    },
}


def region_box(card: str, mood: str, region: str) -> tuple[int, int, int, int]:
    """regions.json 의 영역 [x, y, w, h](768×1024 기준). 표정별 값이 있으면 그것을, 없으면 카드 기본값을 쓴다."""
    spec = REGIONS.get(card) or {}
    box = (spec.get("moods", {}).get(mood) or {}).get(region) or spec.get(region)
    if not box:
        raise SystemExit(f"regions.json 에 card={card} 의 {region} 영역이 없다 — --preview 로 위치를 보고 채운다")
    return tuple(box)  # type: ignore[return-value]


def part_mask(size: tuple[int, int], box: tuple[int, int, int, int]) -> Image.Image:
    """영역을 타원으로 칠하고 가장자리를 흐려, 바꾼 부분과 원래 얼굴이 이음매 없이 섞이게 한다."""
    x, y, w, h = box
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).ellipse((x, y, x + w, y + h), fill=255)
    return mask.filter(ImageFilter.GaussianBlur(radius=max(4, min(w, h) // 8)))


def parts(card: str, preview: bool, only: list[str] | None = None) -> None:
    char_dir = FRONTEND / "public" / "characters" / card
    moods_to_do = [m for m in PROMPTS["moods"] if not only or m in only]
    if preview:
        out_dir = OUT / "parts" / card
        out_dir.mkdir(parents=True, exist_ok=True)
        for mood in moods_to_do:
            image = Image.open(char_dir / f"{mood}.webp").convert("RGB")
            draw = ImageDraw.Draw(image)
            for name, spec in PARTS.items():
                x, y, w, h = region_box(card, mood, spec["region"])
                draw.ellipse((x, y, x + w, y + h), outline="red" if name == "open" else "cyan", width=3)
            image.save(out_dir / f"{mood}-regions.png")
            print(f"preview card={card} mood={mood} -> {out_dir / f'{mood}-regions.png'}", flush=True)
        return
    pipe = load_base(StableDiffusionXLInpaintPipeline)
    for mood in moods_to_do:
        base_image = Image.open(char_dir / f"{mood}.webp").convert("RGB")
        for name, spec in PARTS.items():
            box = region_box(card, mood, spec["region"])
            image = pipe(
                prompt=f"{spec['prompt']}, {PROMPTS['moods'][mood]['expression']}, {PROMPTS['cards'][card]['person']}, {PROMPTS['style']}",
                negative_prompt=PROMPTS["negative"],
                image=base_image,
                mask_image=part_mask(base_image.size, box),
                width=base_image.width, height=base_image.height,
                strength=spec["strength"],
                num_inference_steps=STEPS, guidance_scale=GUIDANCE,
                generator=torch.Generator("cpu").manual_seed(7),
            ).images[0]
            # 마스크 밖은 원본 픽셀을 그대로 쓴다 — VAE를 거치며 생기는 미세한 색 차이로 전환 때 화면이 번쩍이지 않게
            image = Image.composite(image, base_image, part_mask(base_image.size, box))
            target = char_dir / f"{mood}-{name}.webp"
            image.save(target, "WEBP", quality=84, method=6)
            print(f"part card={card} mood={mood} part={name} -> {target}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    c = sub.add_parser("candidates")
    c.add_argument("--card", required=True)
    c.add_argument("--seeds", type=int, nargs="+", required=True)
    m = sub.add_parser("moods")
    m.add_argument("--card", required=True)
    m.add_argument("--seed", type=int, required=True)
    m.add_argument("--only", nargs="+", help="이 표정만 다시 만든다(예: angry confused)")
    sub.add_parser("backdrops")
    pa = sub.add_parser("parts")
    pa.add_argument("--card", required=True)
    pa.add_argument("--preview", action="store_true", help="생성하지 않고 영역만 그려 본다")
    pa.add_argument("--only", nargs="+", help="이 표정만 만든다(예: angry calm)")
    args = parser.parse_args()
    if args.command == "candidates":
        candidates(args.card, args.seeds)
    elif args.command == "moods":
        moods(args.card, args.seed, args.only)
    elif args.command == "parts":
        parts(args.card, args.preview, args.only)
    else:
        backdrops()


if __name__ == "__main__":
    main()
