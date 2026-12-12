"""
Export a NeMo FastConformer transducer (RNN-T or TDT; Pathumma, Pruksa, OpenThai Edge ...) to three ONNX graphs
the browser can run:

  onnx/encoder.onnx   raw 16 kHz audio [1, S] + audio_lens [1]  ->  enc [1, T, J] (joint-projected), enc_lens [1]
                      The mel front end is rebuilt from plain ops (Conv1d DFT instead of STFT) so it runs on WebGPU/WASM.
  onnx/decoder.onnx   token [1, 1] + LSTM state h, c [L, 1, H]  ->  dec [1, J] (joint-projected), h_out, c_out
  onnx/joiner.onnx    enc [1, J] + dec [1, J]  ->  logits [1, V + 1 (+ D)]   (id V = blank; TDT adds D duration logits)

plus q4 / q8 encoders (MatMulNBits) and vocab.json. Then checks: our front end vs NeMo's, and greedy decoding over
the ONNX graphs vs NeMo's own transcribe().

Usage: python nemo_to_web.py --model nectec/Pathumma-asr-rnnt-0.6b [--nemo-file x.nemo] --out models/nemo samples/sample0.f32 ...
"""
import argparse
import json
import math
import shutil
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import soundfile as sf
import torch
from huggingface_hub import HfApi, hf_hub_download, snapshot_download
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer

torch.set_grad_enabled(False)
SR = 16_000
TWO_GB = 2 * 1024**3


# ----------------------------------------------------------------------------- front end


