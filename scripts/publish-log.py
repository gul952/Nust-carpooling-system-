#!/usr/bin/env python3
"""Publish a scrubbed workflow log to the private `ci-logs` branch via the GitHub
Contents API. Usage: publish-log.py <name> <file>. Needs GH_TOKEN and GITHUB_REPOSITORY.
Never fails the workflow: logging is best-effort."""
import base64, json, os, re, sys, urllib.error, urllib.request

name, path = sys.argv[1], sys.argv[2]
token, repo = os.environ["GH_TOKEN"], os.environ["GITHUB_REPOSITORY"]
api = f"https://api.github.com/repos/{repo}"
BRANCH = "ci-logs"

def call(method, url, body=None):
    req = urllib.request.Request(
        url, method=method, data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
                 "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            txt = r.read().decode()
            return r.status, json.loads(txt) if txt else {}
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode()[:300]}

if not os.path.exists(path):
    print("no log file; skipping"); sys.exit(0)

text = open(path, errors="replace").read()
text = re.sub(r"postgres(?:ql)?://\S+", "postgres://***", text)  # scrub connection strings
text = re.sub(r"npg_[A-Za-z0-9]+", "***", text)                  # scrub Neon passwords
text = re.sub(r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.neon\.tech", "<neon-host>", text)  # hide the DB host name
text = text[-60000:]

# Ensure the branch exists (create from the default branch head if not).
status, _ = call("GET", f"{api}/git/ref/heads/{BRANCH}")
if status == 404:
    _, repo_info = call("GET", api)
    _, head = call("GET", f"{api}/git/ref/heads/{repo_info['default_branch']}")
    call("POST", f"{api}/git/refs", {"ref": f"refs/heads/{BRANCH}", "sha": head["object"]["sha"]})

file_url = f"{api}/contents/{name}.log"
status, existing = call("GET", f"{file_url}?ref={BRANCH}")
body = {"message": f"log: {name}", "branch": BRANCH,
        "content": base64.b64encode(text.encode()).decode()}
if status == 200 and "sha" in existing:
    body["sha"] = existing["sha"]
status, resp = call("PUT", file_url, body)
print(f"publish-log: HTTP {status}", "" if status < 300 else resp)
sys.exit(0)
