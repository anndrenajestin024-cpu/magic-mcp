#!/usr/bin/env python3
"""Local video background removal → transparent video.

Turns a normal video into a transparent-subject clip (alpha channel) entirely
on-device with rembg (ONNX). No uploads, no credits. Output carries a real
alpha channel: transparent WebM (VP9) for web/Remotion, or a PNG sequence for
After Effects / frame-accurate compositing.

Pipeline: ffmpeg → RGB frames → rembg matte (per frame) → RGBA PNGs → ffmpeg
encode (yuva420p VP9 .webm) or leave as PNG sequence.

Usage:
  python3 matte.py input.mp4 --out subject_alpha.webm
  python3 matte.py input.mp4 --out frames/ --png-seq
  python3 matte.py input.mp4 --out subject_alpha.webm --model u2net_human_seg --fps 30

Models (rembg): u2net_human_seg (people, default), u2net (general salient),
isnet-general-use, birefnet-general (highest quality, larger).
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path


def run(cmd: list[str]) -> None:
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f"command failed: {' '.join(cmd[:3])}…\n{r.stderr.strip()[:800]}")


def probe_fps(video: str) -> float:
    r = subprocess.run(
        ["ffprobe", "-v", "quiet", "-select_streams", "v:0",
         "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", video],
        capture_output=True, text=True,
    )
    raw = (r.stdout or "").strip()
    if "/" in raw:
        num, den = raw.split("/")
        try:
            return float(num) / float(den) if float(den) else 30.0
        except ValueError:
            return 30.0
    try:
        return float(raw)
    except ValueError:
        return 30.0


def main() -> int:
    ap = argparse.ArgumentParser(description="Local video background removal (rembg).")
    ap.add_argument("input", help="input video path")
    ap.add_argument("--out", required=True, help="output .webm, or a dir when --png-seq")
    ap.add_argument("--model", default="u2net_human_seg",
                    help="rembg model (default u2net_human_seg for people)")
    ap.add_argument("--fps", type=float, default=None, help="output fps (default: source fps)")
    ap.add_argument("--png-seq", action="store_true", help="emit an RGBA PNG sequence instead of a WebM")
    ap.add_argument("--keep-frames", action="store_true", help="keep intermediate frames")
    args = ap.parse_args()

    src = Path(args.input).expanduser().resolve()
    if not src.exists():
        raise SystemExit(f"input not found: {src}")

    # Import here so --help works without the model stack loaded.
    from rembg import new_session, remove  # type: ignore
    from PIL import Image  # type: ignore

    fps = args.fps or probe_fps(str(src))
    work = Path(tempfile.mkdtemp(prefix="matte-"))
    raw_dir = work / "raw"; cut_dir = work / "cut"
    raw_dir.mkdir(parents=True); cut_dir.mkdir(parents=True)

    print(f"[matte] source fps ~{fps:.3f}; extracting frames…", file=sys.stderr)
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
         "-i", str(src), "-vf", f"fps={fps}", str(raw_dir / "f_%05d.png")])

    frames = sorted(raw_dir.glob("f_*.png"))
    if not frames:
        raise SystemExit("no frames extracted — is the input a valid video?")
    print(f"[matte] {len(frames)} frames; loading model '{args.model}' (downloads once)…", file=sys.stderr)

    session = new_session(args.model)
    for i, fp in enumerate(frames, 1):
        img = Image.open(fp).convert("RGB")
        out = remove(img, session=session)  # RGBA with alpha matte
        out.save(cut_dir / fp.name)
        if i % 10 == 0 or i == len(frames):
            print(f"[matte]   matted {i}/{len(frames)}", file=sys.stderr)

    out_path = Path(args.out).expanduser().resolve()
    if args.png_seq:
        out_path.mkdir(parents=True, exist_ok=True)
        for fp in sorted(cut_dir.glob("f_*.png")):
            fp.replace(out_path / fp.name)
        print(f"[matte] wrote PNG sequence → {out_path}", file=sys.stderr)
    else:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        print(f"[matte] encoding transparent WebM (VP9, yuva420p)…", file=sys.stderr)
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
             "-framerate", f"{fps}", "-i", str(cut_dir / "f_%05d.png"),
             "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24",
             str(out_path)])
        print(f"[matte] wrote transparent video → {out_path}", file=sys.stderr)

    if not args.keep_frames:
        for d in (raw_dir, cut_dir):
            for f in d.glob("*.png"):
                f.unlink(missing_ok=True)
    print(f"[matte] done. work dir: {work}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
