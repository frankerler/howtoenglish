"""Records every text from tools/texts.json with a natural voice (Kokoro TTS).

Writes audio/<hash>.mp3 and audio/manifest.json (text -> file).
Only missing files are generated, so it can be re-run after adding content.

Setup (once):  pip install kokoro-onnx soundfile
  model.onnx  : huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX  onnx/model.onnx
  voices      : same repo, voices/bf_emma.bin
Run: python tools/generate_audio.py --model model.onnx --voice-bin bf_emma.bin
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "audio")

def key(t):  # must match speakKey() in index.html
    return re.sub(r"\s+", " ", t).strip()

def spoken(t):  # what the voice actually reads
    t = t.replace("…", ", ").replace("...", ", ")
    t = re.sub(r"^'s\b", "", t)
    t = re.sub(r"^[\s!,.?;:–-]+", "", t)
    t = re.sub(r"\s*,\s*([.!?])", r"\1", t)
    t = re.sub(r",\s*$", ".", t.strip())
    return t.strip()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--voice-bin", required=True)
    ap.add_argument("--speed", type=float, default=0.9)
    a = ap.parse_args()
    from kokoro_onnx import Kokoro
    name = os.path.basename(a.voice_bin)[:-4]
    with tempfile.TemporaryDirectory() as td:
        vpath = os.path.join(td, "voices.npz")
        np.savez(vpath, **{name: np.fromfile(a.voice_bin, dtype=np.float32).reshape(-1, 1, 256)})
        k = Kokoro(a.model, vpath)
        texts = json.load(open(os.path.join(ROOT, "tools", "texts.json"), encoding="utf-8"))
        keys = []
        for t in texts:
            keys += [key(x) for x in t.split("{name}") if key(x)] if "{name}" in t else [key(t)]
        os.makedirs(AUDIO, exist_ok=True)
        man_path = os.path.join(AUDIO, "manifest.json")
        man = {}
        made = 0
        for kk in dict.fromkeys(keys):
            say = spoken(kk)
            if not re.search(r"[A-Za-z]", say):
                continue
            f = hashlib.sha1(kk.encode("utf-8")).hexdigest()[:12] + ".mp3"
            man[kk] = f
            out = os.path.join(AUDIO, f)
            if os.path.exists(out):
                continue
            samples, sr = k.create(say, voice=name, speed=a.speed, lang="en-gb")
            wav = os.path.join(td, "x.wav")
            sf.write(wav, samples, sr)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,adelay=80", "-ac", "1", "-b:a", "48k", out], check=True)
            made += 1
            if made % 50 == 0:
                print(made, "recorded", file=sys.stderr)
        sil = os.path.join(AUDIO, "silence.mp3")
        if not os.path.exists(sil):
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.2", "-b:a", "32k", sil], check=True)
        json.dump(man, open(man_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0, sort_keys=True)
        print(f"{len(man)} texts in manifest, {made} newly recorded")

if __name__ == "__main__":
    main()
