"""Upload the browser files (q4/q8 CTC encoder, vocab.json, spec) with an attribution card (CC BY-SA 4.0)."""
import sys
from pathlib import Path

from huggingface_hub import HfApi

out, source, target = Path(sys.argv[1]), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ""
if not target:  # default: <token owner>/visai-openspeech-ctc-web
    target = f"{HfApi().whoami()['name']}/visai-openspeech-ctc-web"
(out / "README.md").write_text(f"""---
license: cc-by-sa-4.0
base_model: {source}
pipeline_tag: automatic-speech-recognition
language: [th]
---

# {source.split('/')[-1]} (CTC encoder, 4/8-bit, for the browser)

Quantized copy of the CTC (Flash mode) encoder from [{source}](https://huggingface.co/{source}), made for
[ProfWhisper](https://github.com/iceman951/profwhisper) to run with onnxruntime-web (WebGPU / WASM).

- `onnx/encoder_ctc_q4.onnx`, `onnx/encoder_ctc_q8.onnx`: MatMul weights quantized to 4 / 8 bits (MatMulNBits, block 32).
  Input `audio` [1, samples] at 16 kHz + `audio_lens`; output per-frame argmax `ctc_ids` + `enc_lens`.
- `vocab.json`: SentencePiece pieces and decoding constants (from `tokenizer.model` and `spec.json`).

Original work by VISAI AI, licensed CC BY-SA 4.0; this derivative is shared under the same license.
The original model card is kept as `SOURCE_README.md`.
""", encoding="utf-8")
api = HfApi()
api.create_repo(target, repo_type="model", exist_ok=True)
api.upload_folder(repo_id=target, folder_path=str(out),
                  allow_patterns=["README.md", "SOURCE_README.md", "LICENSE*", "spec.json", "config.json", "vocab.json",
                                  "tokenizer.model", "onnx/encoder_ctc_q4.onnx", "onnx/encoder_ctc_q8.onnx"],
                  commit_message=f"Add quantized CTC encoder of {source}")
print(f"uploaded to https://huggingface.co/{target}")