class MelFrontEnd(torch.nn.Module):
    """NeMo FilterbankFeatures (inference path) with torch.stft replaced by a Conv1d DFT."""

    def __init__(self, fe):
        super().__init__()
        assert not getattr(fe, "exact_pad", False) and getattr(fe, "stft_pad_amount", None) is None, "exact_pad unsupported"
        assert getattr(fe, "frame_splicing", 1) == 1, "frame_splicing unsupported"
        assert fe.normalize in (None, "NA", "per_feature"), f"normalize={fe.normalize} unsupported"
        self.n_fft, self.hop = fe.n_fft, fe.hop_length
        self.preemph = fe.preemph
        self.mag_power = fe.mag_power
        self.log = fe.log
        self.normalize = fe.normalize if fe.normalize in ("per_feature",) else None
        self.pad_value = fe.pad_value
        self.guard = float(fe.log_zero_guard_value_fn(torch.zeros(1))) if fe.log else 0.0
        self.guard_type = fe.log_zero_guard_type
        win = fe.window.float() if fe.window is not None else torch.ones(fe.win_length)
        left = (self.n_fft - win.numel()) // 2
        w = torch.zeros(self.n_fft)
        w[left : left + win.numel()] = win
        n = torch.arange(self.n_fft, dtype=torch.float64)
        k = torch.arange(self.n_fft // 2 + 1, dtype=torch.float64)[:, None]
        ang = 2 * math.pi * k * n / self.n_fft
        basis = torch.cat([torch.cos(ang), -torch.sin(ang)]) * w.double()
        self.register_buffer("basis", basis.float()[:, None, :])  # [2F, 1, n_fft]
        self.register_buffer("fb", fe.fb.float().squeeze(0))  # [n_mels, F]
        # NeMo versions differ on whether the valid frame count is floor(L / hop) or that + 1: ask this one.
        base = lambda n: (n + 2 * (self.n_fft // 2) - self.n_fft) // self.hop
        extras = {int(fe.get_seq_len(torch.tensor([n])).item()) - base(n) for n in (16_000, 16_123, 47_999)}
        assert len(extras) == 1, f"unexpected get_seq_len: {extras}"
        self.len_extra = extras.pop()
        print(f"front end: n_fft={self.n_fft} hop={self.hop} win={win.numel()} mels={self.fb.shape[0]} preemph={self.preemph} "
              f"mag_power={self.mag_power} len_extra={self.len_extra} log={self.log}/{self.guard_type}/{self.guard} normalize={fe.normalize} pad={self.pad_value}")

    def forward(self, audio, audio_lens):
        x = audio
        if self.preemph is not None:
            x = torch.cat([x[:, :1], x[:, 1:] - self.preemph * x[:, :-1]], dim=1)
            mask = torch.arange(x.shape[1], device=x.device)[None, :] < audio_lens[:, None]
            x = x * mask.to(x.dtype)
        pad = self.n_fft // 2
        x = torch.nn.functional.pad(x[:, None, :], (pad, pad))  # torch.stft(center=True, pad_mode="constant")
        spec = torch.nn.functional.conv1d(x, self.basis, stride=self.hop)  # [B, 2F, T]
        f = spec.shape[1] // 2
        mag = torch.sqrt(spec[:, :f] ** 2 + spec[:, f:] ** 2)
        if self.mag_power != 1.0:
            mag = mag.pow(self.mag_power)
        mel = torch.matmul(self.fb, mag)  # [B, n_mels, T]
        if self.log:
            mel = torch.log(mel + self.guard) if self.guard_type == "add" else torch.log(torch.clamp(mel, min=self.guard))
        lens = torch.div(audio_lens + 2 * pad - self.n_fft, self.hop, rounding_mode="floor") + self.len_extra
        t_mask = torch.arange(mel.shape[-1], device=mel.device)[None, :] < lens[:, None]  # [B, T]
        if self.normalize == "per_feature":
            m = t_mask[:, None, :].to(mel.dtype)
            n = lens[:, None].to(mel.dtype)
            mean = (mel * m).sum(-1) / n
            var = (((mel - mean[..., None]) * m) ** 2).sum(-1) / (n - 1)
            mel = (mel - mean[..., None]) / (torch.sqrt(var)[..., None] + 1e-5)
        mel = torch.where(t_mask[:, None, :], mel, torch.full_like(mel, self.pad_value))
        return mel, lens


# ----------------------------------------------------------------------------- graphs


class PointwiseLinear(torch.nn.Module):
    """Conv1d(kernel=1) as a MatMul, so MatMulNBits can quantize it (Conformer conv-module pointwise convs)."""

    def __init__(self, conv: torch.nn.Conv1d):
        super().__init__()
        self.weight = torch.nn.Parameter(conv.weight.detach()[:, :, 0].clone())
        self.bias = torch.nn.Parameter(conv.bias.detach().clone()) if conv.bias is not None else None

    def forward(self, x):  # [B, C, T]
        return torch.nn.functional.linear(x.transpose(1, 2), self.weight, self.bias).transpose(1, 2)


def linearize_pointwise_convs(module: torch.nn.Module) -> int:
    n = 0
    for name, child in list(module.named_children()):
        if (isinstance(child, torch.nn.Conv1d) and child.kernel_size == (1,) and child.groups == 1
                and child.stride == (1,) and child.padding in ((0,), "valid")):
            setattr(module, name, PointwiseLinear(child))
            n += 1
        else:
            n += linearize_pointwise_convs(child)
    return n


class Encoder(torch.nn.Module):
    def __init__(self, m, frontend):
        super().__init__()
        self.frontend, self.encoder, self.joint = frontend, m.encoder, m.joint

    def forward(self, audio, audio_lens):
        feats, lens = self.frontend(audio, audio_lens)
        enc, enc_lens = self.encoder(audio_signal=feats, length=lens)
        return self.joint.project_encoder(enc.transpose(1, 2)), enc_lens


class Decoder(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.decoder, self.joint = m.decoder, m.joint

    def forward(self, token, h, c):
        g, (h2, c2) = self.decoder.predict(token, state=[h, c], add_sos=False, batch_size=1)
        return self.joint.project_prednet(g)[:, 0, :], h2, c2


class Joiner(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.net = m.joint.joint_net

    def forward(self, enc, dec):
        return self.net(enc + dec)


def export(module, args, path: Path, inputs, outputs, dynamic) -> None:
    tmp = path.parent / f"_tmp_{path.stem}"
    tmp.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(module, args, str(tmp / path.name), input_names=inputs, output_names=outputs,
                      dynamic_axes=dynamic, opset_version=17, do_constant_folding=True, dynamo=False)
    model = onnx.load(str(tmp / path.name))  # pulls in external data if the exporter wrote any
    shutil.rmtree(tmp)
    big = sum(t.ByteSize() for t in model.graph.initializer) >= TWO_GB
    onnx.save_model(model, str(path), save_as_external_data=big, all_tensors_to_one_file=True,
                    location=path.name + "_data" if big else None)
    print(f"exported {path.name}: ops={sorted({n.op_type for n in model.graph.node})}")


# ----------------------------------------------------------------------------- greedy decoding over the ONNX graphs


def greedy(enc_sess, dec_sess, join_sess, audio: np.ndarray, blank: int, layers: int, hidden: int, max_symbols: int,
           durations: list[int]):
    """Greedy RNN-T / TDT decoding (same algorithm as engines/rnnt.ts). RNN-T is TDT with durations {0 on a token,
    1 on blank}."""
    enc, enc_lens = enc_sess.run(None, {"audio": audio[None, :], "audio_lens": np.array([len(audio)], dtype=np.int64)})
    h = np.zeros((layers, 1, hidden), np.float32)
    c = np.zeros_like(h)
    dec, h2, c2 = dec_sess.run(None, {"token": np.array([[blank]], np.int64), "h": h, "c": c})
    out = []
    T, t = int(enc_lens[0]), 0
    D = len(durations)
    while t < T:
        symbols, again = 0, True
        while again and symbols < max_symbols and t < T:
            logits = join_sess.run(None, {"enc": enc[:, t, :], "dec": dec})[0][0]
            if D:
                k = int(logits[:-D].argmax())
                skip = durations[int(logits[-D:].argmax())]
            else:
                k = int(logits.argmax())
                skip = 1 if k == blank else 0
            if k != blank:
                out.append(k)
                h, c = h2, c2
                dec, h2, c2 = dec_sess.run(None, {"token": np.array([[k]], np.int64), "h": h, "c": c})
            elif skip == 0:
                skip = 1
            symbols += 1
            t += skip
            again = skip == 0
        if again and symbols >= max_symbols:
            t += 1
    return out


def main() -> None:
    import nemo.collections.asr as nemo_asr
    from nemo.core.classes.common import typecheck

    typecheck.set_typecheck_enabled(False)

    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", default="out")
    ap.add_argument("--nemo-file", default="", help="checkpoint inside the repo (default: the first .nemo)")
    ap.add_argument("--att-context", default="auto", help="left,right frames for cache-aware encoders (auto = most right context)")
    ap.add_argument("samples", nargs="*")
    args = ap.parse_args()
    out = Path(args.out)
    (out / "onnx").mkdir(parents=True, exist_ok=True)

    local = Path(snapshot_download(args.model, allow_patterns=["*.md", "LICENSE*", "NOTICE*", "*.json"]))
    for f in local.iterdir():
        if f.is_file():
            shutil.copy(f, out / ("SOURCE_README.md" if f.name == "README.md" else f.name))

    # from_pretrained() only finds "<repo name>.nemo"; this repo names its checkpoint differently.
    files = HfApi().list_repo_files(args.model)
    print("repo files:", files)
    nemo = [args.nemo_file] if args.nemo_file else [f for f in files if f.endswith(".nemo")]
    if nemo:
        print("using", nemo[0])
        m = nemo_asr.models.ASRModel.restore_from(hf_hub_download(args.model, nemo[0]), map_location="cpu")
    else:
        m = nemo_asr.models.ASRModel.from_pretrained(args.model, map_location="cpu")
    m.eval()
    m.preprocessor.featurizer.dither = 0.0
    m.preprocessor.featurizer.pad_to = 0
    print("model class:", type(m).__name__)
    print("preprocessor:", json.dumps(dict(m.cfg.preprocessor), default=str))
    if hasattr(m.encoder, "set_default_att_context_size"):
        options = m.cfg.encoder.get("att_context_size")
        print("att_context_size options:", options)
        opts = [] if not options else [[int(v) for v in options]] if isinstance(options[0], int) else [[int(v) for v in o] for o in options]
        if args.att_context != "auto":
            ctx = [int(v) for v in args.att_context.split(",")]
        else:  # most right context = best offline accuracy
            ctx = max(opts, key=lambda o: (o[1], o[0])) if opts else [-1, -1]
        m.encoder.set_default_att_context_size(ctx)
        print("using att_context_size", ctx)
    if hasattr(m, "change_decoding_strategy"):
        dc = m.cfg.decoding
        dc.strategy = "greedy_batch"
        m.change_decoding_strategy(dc)
    extra = int(getattr(m.joint, "num_extra_outputs", 0) or 0)
    durations: list[int] = []
    if extra:  # TDT: the joint also predicts how many frames to skip
        for src in (m.cfg.get("model_defaults", {}).get("tdt_durations"), m.cfg.decoding.get("durations"),
                    m.cfg.get("loss", {}).get("tdt_kwargs", {}).get("durations")):
            if src:
                durations = [int(v) for v in src]
                break
        assert len(durations) == extra, f"joint has {extra} extra outputs but durations={durations}"
        print("TDT durations:", durations)
    blank = m.decoder.blank_idx
    assert getattr(m.decoder, "blank_as_pad", True), "decoder needs blank_as_pad so the SOS embedding is zeros"
    layers = m.decoder.pred_rnn_layers
    hidden = m.decoder.pred_hidden
    max_symbols = int(m.cfg.decoding.get("greedy", {}).get("max_symbols", 10) or 10)
    sub = int(getattr(m.encoder, "subsampling_factor", 8))
    frame_s = m.preprocessor.featurizer.hop_length / SR * sub
    print(f"blank={blank} pred layers={layers} hidden={hidden} max_symbols={max_symbols} frame={frame_s}s")

    # --- front end check against NeMo's own preprocessor (on the first sample, else noise)
    fe = MelFrontEnd(m.preprocessor.featurizer).eval()
    probe = np.fromfile(args.samples[0], dtype=np.float32) if args.samples else np.random.randn(SR * 5).astype(np.float32) * 0.1
    a = torch.from_numpy(probe)[None]
    al = torch.tensor([a.shape[1]])
    ref, ref_len = m.preprocessor(input_signal=a, length=al)
    mine, my_len = fe(a, al)
    diff = (ref[..., : int(ref_len[0])] - mine[..., : int(my_len[0])]).abs().max().item()
    print(f"front end vs NeMo: len {int(my_len[0])} vs {int(ref_len[0])}, max abs diff {diff:.2e}")
    assert int(my_len[0]) == int(ref_len[0]) and diff < 1e-2, "front end mismatch"

    enc_ref = m.encoder(audio_signal=ref, length=ref_len)[0]
    n = linearize_pointwise_convs(m.encoder)
    print(f"pointwise convs -> MatMul: {n}")

    enc = Encoder(m, fe).eval()
    dec = Decoder(m).eval()
    join = Joiner(m).eval()
    e_out, e_len = enc(a, al)
    d = (e_out - m.joint.project_encoder(enc_ref.transpose(1, 2))).abs().max().item()
    print(f"encoder wrapper vs NeMo: max abs diff {d:.2e}")
    assert d < 1e-2, "encoder wrapper mismatch"
    J = e_out.shape[-1]
    print(f"joint dim={J} encoder frames={int(e_len[0])}")

    onnx_dir = out / "onnx"
    export(enc, (a, al), onnx_dir / "encoder.onnx", ["audio", "audio_lens"], ["enc", "enc_lens"],
           {"audio": {1: "samples"}, "enc": {1: "frames"}})
    h0 = torch.zeros(layers, 1, hidden)
    export(dec, (torch.tensor([[blank]]), h0, h0), onnx_dir / "decoder.onnx", ["token", "h", "c"], ["dec", "h_out", "c_out"], None)
    export(join, (torch.zeros(1, J), torch.zeros(1, J)), onnx_dir / "joiner.onnx", ["enc", "dec"], ["logits"], None)

    for bits in (4, 8):
        q = MatMulNBitsQuantizer(onnx.load(str(onnx_dir / "encoder.onnx")), bits=bits, block_size=32, is_symmetric=True)
        q.process()
        onnx.save_model(q.model.model, str(onnx_dir / f"encoder_q{bits}.onnx"))
        print(f"quantized encoder -> q{bits}")

    # --- vocab
    tok = m.tokenizer
    V = tok.vocab_size
    pieces = [tok.ids_to_tokens([i])[0] for i in range(V)]
    assert blank == V, f"expected blank == vocab size, got blank={blank}, V={V}"
    vocab = {"pieces": pieces, "blank": blank, "frameSeconds": frame_s, "predLayers": layers, "predHidden": hidden,
             "maxSymbols": max_symbols, "durations": durations}
    (out / "vocab.json").write_text(json.dumps(vocab, ensure_ascii=False))

    # --- end-to-end check: NeMo transcribe vs greedy over our ONNX graphs
    opts = ort.SessionOptions()
    dec_s = ort.InferenceSession(str(onnx_dir / "decoder.onnx"), opts)
    join_s = ort.InferenceSession(str(onnx_dir / "joiner.onnx"), opts)
    results = {}
    for s in args.samples:
        audio = np.fromfile(s, dtype=np.float32)
        wav = Path(s).with_suffix(".wav")
        sf.write(wav, audio, SR)
        hyp = m.transcribe([str(wav)], batch_size=1, verbose=False)
        while isinstance(hyp, (list, tuple)):  # older NeMo returns (best, all) for transducers
            hyp = hyp[0]
        nemo_text = hyp.text if hasattr(hyp, "text") else str(hyp)
        row = {"nemo": nemo_text}
        for name in ("encoder.onnx", "encoder_q8.onnx", "encoder_q4.onnx"):
            es = ort.InferenceSession(str(onnx_dir / name), opts)
            ids = greedy(es, dec_s, join_s, audio, blank, layers, hidden, max_symbols, durations)
            row[name] = tok.ids_to_text(ids)
        results[s] = row
        print(json.dumps({s: row}, ensure_ascii=False, indent=1))
    (out / "python_check.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))

    for p in sorted(out.rglob("*")):
        if p.is_file():
            print(f"{p.stat().st_size / 1e6:10.1f} MB  {p.relative_to(out)}")


if __name__ == "__main__":
    main()
