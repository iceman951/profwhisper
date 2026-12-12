"""Find models on the Hugging Face Hub and print what a conversion needs: files, sizes, license, library, card head.

Usage: python hf_probe.py "<search terms, comma separated>" "<authors, comma separated>" "<exact repo ids>"
"""
import sys

from huggingface_hub import HfApi, hf_hub_download

api = HfApi()
terms = [t for t in sys.argv[1].split(",") if t] if len(sys.argv) > 1 else []
authors = [a for a in sys.argv[2].split(",") if a] if len(sys.argv) > 2 else []
exact = [r for r in sys.argv[3].split(",") if r] if len(sys.argv) > 3 else []

ids: dict[str, None] = {}
for t in terms:
    for m in api.list_models(search=t, limit=40):
        ids[m.id] = None
for a in authors:
    for m in api.list_models(author=a, limit=200):
        ids[m.id] = None
for r in exact:
    ids[r] = None

print("== found", len(ids))
for i in ids:
    print(" ", i)

for i in ids:
    print(f"\n==================== {i}")
    try:
        info = api.model_info(i, files_metadata=True)
    except Exception as e:  # gated / private
        print("  info error:", e)
        continue
    card = info.card_data.to_dict() if info.card_data else {}
    print("  license:", card.get("license"), card.get("license_name") or "", "| library:", info.library_name,
          "| pipeline:", info.pipeline_tag, "| gated:", info.gated, "| downloads:", info.downloads)
    print("  tags:", [t for t in (info.tags or []) if not t.startswith(("region:", "endpoints"))][:20])
    for s in info.siblings or []:
        size = (s.size or 0) / 1e6
        print(f"  {size:10.1f} MB  {s.rfilename}")
    try:
        refs = api.list_repo_refs(i)
        print("  branches:", [b.name for b in refs.branches], "tags:", [t.name for t in refs.tags])
    except Exception:
        pass
    try:
        readme = open(hf_hub_download(i, "README.md"), encoding="utf-8").read()
        print("  ---- README (head)")
        for line in readme.splitlines()[:70]:
            print("  |", line[:200])
    except Exception as e:
        print("  no README:", e)
