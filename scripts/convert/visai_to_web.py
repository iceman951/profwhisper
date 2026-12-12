"""
Prepare VISAI OpenSpeech (Flash / CTC mode) for the browser.

The source repo already ships ONNX, but fp32 (~1.06 GB for the CTC encoder). This script:
  - downloads the CTC-only encoder graph (raw audio in -> per-frame argmax ids out), spec and tokenizer
  - quantizes its MatMuls to 4-bit and 8-bit weights (MatMulNBits, runs on WebGPU and WASM)
  - writes vocab.json (SentencePiece pieces + the decoding constants), so the browser needs no sentencepiece lib

Usage: python visai_to_web.py --model VISAI-AI/visai-openspeech-offline-flash-preview --out out
"""
import argparse
import json
import shutil
from pathlib import Path

import onnx
import sentencepiece as spm
from huggingface_hub import HfApi, hf_hub_download, snapshot_download
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", default="out")
    args = ap.parse_args()
    out = Path(args.out)
    (out / "onnx").mkdir(parents=True, exist_ok=True)

    local = Path(snapshot_download(args.model, allow_patterns=["*.json", "*.model", "*.md", "LICENSE*"]))
    for f in local.iterdir():
        if f.is_file():
            shutil.copy(f, out / ("SOURCE_README.md" if f.name == "README.md" else f.name))
    spec = json.loads((out / "spec.json").read_text())
    print("graphs:", json.dumps(spec.get("graphs", {}), indent=1))

    # spec.json can list graphs a trimmed package doesn't ship: take the first CTC encoder that exists.
    files = set(HfApi().list_repo_files(args.model))
    roles = [r for r in spec["graphs"] if r.endswith("_ctc.fp32") and r.startswith("encoder")]
    name = next(spec["graphs"][r] for r in sorted(roles, reverse=True) if spec["graphs"][r] in files)
    print("using", name)
    src = Path(hf_hub_download(args.model, name))
    fp32 = out / "onnx" / "encoder_ctc.onnx"
    shutil.copy(src, fp32)

    model = onnx.load(str(fp32))
    for kind, items in (("input", model.graph.input), ("output", model.graph.output)):
        for v in items:
            dims = [d.dim_param or d.dim_value for d in v.type.tensor_type.shape.dim]
            print(f"{kind}: {v.name} {onnx.TensorProto.DataType.Name(v.type.tensor_type.elem_type)} {dims}")
    ops = sorted({n.op_type for n in model.graph.node})
    print("ops:", ", ".join(ops))

    for bits in (4, 8):
        q = MatMulNBitsQuantizer(onnx.load(str(fp32)), bits=bits, block_size=32, is_symmetric=True)
        q.process()
        onnx.save_model(q.model.model, str(out / "onnx" / f"encoder_ctc_q{bits}.onnx"))

    fe, enc, vo = spec["frontend"], spec["encoder"], spec["vocab"]
    sp = spm.SentencePieceProcessor(model_file=str(out / vo.get("tokenizer", "tokenizer.model")))
    pieces = [sp.id_to_piece(i) for i in range(sp.get_piece_size())]
    vocab = {
        "pieces": pieces,
        "text0": vo.get("text0", 888),
        "blank": vo.get("blank", 0),
        "frameSeconds": fe["hop_length"] / fe["sample_rate"] * enc["subsampling"],
    }
    (out / "vocab.json").write_text(json.dumps(vocab, ensure_ascii=False))

    for p in sorted(out.rglob("*")):
        if p.is_file():
            print(f"{p.stat().st_size / 1e6:10.1f} MB  {p.relative_to(out)}")


if __name__ == "__main__":
    main()
