#!/usr/bin/env python3
"""Voiceover from ElevenLabs in Darshon's cloned voice. Usage: tts_elevenlabs.py [model] [outdir] [segment ids...]
Reads narration.json; uses each segment's "tts" (text with delivery tags) if present, else "text"."""
import json, os, sys, subprocess, urllib.request, pathlib
here = pathlib.Path(__file__).parent
key = (here.parent / "deploy/.elevenlabs").read_text().strip()
VOICE = os.environ["ELEVENLABS_VOICE_ID"]  # your cloned voice
model = sys.argv[1] if len(sys.argv) > 1 else "eleven_v3"
out = here / (sys.argv[2] if len(sys.argv) > 2 else "audio-el"); out.mkdir(exist_ok=True)
only = set(sys.argv[3:])
for seg in json.loads((here / "narration.json").read_text()):
    if only and seg["id"] not in only: continue
    body = {"text": seg.get("tts", seg["text"]), "model_id": model, "voice_settings": {"stability": 0.5}}
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
        data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try: mp3 = urllib.request.urlopen(req, timeout=120).read()
    except urllib.error.HTTPError as e: print(seg["id"], "FAILED", e.code, e.read()[:300]); continue
    (out / f"{seg['id']}.mp3").write_bytes(mp3)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", out / f"{seg['id']}.mp3", "-ar", "24000", "-ac", "1", out / f"{seg['id']}.wav"], check=True)
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out / f"{seg['id']}.wav"], capture_output=True, text=True).stdout.strip()
    print(seg["id"], d)
