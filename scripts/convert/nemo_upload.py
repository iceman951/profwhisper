"""Upload a nemo_to_web.py export (q4/q8 encoder, decoder, joiner, vocab.json) with the source license and credit.

Usage: python nemo_upload.py <out-dir> <source repo> <target repo>
"""
import re
import sys
from pathlib import Path

from huggingface_hub import HfApi

out, source, target = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
src_card = (out / "SOURCE_README.md").read_text(encoding="utf-8") if (out / "SOURCE_README.md").exists() else ""
front = re.match(r"^---\n(.*?)\n---", src_card, re.S)
license_lines = [l for l in (front.group(1).splitlines() if front else []) if l.startswith(("license", "license_name", "license_link"))]
# A relative license_link points into the source repo, not ours.
license_lines = [re.sub(r"^(license_link:\s*)(?!https?://)(\S+)$", rf"\1https://huggingface.co/{source}/blob/main/\2", l)
                 for l in license_lines]

(out / "README.md").write_text(f"""---
{chr(10).join(license_lines) or 'license: other'}
base_model: {source}
pipeline_tag: automatic-speech-recognition
language: [th]
---

# {source.split('/')[-1]} (ONNX, 4/8-bit, for the browser)

ONNX export of [{source}](https://huggingface.co/{source}) (NeMo FastConformer transducer), made for
[ProfWhisper](https://github.com/iceman951/profwhisper) to run offline in the browser with onnxruntime-web.

- `onnx/encoder_q4.onnx`, `onnx/encoder_q8.onnx`: mel front end + encoder + joint encoder projection.
  Input `audio` [1, samples] at 16 kHz + `audio_lens`; output `enc` [1, frames, joint] + `enc_lens`.
  MatMul weights quantized to 4 / 8 bits (MatMulNBits, block 32).
- `onnx/decoder.onnx`: prediction network step (`token`, LSTM `h`/`c` -> `dec`, `h_out`, `c_out`).
- `onnx/joiner.onnx`: `enc` + `dec` -> `logits` (id V is blank; TDT models append duration logits).
- `vocab.json`: SentencePiece pieces and decoding constants. Greedy decoding runs in JavaScript.

All credit goes to the original authors; the original license applies. The original model card is kept as
`SOURCE_README.md`.
""", encoding="utf-8")
api = HfApi()
api.create_repo(target, repo_type="model", exist_ok=True)
api.upload_folder(repo_id=target, folder_path=str(out),
                  allow_patterns=["README.md", "SOURCE_README.md", "LICENSE*", "NOTICE*", "vocab.json", "python_check.json",
                                  "onnx/encoder_q4.onnx", "onnx/encoder_q8.onnx", "onnx/decoder.onnx", "onnx/joiner.onnx"],
                  commit_message=f"Add browser ONNX export of {source}")
print(f"uploaded to https://huggingface.co/{target}")
