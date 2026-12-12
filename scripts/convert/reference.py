"""Transcribe the same clip with the original PyTorch checkpoint, to compare against the ONNX output."""
import sys

import numpy as np
from transformers import pipeline

model_id, audio_path = sys.argv[1], sys.argv[2]
audio = np.fromfile(audio_path, dtype=np.float32)
asr = pipeline("automatic-speech-recognition", model=model_id, device="cpu")
out = asr({"raw": audio, "sampling_rate": 16000}, generate_kwargs={"language": "th", "task": "transcribe"})
print(out["text"])
