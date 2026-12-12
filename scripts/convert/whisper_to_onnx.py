"""
Convert a Whisper checkpoint on the Hugging Face Hub into a transformers.js-ready ONNX repo.

Output layout (what transformers.js expects):
  out/
    config.json, generation_config.json, preprocessor_config.json, tokenizer files ...
    onnx/encoder_model.onnx (+ .onnx_data)        fp32 reference
    onnx/encoder_model_q4.onnx                    4-bit weights (MatMulNBits), fp32 activations
    onnx/decoder_model_merged.onnx                fp32 reference
    onnx/decoder_model_merged_q4.onnx             4-bit weights

q4 runs on both WebGPU and WASM in onnxruntime-web, so the app ships a single dtype.

Usage: python whisper_to_onnx.py --model iapp/OpenThai2.1-ASR-Offline-20261212 --out out
"""
import argparse
import os
import shutil
import subprocess
from pathlib import Path

import onnx
from huggingface_hub import snapshot_download
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer

TWO_GB = 2 * 1024**3
COMPONENTS = ["encoder_model", "decoder_model_merged"]
# Everything except weights: configs, tokenizer, license, model card.
NON_WEIGHT_PATTERNS = ["*.json", "*.txt", "*.model", "*.tiktoken", "LICENSE*", "*.md"]


def export(model_id: str, out: Path) -> None:
    raw = out / "_export"
    subprocess.run(
        [
            "optimum-cli", "export", "onnx",
            "--model", model_id,
            "--task", "automatic-speech-recognition-with-past",
            str(raw),
        ],
        check=True,
    )
    onnx_dir = out / "onnx"
    onnx_dir.mkdir(parents=True, exist_ok=True)
    for name in COMPONENTS:
        src = raw / f"{name}.onnx"
        if not src.exists():
            raise SystemExit(f"optimum did not produce {src.name}; files: {sorted(p.name for p in raw.iterdir())}")
        # Re-save so the external-data file is named after the model (transformers.js looks for <file>.onnx_data).
        model = onnx.load(str(src))
        save(model, onnx_dir / f"{name}.onnx")
        print(f"exported {name}")
    # Newer source repos ship processor_config.json only; transformers.js needs the preprocessor_config.json etc.
    # that the exporter writes, so keep any config it made that the source repo lacks.
    for f in raw.iterdir():
        if f.suffix in (".json", ".txt") and not (out / f.name).exists():
            shutil.copy(f, out / f.name)
            print(f"kept {f.name} from the export")
    shutil.rmtree(raw)


def save(model: onnx.ModelProto, path: Path) -> None:
    if path.exists():
        path.unlink()
    data = path.with_name(path.name + "_data")
    if data.exists():
        data.unlink()
    # Not model.ByteSize(): protobuf refuses to even measure a message over 2 GB.
    if sum(t.ByteSize() for t in model.graph.initializer) >= TWO_GB - 64 * 1024**2:
        onnx.save_model(model, str(path), save_as_external_data=True, all_tensors_to_one_file=True, location=data.name)
    else:
        onnx.save_model(model, str(path))


def quantize_q4(onnx_dir: Path) -> None:
    for name in COMPONENTS:
        src = onnx_dir / f"{name}.onnx"
        quant = MatMulNBitsQuantizer(onnx.load(str(src)), block_size=32, is_symmetric=True)
        quant.process()
        save(quant.model.model, onnx_dir / f"{name}_q4.onnx")
        print(f"quantized {name} -> q4")


def copy_non_weights(model_id: str, out: Path) -> None:
    local = snapshot_download(model_id, allow_patterns=NON_WEIGHT_PATTERNS)
    for f in Path(local).iterdir():
        if f.is_file():
            dest = out / ("SOURCE_README.md" if f.name == "README.md" else f.name)
            shutil.copy(f, dest)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", default="out")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    copy_non_weights(args.model, out)
    export(args.model, out)  # after copy_non_weights, so the source's own configs win
    quantize_q4(out / "onnx")

    for p in sorted(out.rglob("*")):
        if p.is_file():
            print(f"{p.stat().st_size / 1e6:10.1f} MB  {p.relative_to(out)}")


if __name__ == "__main__":
    os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
    main()
