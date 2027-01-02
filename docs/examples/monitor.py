"""Local, cookie-free Kira probe. Emits aggregate JSON and exits 1 on alerts."""
import argparse
import http.client
import json
from pathlib import Path
import shutil
import time


def sample(port, storage, marker):
    start = time.monotonic()
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    status = 0
    ready = False
    try:
        connection.request("GET", "/api", headers={"Connection": "close"})
        response = connection.getresponse()
        status = response.status
        ready = status == 200 and json.loads(response.read(128)) == {"setup": False}
    except (OSError, ValueError, http.client.HTTPException):
        pass
    finally:
        connection.close()
    elapsed = round(1000 * (time.monotonic() - start))
    alerts = []
    if not ready:
        alerts.append("workspace_unavailable")
    if elapsed > 2000:
        alerts.append("slow_probe")
    free = None
    try:
        disk = shutil.disk_usage(storage)
        free = round(100 * disk.free / disk.total, 2)
        if free < 15:
            alerts.append("low_disk")
    except (OSError, ZeroDivisionError):
        alerts.append("storage_unknown")
    age = None
    try:
        age = int(time.time() - marker.stat().st_mtime)
        if age < 0 or age > 26 * 3600:
            alerts.append("backup_stale")
    except OSError:
        alerts.append("backup_unknown")
    return dict(ready=ready, http_status=status, latency_ms=elapsed,
                free_pct=free, verified_backup_age_s=age, alerts=alerts)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("storage", type=Path)
    parser.add_argument("marker", type=Path)
    parser.add_argument("--port", type=int, default=3000)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("invalid port")
    result = sample(args.port, args.storage, args.marker)
    print(json.dumps(result))
    raise SystemExit(int(bool(result["alerts"])))
