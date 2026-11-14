"""Upload development seed files to their private Supabase Storage paths."""
import hashlib
from pathlib import Path
import sys

from app.core.config import Settings
from app.services.storage import storage_client

ASSET = Path(__file__).resolve().parents[1] / "supabase" / "seed" / "assets" / "gringotts-transactions.csv"
PATH = "round-1/gringotts-transactions.csv"
EXPECTED_SHA256 = "2254010f87bf27bfd897c8a905fd67f30b79d3e3c620843c3cf8bbf24174f827"


def main() -> int:
    payload = ASSET.read_bytes()
    if hashlib.sha256(payload).hexdigest() != EXPECTED_SHA256:
        print("Development dataset checksum does not match its tracked metadata.", file=sys.stderr)
        return 1
    try:
        bucket = storage_client(Settings()).storage.from_("finquest-datasets")
        bucket.upload(PATH, payload, {"content-type": "text/csv", "upsert": "true"})
        downloaded = bucket.download(PATH)
        if hashlib.sha256(bytes(downloaded)).hexdigest() != EXPECTED_SHA256:
            raise ValueError("remote checksum mismatch")
    except Exception:
        print("Dataset upload or verification failed. Check the server-only Supabase key and Storage configuration.", file=sys.stderr)
        return 1
    print(f"Uploaded and verified finquest-datasets/{PATH} ({len(payload)} bytes).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
