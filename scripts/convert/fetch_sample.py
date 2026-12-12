"""Download a few Thai FLEURS clips (with reference transcripts) and convert them to 16 kHz float32 raw."""
import json
import subprocess
import sys
import urllib.request

out_dir = sys.argv[1]
url = (
    "https://datasets-server.huggingface.co/rows?dataset=lomasub%2Fthai_asr_corrected"
    "&config=fleurs&split=test&offset=0&length=3"
)
rows = json.load(urllib.request.urlopen(url))["rows"]
refs = []
for i, r in enumerate(rows):
    src = r["row"]["audio"][0]["src"]
    mp3 = f"{out_dir}/sample{i}.mp3"
    urllib.request.urlretrieve(src, mp3)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-ac", "1", "-ar", "16000", "-f", "f32le", f"{out_dir}/sample{i}.f32"], check=True)
    refs.append(r["row"].get("original_label") or r["row"].get("corrected_label"))
# Concatenate all clips into one longer file to exercise 30 s chunking too.
with open(f"{out_dir}/all.f32", "wb") as f:
    for i in range(len(rows)):
        f.write(open(f"{out_dir}/sample{i}.f32", "rb").read())
print("\n".join(refs))
