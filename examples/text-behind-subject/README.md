# Text-Behind-Subject effect (Remotion + local background removal)

Recreates the trending kinetic-caption look where big bold words appear **behind
the speaker** — the person occludes the text while it still floats in front of
the room. Everything runs **locally**: no uploads, no per-second credits.

![The effect: a subject silhouette in front, caption word behind it](./preview.png)

## How it works

The trick is layering, not per-frame masking inside Remotion:

```
back ┌───────────────────────────────┐
     │ 1. background — original video │
     │ 2. caption   — animated words  │  ← occluded by the person
front│ 3. subject   — SAME video,     │
     │    background removed (alpha)  │  ← composited on top
     └───────────────────────────────┘
```

Layer 3 is the person cut out onto transparency. Because it sits on top, the
words in layer 2 are hidden wherever the person is, but still show against the
room. That occlusion *is* the effect.

## Pipeline

### 1. Remove the background locally → transparent video (`matte.py`)

On-device matting with [`rembg`](https://github.com/danielgatis/rembg) (ONNX).
No uploads, no credits.

```bash
pip install "rembg[cpu]"        # first time only (also needs ffmpeg on PATH)

# person video -> transparent WebM with a real alpha channel
python3 matte.py input.mp4 --out remotion/public/subject_alpha.webm

# options: --model u2net_human_seg (default, people) | u2net | isnet-general-use
#          | birefnet-general (highest quality)
#          --png-seq  emit an RGBA PNG sequence instead (for After Effects)
```

> On first run rembg downloads its model from GitHub Releases. If you're behind a
> restrictive network/proxy that blocks that host, pre-fetch the `.onnx` into
> `~/.u2net/` once from a machine that can reach it.

Also copy your original clip in as the background:

```bash
cp input.mp4 remotion/public/input.mp4
```

### 2. Composite + animate in Remotion

```bash
cd remotion
npm install
npm run dev        # Remotion Studio — live preview + tweak captions
npm run render     # -> out/video.mp4
```

Edit the caption track (text, timings, gradient colors) in
[`remotion/src/Root.tsx`](./remotion/src/Root.tsx). Timings are in seconds; you
can generate them from a transcript (native captions or Whisper) instead of by
hand.

## Two gotchas this example already solves

Both are baked into `TextBehindSubject.tsx` — worth knowing if you adapt it:

1. **`<OffthreadVideo transparent />`** — without the `transparent` prop,
   OffthreadVideo flattens the alpha channel onto black and you get a black box
   instead of a cut-out.
2. **Each video needs its own `<AbsoluteFill>` wrapper.** Two bare
   `<OffthreadVideo>` siblings don't composite alpha over each other — the
   transparent layer silently disappears. Wrapping each in its own
   `<AbsoluteFill>` gives them independent stacking contexts and fixes it.

## Files

| Path | What |
|---|---|
| `matte.py` | Local video background remover (rembg → transparent WebM / PNG seq) |
| `remotion/src/TextBehindSubject.tsx` | The effect: 3-layer composite + per-word pop-in captions |
| `remotion/src/Root.tsx` | Composition registration + editable caption track |
| `remotion/public/` | Drop `input.mp4` and `subject_alpha.webm` here |

## Shooting tips (for the cleanest cut-out)

- Good contrast between subject and background; even lighting.
- Hair and motion blur are where matting struggles — a hard green screen +
  `--model u2net` keys cleaner than generic matting if you have one.
- Keep the original; always export the alpha as a **new** file.
