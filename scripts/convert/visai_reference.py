"""Reference CTC transcript with onnxruntime (Python) + sentencepiece, the VISAI server's own decoding rule."""
import json
import sys

import numpy as np
import onnxruntime as ort
import sentencepiece as spm

out_dir, audio_path = sys.argv[1], sys.argv[2]
spec = json.load(open(f"{out_dir}/spec.json"))
sp = spm.SentencePieceProcessor(model_file=f"{out_dir}/{spec['vocab'].get('tokenizer', 'tokenizer.model')}")
text0, blank = spec["vocab"].get("text0", 888), spec["vocab"].get("blank", 0)
x = np.fromfile(audio_path, dtype=np.float32)[: 30 * 16000]
s = ort.InferenceSession(f"{out_dir}/onnx/encoder_ctc.onnx", providers=["CPUExecutionProvider"])
elen, ids = s.run(["enc_lens", "ctc_ids"], {"audio": x[None], "audio_lens": np.array([len(x)], np.int64)})
seq = ids[0][: int(elen[0])]
keep = np.ones(len(seq), bool)
keep[1:] = seq[1:] != seq[:-1]
toks = [int(v) for v in seq[keep] if v != blank]
toks = [t for t in toks if t >= 256 and not (512 <= t < text0)]
print(sp.decode(toks))
