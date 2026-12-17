# 손님 캐릭터 이미지 생성 가이드

훈련 화면의 손님 이미지는 로컬 AI(SDXL)로 미리 만들어 `public/`에 둔다. 서비스가 돌 때는 이미지를 만들지 않는다.
실존 인물이 아닌 가상 인물이다.

| 이미지 | 위치 | 장 수 | 관련 이슈 |
|---|---|---|---|
| 표정 5종 (짜증·분노·어리둥절·누그러짐·진정) | `public/characters/<카드>/<mood>.webp` | 카드당 5 | — |
| 입 벌린 표정 (립싱크) | `public/characters/<카드>/<mood>-open.webp` | 카드당 5 | #22 |
| 눈 감은 표정 (깜빡임) | `public/characters/<카드>/<mood>-blink.webp` | 카드당 5 | #22 |
| 매장 배경 | `public/scenes/<카드>.webp` | 카드당 1 | — |

`<mood>`는 `annoyed` `angry` `confused` `softening` `calm` 중 하나다.
입 벌린·눈 감은 이미지가 없으면 화면은 기본 표정만 쓴다. 이미지가 없어도 화면은 깨지지 않는다.

**지금 남은 일**

- 카드2 표정 5종 재생성 (#23)
- 입 벌린·눈 감은 이미지 20장 (#22)
- 립싱크 녹화 (#22)

순서대로 하려면 아래 [작업 1](#작업-1--카드2-초상-재생성-23)부터 [작업 3](#작업-3--화면-확인과-녹화)까지 따라 한다.

---

## 0. 준비물

| 항목 | 최소 | 비고 |
|---|---|---|
| GPU | NVIDIA, VRAM 6GB | 8GB 이상이면 빠르다. 6GB 이하면 [저사양 모드](#vram이-모자라다는-오류-cuda-out-of-memory)를 켠다 |
| RAM | 16GB | 모델 일부를 CPU 메모리에 올려 둔다 |
| 디스크 | 15GB 여유 | 모델 약 7GB, PyTorch 약 3GB |
| Python | 3.10 ~ 3.12 | `python --version`으로 확인 |
| 네트워크 | 처음 한 번 | 모델을 받을 때만 필요하다. 이후로는 오프라인으로 돈다 |

> **생성 중에는 `추론 서비스`(llama.cpp)와 `음성 서비스`를 꺼 둔다.** 둘 다 GPU 메모리를 잡고 있다.
> `nvidia-smi`로 다른 프로세스가 VRAM을 쓰고 있지 않은지 확인한다.

## 1. 가상환경 만들기 (한 번만)

PowerShell을 열고 frontend 저장소 루트에서 실행한다.

```powershell
cd scripts/characters
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

PyTorch는 CUDA 판을 따로 받는다. 일반 `pip install torch`는 CPU 판이라 생성이 수십 배 느리다.

```powershell
pip install torch --index-url https://download.pytorch.org/whl/cu124
pip install diffusers transformers accelerate safetensors pillow huggingface_hub
```

GPU가 잡히는지 확인한다. `True`와 GPU 이름이 나와야 한다.

```powershell
python -c "import torch; print(torch.cuda.is_available(), torch.cuda.get_device_name(0))"
```

`False`가 나오면 NVIDIA 드라이버를 최신으로 올린 뒤 다시 확인한다.
드라이버를 올린 뒤에도 `False`면 `cu124` 대신 `cu121`로 torch를 다시 설치한다.

`Activate.ps1`이 "스크립트를 실행할 수 없다"며 막히면 다음 명령을 한 번 실행한다.

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## 2. 모델 받기 (한 번만, 약 7GB)

다음 두 모델을 쓴다.

- SDXL base 1.0: fp16 가중치만 받는다.
- 흐림을 고친 VAE.

`scripts/characters/hf/`에 받는다. 이 폴더는 git에 올라가지 않는다.

```powershell
python -c "from huggingface_hub import snapshot_download as d; d('stabilityai/stable-diffusion-xl-base-1.0', cache_dir='hf', allow_patterns=['model_index.json','scheduler/*','tokenizer/*','tokenizer_2/*','text_encoder/config.json','text_encoder/model.fp16.safetensors','text_encoder_2/config.json','text_encoder_2/model.fp16.safetensors','unet/config.json','unet/diffusion_pytorch_model.fp16.safetensors','vae/config.json']); d('madebyollin/sdxl-vae-fp16-fix', cache_dir='hf', allow_patterns=['config.json','diffusion_pytorch_model.safetensors'])"
```

모델을 다른 곳에 두었다면 그 폴더를 환경변수로 알려 준다.

```powershell
$env:JINSANGSTOP_IMAGEGEN_HF = "D:\models\hf"
```

모델 라이선스는 SDXL의 CreativeML Open RAIL++-M이다. 상업적 이용은 가능하지만, 실존 인물을 흉내 내거나 해로운 용도로 쓰는 것은 금지된다.

---

## 작업 1 — 카드2 초상 재생성 (#23)

카드2 손님이 32세 회사원에서 40대 후반 여성으로 바뀌었다(backend V12). 인물 프롬프트는 이미 고쳐 두었다(PR #29, `prompts.json`의 `cards.2.person`).

```powershell
git switch "feat/#23"
cd scripts/characters
.\.venv\Scripts\Activate.ps1
```

### 1-1. 후보 뽑기

기본 표정(짜증)으로 시드별 후보를 만든다. 결과는 `out/candidates/2/<시드>.png`에 저장된다.

```powershell
python generate.py candidates --card 2 --seeds 11 22 33 44 55 66
```

한 장에 1~2분 걸린다(RTX 4050 기준, 저사양 모드면 3~4배).

후보 중 다음 조건을 모두 갖춘 한 장을 고른다.

- 40대 후반으로 보인다.
- 정면을 보고, 얼굴이 화면 위쪽 가운데에 있다.
- 손가락이나 얼굴이 뭉개지지 않았다.

마음에 드는 후보가 없으면 시드를 바꿔 다시 뽑는다(`--seeds 77 88 99`).
인물 느낌 자체를 바꾸고 싶으면 `prompts.json`의 `cards.2.person`을 고친다.

### 1-2. 표정 5종 만들기

고른 시드로 표정 5종을 만든다. 결과는 `public/characters/2/*.webp`에 저장되고 기존 파일을 덮어쓴다.

```powershell
python generate.py moods --card 2 --seed 33
```

다섯 장을 열어 같은 사람으로 보이는지 확인한다. 특정 표정만 이상하면 그 표정만 다시 만든다.

```powershell
python generate.py moods --card 2 --seed 33 --only angry confused
```

다시 만들어도 얼굴이 많이 달라지면 `prompts.json`에서 그 표정의 `strength`를 0.05씩 낮춘다. 낮출수록 원래 얼굴에 가깝게 남고, 그만큼 표정 변화는 작아진다.

### 1-3. 커밋

화면에서 확인하는 방법은 [작업 3](#작업-3--화면-확인과-녹화)에 있다.

```powershell
cd ../..
git add public/characters/2
git commit -m "[Design/#23] Design: 카드2 손님 표정 5종을 40대 후반 여성으로 재생성"
git push
```

PR #29에 훈련 화면 캡처를 붙이고, 연관 Issue를 `closes #23`으로 바꾼다.

---

## 작업 2 — 입 벌린·눈 감은 이미지 (#22)

각 표정 이미지에서 **입이나 눈 영역만** 다시 그린다(인페인팅). 영역 밖은 원본 픽셀을 그대로 쓰므로 얼굴은 바뀌지 않는다.
영역은 `regions.json`에 768×1024 이미지 기준 `[x, y, w, h]`로 적는다.

```powershell
git switch "feat/#22"
cd scripts/characters
.\.venv\Scripts\Activate.ps1
```

### 2-1. 영역 확인 (GPU 불필요, 몇 초)

영역을 표정 이미지 위에 그려 `out/parts/<카드>/<mood>-regions.png`로 저장한다. 빨간 타원이 입, 하늘색 타원이 눈이다.

```powershell
python generate.py parts --card 1 --preview
```

카드1은 이미 맞춰 두었다. 타원이 다음처럼 들어오면 된다.

- 입 타원은 입술 전체와 턱 위쪽을 넉넉히 덮는다.
- 눈 타원은 두 눈과 눈썹 아래를 덮는다.

어긋나면 `regions.json`의 숫자를 고치고 다시 미리 본다. 표정마다 얼굴 위치가 다르면 그 표정만 따로 적는다.

```json
"1": {
  "mouth": [335, 335, 130, 85],
  "eyes": [300, 220, 200, 70],
  "moods": { "angry": { "mouth": [330, 340, 140, 90] } }
}
```

### 2-2. 만들기

표정 5종마다 입 벌린 이미지와 눈 감은 이미지를 한 장씩, 모두 10장 만든다. 결과는 `public/characters/1/<mood>-open.webp`와 `<mood>-blink.webp`이다.

```powershell
python generate.py parts --card 1
```

만든 이미지를 기본 표정과 번갈아 보며 다음을 확인한다.

- 입이나 눈 말고 다른 곳이 바뀌지 않았다.
- 경계에 얼룩이나 이음매가 없다.
- 입 벌린 이미지가 "말하는 중"처럼 보인다. 소리 지르는 입이나 웃는 입이면 안 된다.

마음에 안 드는 표정만 다시 만든다.

```powershell
python generate.py parts --card 1 --only angry
```

결과를 조정하려면 `generate.py` 위쪽의 `PARTS`를 고친다.

| 증상 | 고칠 곳 |
|---|---|
| 입이 너무 크게 벌어진다, 이가 너무 많이 보인다 | `PARTS.open.strength`를 낮춘다(0.82 → 0.7). `prompt`에서 `showing upper teeth`를 뺀다 |
| 입이 거의 안 바뀐다 | `PARTS.open.strength`를 올린다(최대 0.95) |
| 눈이 덜 감긴다 | `PARTS.blink.strength`를 올린다 |
| 경계가 보인다 | `regions.json`의 영역을 조금 키운다. 마스크 가장자리는 흐리게 처리되므로 크게 잡아도 괜찮다 |

### 2-3. 카드2

[작업 1](#작업-1--카드2-초상-재생성-23)에서 새 초상을 만든 뒤에 한다. #29를 먼저 main에 병합하고, 이 브랜치를 main 위로 올린다.

```powershell
git fetch; git rebase origin/main
python generate.py parts --card 2 --preview
```

미리 보기를 보고 `regions.json`의 `"2"`에 `mouth`와 `eyes`를 채운다. 그다음 이미지를 만든다.

```powershell
python generate.py parts --card 2
```

### 2-4. 커밋

```powershell
cd ../..
git add public/characters scripts/characters/regions.json
git commit -m "[Feat/#22] Feat: 손님 입 벌린·눈 감은 표정 이미지 추가"
git push
```

---

## 작업 3 — 화면 확인과 녹화

### 표정 이미지만 확인할 때 (목업 모드)

백엔드 없이 볼 수 있다.

```powershell
$env:VITE_USE_MOCK_API = "true"; npm run dev
```

카드를 골라 훈련을 시작하면 손님 표정과 눈 깜빡임을 볼 수 있다.
목업 모드는 손님 음성이 없어서 **입은 움직이지 않는다.**

### 립싱크까지 확인할 때

실제 손님 음성이 필요하다.

1. 백엔드, 음성 서비스, 추론 서비스를 띄운다. 이미지 생성이 끝났으면 다시 켠다.
2. 화면을 띄운다: `npm run dev`
3. 훈련을 시작하고 「응대 시작」을 누른다.

다음을 확인한다.

- 손님이 말할 때 소리에 맞춰 입이 열리고, 문장 사이 쉼에서는 닫힌다.
- 말이 끝나면 닫힌 입으로 돌아온다.
- 손님 목소리가 끊기지 않고 들린다.
- 말하지 않을 때는 몇 초마다 눈을 깜빡인다.
- Windows 설정 > 접근성 > 시각 효과 > "애니메이션 효과"를 끄면 입과 눈이 움직이지 않는다.

### 녹화

#22를 닫으려면 녹화가 필요하다.

- `Win + Alt + R`(Xbox Game Bar)이나 캡처 도구의 녹화로 손님이 두세 문장 말하는 장면을 소리와 함께 10초쯤 녹화한다.
- mp4를 PR #30 본문에 끌어다 놓는다(10MB 이하). 파일이 크면 gif로 바꾸거나 길이를 줄인다.
- 연관 Issue를 `closes #22`로 바꾼다.

---

## 문제 해결

### VRAM이 모자라다는 오류 (`CUDA out of memory`)

1. `nvidia-smi`로 VRAM을 쓰는 다른 프로그램(llama-server, 음성 서비스, 게임, 브라우저 하드웨어 가속)이 있는지 보고 끈다.
2. 그래도 모자라면 저사양 모드를 켠다. 층 단위로 GPU에 올려 느리지만(3~4배) 6GB에서도 돈다.

   ```powershell
   $env:JINSANGSTOP_IMAGEGEN_LOWVRAM = "1"
   ```

### 그 밖의 오류

| 증상 | 원인과 해결 |
|---|---|
| `... 가 ... 에 없다 — README.md 의 '모델 받기'` | 모델 폴더를 못 찾았다. [모델 받기](#2-모델-받기-한-번만-약-7gb)를 했는지, `JINSANGSTOP_IMAGEGEN_HF`가 맞는지 확인한다 |
| `ModuleNotFoundError: torch` | 가상환경이 켜지지 않았다. `.\.venv\Scripts\Activate.ps1` |
| 생성이 한 장에 10분 넘게 걸린다 | CPU 판 torch가 깔렸다. [1번](#1-가상환경-만들기-한-번만)의 확인 명령이 `False`라면 CUDA 판으로 다시 설치한다 |
| `regions.json 에 card=2 의 mouth 영역이 없다` | [2-3](#2-3-카드2)대로 카드2 영역을 먼저 채운다 |
| 화면에서 입 벌린 이미지가 안 보인다 | 파일 이름이 `<mood>-open.webp`인지 확인한다. 브라우저 개발자 도구 Network 탭에서 404가 아닌지 본다 |
| 입이 바뀔 때 얼굴 전체가 번쩍인다 | 표정 이미지를 다시 만든 뒤 입·눈 이미지를 다시 만들지 않았다. 표정 이미지를 바꾸면 그 표정의 `parts`도 다시 만든다 |

## 명령 요약

| 명령 | 하는 일 | 결과 |
|---|---|---|
| `generate.py candidates --card N --seeds ...` | 기본 표정 후보 | `out/candidates/N/<시드>.png` |
| `generate.py moods --card N --seed S [--only ...]` | 고른 후보로 표정 5종 | `public/characters/N/<mood>.webp` |
| `generate.py parts --card N --preview` | 입·눈 영역 확인(GPU 불필요) | `out/parts/N/<mood>-regions.png` |
| `generate.py parts --card N [--only ...]` | 입 벌린·눈 감은 이미지 | `public/characters/N/<mood>-open.webp`, `-blink.webp` |
| `generate.py backdrops` | 카드별 매장 배경 | `public/scenes/N.webp` |

| 환경변수 | 뜻 |
|---|---|
| `JINSANGSTOP_IMAGEGEN_HF` | 모델 폴더. 기본은 `scripts/characters/hf` |
| `JINSANGSTOP_IMAGEGEN_LOWVRAM=1` | VRAM 6GB 이하용 저사양 모드 |
