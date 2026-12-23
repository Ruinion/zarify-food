"""One-off: takes the order out of recording 8 and draws its captions again (see play-video.py)."""
import importlib.util, os, subprocess, sys
os.environ.setdefault("REVIEW_CODE", "0000"); os.environ.setdefault("API_URL", "")
src = open(".github/scripts/play-video.py").read()
pv = {}
exec(compile(src[:src.index("offline() if sys.argv[1:]")], "play-video.py", "exec"), pv)
import re
F = 10
def pixels(crop, size, fmt="rgb24"):
    n = size[0] * size[1] * (3 if fmt == "rgb24" else 1)
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", "old.mp4", "-vf", f"fps={F},crop={crop},scale={size[0]}:{size[1]}", "-f", "rawvideo", "-pix_fmt", fmt, "-"])
    return [raw[i:i + n] for i in range(0, len(raw) - n + 1, n)]
# When each caption starts: the left side changes.
left = pixels("1000:700:100:320", (100, 70), "gray")
jumps = [i / F for i in range(1, len(left)) if sum(abs(a - b) for a, b in zip(left[i], left[i - 1])) / 7000 > 1.5]
texts = re.findall(r'say\("(.*?)"\)', src)
texts = [t.encode().decode("unicode_escape") for t in texts]
print("- captions change at", jumps, "texts", len(texts))
assert len(jumps) == 5 and len(texts) == 6
# While the order is on screen: its "Take order" button, teal on the light page.
btn = pixels("60:16:1600:733", (1, 1))
seen = [i / F for i, c in enumerate(btn) if c[0] < 90 and 90 < c[1] < 170 and c[2] > 110 and jumps[0] < i / F < jumps[1] + 3]
print("- the order is on screen", (seen[0], seen[-1]) if seen else None, "frames", len(seen))
assert seen
a, b = seen[0] - 1.0, seen[-1] + 1.0
cut = b - a
t = lambda x: x if x <= a else max(a, x - cut)
caps = [(0.0, texts[0])] + [(t(j), x) for j, x in zip(jumps, texts[1:])]
print("- captions now", [round(c[0], 1) for c in caps], "cut", round(a, 1), round(b, 1))
end = len(left) / F - cut
pv["picture"] = lambda *_: None
pv["compose"]("old.mp4", caps, end, only=f"crop=460:1020:1270:30,select='not(between(t,{a},{b}))',setpts=N/30/TB,")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "courier-location.mp4", "-vf", f"fps=33/{end:.2f},crop=460:1020:1270:30,scale=200:-1,tile=11x3", "-frames:v", "1", "-q:v", "6", "phone.jpg"], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "courier-location.mp4", "-vf", f"fps=9/{end:.2f},scale=640:-1,tile=3x3", "-frames:v", "1", "-q:v", "7", "sheet.jpg"], check=True)
import base64
for n in ("phone", "sheet"):
    print(f"PICTURE {n} {base64.b64encode(open(n + '.jpg', 'rb').read()).decode()}")
