"""Check GitHub metadata only. Never download a database archive."""
import json
from pathlib import Path
from datetime import datetime, timezone, timedelta


def check(run, jobs, artifacts, now):
    age = now - datetime.fromisoformat(run["created_at"].replace("Z", "+00:00"))
    if not timedelta() <= age <= timedelta(hours=36):
        raise SystemExit("No successful backup within 36 hours.")
    if not any(step["name"].startswith("Recovery drill") and step["conclusion"] == "success"
               for job in jobs for step in job["steps"]):
        raise SystemExit("Missing successful recovery drill.")
    name = f"mds-backup-{run['id']}"
    if not any(a["name"] in (name, f"{name}-{run['run_attempt']}") and
               not a["expired"] and a["size_in_bytes"] > 0 for a in artifacts):
        raise SystemExit("Backup missing, empty or expired.")
    print(f"Verified recovery run {run['id']} is {age} old.")


if __name__ == "__main__":
    check(json.loads(Path("runs.json").read_text())["workflow_runs"][0],
          json.loads(Path("jobs.json").read_text())["jobs"],
          json.loads(Path("artifacts.json").read_text())["artifacts"],
          datetime.now(timezone.utc))
