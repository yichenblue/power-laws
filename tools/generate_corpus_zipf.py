#!/usr/bin/env python
"""Export empirical GPT-2 token rank-frequency curves for the frozen 124M corpora.

Run from the enclosing repository with ./.venv/bin/python.
The default build needs only the bundled token-ID counts and provenance.
--refresh reads and verifies the original frozen training bins; it never downloads.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import time
from pathlib import Path

import numpy as np


SITE = Path(__file__).resolve().parents[1]
WORKSPACE = SITE.parents[2]
SOURCE = SITE / "source/data/corpus-zipf"
DESTINATION = SITE / "dist/assets/data/corpus-zipf.json"
VOCAB_SIZE = 50257
EOT_ID = 50256
CHUNK_BYTES = 16 * 1024 * 1024
DATASETS = (
    {
        "id": "owt", "title": "OpenWebText",
        "bin": ".worktrees/nanogpt30m-e2e-sgd-rpath-factorization-v001/data/openwebtext-cooldown-2p5b-v001/pretrain_train.bin",
        "manifest": ".worktrees/nanogpt30m-e2e-sgd-rpath-factorization-v001/data/openwebtext-cooldown-2p5b-v001/metadata.json",
        "sha256": "d718aa14fa180720cf27afe9457b9c2c0b9cc4bed3fbe4839de98b167dc61668",
        "dataset": "Skylion007/openwebtext",
        "revision": "79d93d786212f7344586290adb811d4ae6a1762c",
    },
    {
        "id": "fineweb", "title": "FineWeb",
        "bin": "iclr2027/experiments/data/fineweb-sample-10bt-2p5b-v001/pretrain_train.bin",
        "manifest": "iclr2027/experiments/data/fineweb-sample-10bt-2p5b-v001/frozen_data_manifest.json",
        "sha256": "57047cafb45ef6c8016a2bdc9878b9f13eef472437dbbcb77cb993d64266b620",
        "dataset": "HuggingFaceFW/fineweb", "subset": "sample-10BT",
        "revision": "9bb295ddab0e05d785b879661af7260fed5140fc",
    },
    {
        "id": "pes2o", "title": "peS2o",
        "bin": "iclr2027/experiments/data/pes2o-v2-s2orc-2p5b-v001/pretrain_train.bin",
        "manifest": "iclr2027/experiments/data/pes2o-v2-s2orc-2p5b-v001/frozen_data_manifest.json",
        "sha256": "52fdf59181ba94e920e297e17389fab14cdf1844402b9deece9e2a3ef7c8de4a",
        "dataset": "allenai/peS2o", "subset": "v2/s2orc",
        "revision": "636a503e44a3ca1b58e01fb61eab0825cd574de0",
    },
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for data in iter(lambda: handle.read(CHUNK_BYTES), b""):
            digest.update(data)
    return digest.hexdigest()


def validate_counts(counts: np.ndarray, token_count: int) -> None:
    if counts.shape != (VOCAB_SIZE,) or counts.dtype.kind not in "iu":
        raise ValueError("Invalid token-ID count vector")
    if np.any(counts < 0) or int(counts.sum()) != token_count:
        raise ValueError("Token count total does not match the corpus")
    if token_count != 2_500_000_256 or int(counts[EOT_ID]) == 0:
        raise ValueError("Unexpected corpus size or missing document separators")


def refresh() -> None:
    SOURCE.mkdir(parents=True, exist_ok=True)
    sources = []
    for info in DATASETS:
        path, manifest_path = WORKSPACE / info["bin"], WORKSPACE / info["manifest"]
        manifest = json.loads(manifest_path.read_text())
        artifacts = manifest.get("identity", manifest)["artifacts"]
        identity = artifacts["pretrain_train"]
        if identity["sha256"] != info["sha256"] or path.stat().st_size != identity["bytes"]:
            raise ValueError(f"Frozen source identity changed: {info['id']}")
        started = time.perf_counter()
        print(f"Counting {info['title']}: {path.stat().st_size:,} bytes", flush=True)
        counts = np.zeros(VOCAB_SIZE, dtype=np.int64)
        digest = hashlib.sha256()
        total = 0
        with path.open("rb") as handle:
            while data := handle.read(CHUNK_BYTES):
                if len(data) % 2:
                    raise ValueError("Incomplete uint16 token")
                digest.update(data)
                tokens = np.frombuffer(data, dtype="<u2")
                if tokens.size and int(tokens.max()) >= VOCAB_SIZE:
                    raise ValueError("Out-of-vocabulary GPT-2 token ID")
                counts += np.bincount(tokens, minlength=VOCAB_SIZE)
                total += tokens.size
        if digest.hexdigest() != info["sha256"]:
            raise ValueError(f"Training corpus checksum mismatch: {info['id']}")
        validate_counts(counts, total)
        checks = {"source_sha256_verified": True, "count_sum_matches_source": True,
                  "token_ids_in_gpt2_vocabulary": True}
        if info["id"] == "fineweb":
            previous = WORKSPACE / "iclr2027/experiments/experiments/results/fineweb-real-zipf-pilot-v001/token_counts.npz"
            if previous.exists():
                with np.load(previous, allow_pickle=False) as cached:
                    if not np.array_equal(counts, cached["source"]):
                        raise ValueError("FineWeb count differs from independent earlier census")
                checks["independent_fineweb_census_exact_match"] = True
                checks["independent_fineweb_census_source"] = str(previous.relative_to(WORKSPACE))
                checks["independent_fineweb_census_sha256"] = sha256(previous)
        out = SOURCE / f"{info['id']}.npz"
        np.savez_compressed(out, token_id_counts=counts)
        sources.append({
            **info, "bytes": path.stat().st_size, "tokenCount": total,
            "observedTypes": int(np.count_nonzero(counts)), "eotCount": int(counts[EOT_ID]),
            "manifest_sha256": sha256(manifest_path),
            "count_file": out.name, "count_file_sha256": sha256(out), "checks": checks,
        })
        print(f"  verified {total:,} tokens, {np.count_nonzero(counts):,} types in {time.perf_counter()-started:.1f}s", flush=True)
    provenance = {
        "schema": "corpus-zipf-counts-v1", "date": "2026-11-30",
        "tokenizer": "GPT-2", "vocabularySize": VOCAB_SIZE,
        "eotIncluded": True, "eotTokenId": EOT_ID,
        "population": "Complete frozen 2.5B-token training corpus for each 124M experiment, not the entire public dataset and not a new sample.",
        "encoding": "little-endian uint16 token IDs; encode_ordinary(text) followed by one EOT per complete document",
        "method": "Exact chunked token-ID census; SHA256 computed over the same complete byte stream. Frequency is count divided by all tokens including EOT. Rank is descending count, with token ID as tie-breaker; zero-count types are omitted from the log-log plot.",
        "claim": "Empirical token rank-frequency distribution; neither a fitted power-law exponent nor a measurement of q_K.",
        "sources": sources,
    }
    (SOURCE / "provenance.json").write_text(json.dumps(provenance, indent=2, ensure_ascii=False) + "\n")


def export_bytes() -> bytes:
    provenance_path = SOURCE / "provenance.json"
    provenance = json.loads(provenance_path.read_text())
    datasets = []
    for info in provenance["sources"]:
        source = SOURCE / info["count_file"]
        if sha256(source) != info["count_file_sha256"]:
            raise ValueError(f"Bundled count checksum mismatch: {info['id']}")
        with np.load(source, allow_pickle=False) as saved:
            counts = saved["token_id_counts"]
        validate_counts(counts, info["tokenCount"])
        token_ids = np.arange(VOCAB_SIZE)
        order = np.lexsort((token_ids, -counts))
        positive = counts[order][counts[order] > 0]
        if positive.size != info["observedTypes"] or np.any(np.diff(positive) > 0):
            raise ValueError("Rank ordering or observed type count changed")
        datasets.append({"id": info["id"], "title": info["title"],
                         "tokenCount": info["tokenCount"], "observedTypes": info["observedTypes"],
                         "sortedCounts": positive.tolist()})
    result = {
        "schema": "corpus-zipf-v1", "datasets": datasets,
        "meta": {
            "tokenizer": "GPT-2", "vocabularySize": VOCAB_SIZE,
            "eotIncluded": True, "eotTokenId": EOT_ID,
            "population": provenance["population"], "method": provenance["method"],
            "claim": provenance["claim"], "auditpassed": True,
            "provenance_sha256": sha256(provenance_path),
            "sources": [{key: info[key] for key in ("id", "bin", "sha256", "dataset", "revision", "manifest", "manifest_sha256", "count_file_sha256")} for info in provenance["sources"]],
        },
    }
    return (json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Recount the original frozen training bins before exporting")
    parser.add_argument("--verify", action="store_true", help="Compare the deterministic export with the bundled JSON without writing")
    args = parser.parse_args()
    if args.refresh:
        refresh()
    data = export_bytes()
    if args.verify:
        if DESTINATION.read_bytes() != data:
            raise ValueError("Exported JSON differs from the bundled data")
        print(f"Verified corpus-zipf.json: 3 datasets, {len(data):,} bytes")
    else:
        DESTINATION.parent.mkdir(parents=True, exist_ok=True)
        DESTINATION.write_bytes(data)
        print(f"Wrote {DESTINATION.relative_to(SITE)}: {len(data):,} bytes")


if __name__ == "__main__":
    main()
