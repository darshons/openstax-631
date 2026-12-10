#!/usr/bin/env bash
# Build the final split-screen video: 3D scene on the left, live app footage on the right, narration and captions.
# usage: ./compose.sh <left-3d.mp4> <out.mp4>
set -euo pipefail
cd "$(dirname "$0")"
LEFT="$1"; OUT="$2"; W=build; mkdir -p $W
ids=$(python3 -I -c "import json;print(' '.join(s['id'] for s in json.load(open('timeline.json'))['segments']))")
: > $W/v.txt; : > $W/a.txt
for id in $ids; do echo "file '../footage/$id.mp4'" >> $W/v.txt; echo "file '../audio/$id.wav'" >> $W/a.txt; done
ffmpeg -y -loglevel error -f concat -safe 0 -i $W/v.txt -c copy $W/right.mp4
ffmpeg -y -loglevel error -f concat -safe 0 -i $W/a.txt -c:a pcm_s16le $W/voice.wav
# Captions: one cue per sentence, timed by character share inside its segment.
python3 -I - <<'PY'
import json, re
tl = {s["id"]: s["dur"] for s in json.load(open("timeline.json"))["segments"]}
t0, cues = 0.0, []
for seg in json.load(open("narration.json")):
    dur = tl[seg["id"]]; lead, tail = 0.6, 0.9
    parts = [p.strip() for p in re.split(r"(?<=[.?!])\s+", seg["text"]) if p.strip()]
    # merge very short sentences with the next one so captions do not flicker
    merged = []
    for p in parts:
        if merged and len(merged[-1]) < 28: merged[-1] += " " + p
        else: merged.append(p)
    # split long sentences at a comma near the middle so a caption is at most about three lines
    short = []
    for p in merged:
        cuts = [i for i, ch in enumerate(p) if ch == ","]
        if len(p) > 80 and cuts:
            c = min(cuts, key=lambda i: abs(i - len(p) / 2)); short += [p[: c + 1], p[c + 1 :].strip()]
        else: short.append(p)
    merged = short
    total = sum(len(p) for p in merged); t = t0 + lead; span = dur - lead - tail
    for p in merged:
        d = span * len(p) / total; cues.append((t, t + d, p)); t += d
    t0 += dur
f = lambda x: "%d:%02d:%05.2f" % (x // 3600, x % 3600 // 60, x % 60)
head = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Sniglet,46,&H00FFFFFF,&H00FFFFFF,&H004F2B22,&H96000000,0,0,0,0,100,100,0.5,0,1,4,1,2,60,1020,56,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
open("build/captions.ass", "w").write(head + "".join(f"Dialogue: 0,{f(a)},{f(b)},Cap,,0,0,0,,{t}\n" for a, b, t in cues))
print(len(cues), "captions")
PY
ffmpeg -y -loglevel error -i "$LEFT" -i $W/right.mp4 -i $W/voice.wav -filter_complex \
 "[0:v]scale=960:1080,setsar=1[l];[1:v]scale=960:1080,setsar=1[r];[l][r]hstack=inputs=2,drawbox=x=958:y=0:w=4:h=1080:color=0x222b4f@1:t=fill,ass=$W/captions.ass[v]" \
 -map "[v]" -map 2:a -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$OUT"
