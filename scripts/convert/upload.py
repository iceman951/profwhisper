"""Upload the browser-ready files (configs + q4 ONNX) to a Hugging Face model repo, with an attribution card."""
import re
import sys
from pathlib import Path

from huggingface_hub import HfApi

out, source, target = Path(sys.argv[1]), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ""
if not target:  # default: <token owner>/OpenThai2.1-ASR-Offline-ONNX
    target = f"{HfApi().whoami()['name']}/OpenThai2.1-ASR-Offline-ONNX"

src_card = (out / "SOURCE_README.md").read_text(encoding="utf-8") if (out / "SOURCE_README.md").exists() else ""
front = re.match(r"^---\n(.*?)\n---", src_card, re.S)
license_lines = [l for l in (front.group(1).splitlines() if front else []) if l.startswith(("license", "license_name", "license_link"))]

card = f"""---
{chr(10).join(license_lines) or 'license: other'}
base_model: {source}
library_name: transformers.js
pipeline_tag: automatic-speech-recognition
language: [th, en]
---

# {source.split('/')[-1]} (ONNX, 4-bit, for transformers.js)

Browser-ready ONNX export of [{source}](https://huggingface.co/{source}), made for
[ProfWhisper](https://github.com/iceman951/profwhisper) so it can run with
[transformers.js](https://huggingface.co/docs/transformers.js) on WebGPU or WASM.

- `onnx/encoder_model_q4.onnx`, `onnx/decoder_model_merged_q4.onnx`: 4-bit weight-only quantization (MatMulNBits, block 32).
- Configs and tokenizer are copied unchanged from the original repository.

All credit for the model goes to the original authors. The original license applies;
the original model card is kept as `SOURCE_README.md`.

```js
import {{ pipeline }} from '@huggingface/transformers'
const asr = await pipeline('automatic-speech-recognition', '{target}', {{
  device: 'webgpu',
  dtype: {{ encoder_model: 'q4', decoder_model_merged: 'q4' }},
}})
```
"""
(out / "README.md").write_text(card, encoding="utf-8")

api = HfApi()
api.create_repo(target, repo_type="model", exist_ok=True)
api.upload_folder(
    repo_id=target,
    folder_path=str(out),
    allow_patterns=["*.json", "*.txt", "*.model", "*.tiktoken", "LICENSE*", "*.md", "onnx/*_q4.onnx", "onnx/*_q4.onnx_data"],
    commit_message=f"Add q4 ONNX export of {source}",
)
print(f"uploaded to https://huggingface.co/{target}")
