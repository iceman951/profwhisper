"""Upload the browser files (q4/q8 encoder, decoder, joiner, vocab.json) with the original license, notice and attribution."""
import sys
from pathlib import Path

from huggingface_hub import HfApi

out, source, target = Path(sys.argv[1]), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ""
if not target:  # default: <token owner>/pathumma-asr-0.6b-web
    target = f"{HfApi().whoami()['name']}/pathumma-asr-0.6b-web"
(out / "README.md").write_text(f"""---
license: other
license_name: nvidia-open-model-license
license_link: https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/
base_model: {source}
pipeline_tag: automatic-speech-recognition
language: [th]
---

# {source.split('/')[-1]} (ONNX, 4/8-bit, for the browser)

ONNX export of [{source}](https://huggingface.co/{source}) (FastConformer RNN-T), made for
[ProfWhisper](https://github.com/iceman951/profwhisper) to run offline in the browser with onnxruntime-web.

- `onnx/encoder_q4.onnx`, `onnx/encoder_q8.onnx`: mel front end + encoder + joint encoder projection.
  Input `audio` [1, samples] at 16 kHz + `audio_lens`; output `enc` [1, frames, joint] + `enc_lens`.
  MatMul weights quantized to 4 / 8 bits (MatMulNBits, block 32).
- `onnx/decoder.onnx`: prediction network step (`token`, LSTM `h`/`c` -> `dec`, `h_out`, `c_out`).
- `onnx/joiner.onnx`: `enc` + `dec` -> `logits` (last id is blank). Greedy decoding runs in JavaScript.
- `vocab.json`: SentencePiece pieces and decoding constants.

Licensed by NVIDIA Corporation under the NVIDIA Open Model License. Original model by NECTEC; see `LICENSE`,
`NOTICE` and the original model card (`SOURCE_README.md`).
""", encoding="utf-8")
api = HfApi()
api.create_repo(target, repo_type="model", exist_ok=True)
api.upload_folder(repo_id=target, folder_path=str(out),
                  allow_patterns=["README.md", "SOURCE_README.md", "LICENSE*", "NOTICE*", "vocab.json", "python_check.json",
                                  "onnx/encoder_q4.onnx", "onnx/encoder_q8.onnx", "onnx/decoder.onnx", "onnx/joiner.onnx"],
                  commit_message=f"Add browser ONNX export of {source}")
print(f"uploaded to https://huggingface.co/{target}")
