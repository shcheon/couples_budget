"""부부 가계부 백엔드 — Supabase(commonDB) budget_entries 테이블과 통신한다.

페이지는 이 백엔드를 fetch("api/...")로 부르고, GitHub/브라우저에서 파일만 연
경우에는 페이지가 Supabase REST를 직접 부른다. 두 경로 모두 같은 DB를 본다.
"""
import os
import random
import re
import string
import time
from datetime import datetime, timezone

import requests
from flask import Flask, jsonify, request

SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://kerajdixknoosmqlbmgi.supabase.co").rstrip("/")
SUPABASE_KEY = os.environ.get(
    "SUPABASE_KEY", "sb_publishable_4AKCex__7A44oZdNKWtpKg_2vTqu0YX"
)
TABLE = SUPABASE_URL + "/rest/v1/budget_entries"
HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": "Bearer " + SUPABASE_KEY,
    "Content-Type": "application/json",
}
SELECT = "id,tx_type,amount,tx_date,person,category,memo,created_at"
ORDER = "tx_date.desc,id.asc"
TIMEOUT = 8

PEOPLE = ("승현", "세린")
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

app = Flask(__name__)
app.config["JSON_AS_ASCII"] = False


def fail(message, status=400, **extra):
    body = {"ok": False, "error": message}
    body.update(extra)
    return jsonify(body), status


def to_entry(row):
    """Supabase row -> 페이지가 쓰는 내역 모양."""
    created = 0
    raw = row.get("created_at")
    if raw:
        try:
            txt = str(raw).replace("Z", "+00:00")
            created = int(datetime.fromisoformat(txt).timestamp() * 1000)
        except Exception:
            created = 0
    return {
        "id": str(row.get("id") or ""),
        "type": "income" if row.get("tx_type") == "income" else "expense",
        "amount": int(row.get("amount") or 0),
        "author": row.get("person") or PEOPLE[0],
        "category": row.get("category") or "",
        "date": str(row.get("tx_date") or "")[:10],
        "memo": row.get("memo") or "",
        "created": created,
    }


def fetch_entries():
    resp = requests.get(
        TABLE, params={"select": SELECT, "order": ORDER}, headers=HEADERS, timeout=TIMEOUT
    )
    resp.raise_for_status()
    rows = resp.json()
    entries = [to_entry(r) for r in rows if r.get("id")]
    return entries


def clean_entry(data):
    """페이지가 보낸 내역을 검사해 DB row로 바꾼다. 잘못됐으면 (None, 이유)."""
    if not isinstance(data, dict):
        return None, "bad_body"

    try:
        amount = int(str(data.get("amount", "")).replace(",", "").strip())
    except Exception:
        return None, "bad_amount"
    if amount <= 0 or amount > 999999999999:
        return None, "bad_amount"

    date = str(data.get("date") or "").strip()
    if not DATE_RE.match(date):
        return None, "bad_date"
    try:
        if not (2000 <= int(date[:4]) <= 2100):
            return None, "bad_date"
        datetime.strptime(date, "%Y-%m-%d")
    except Exception:
        return None, "bad_date"

    tx_type = "income" if data.get("type") == "income" else "expense"

    person = str(data.get("author") or "").strip()
    if person not in PEOPLE:
        person = PEOPLE[0]

    category = re.sub(r"\s+", " ", str(data.get("category") or "")).strip()[:20]
    if not category:
        category = "급여" if tx_type == "income" else "기타"

    memo = re.sub(r"\s+", " ", str(data.get("memo") or "")).strip()[:80]

    entry_id = str(data.get("id") or "").strip()
    if entry_id and not ID_RE.match(entry_id):
        return None, "bad_id"
    if not entry_id:
        entry_id = "tx_%d_%s" % (
            int(time.time() * 1000),
            "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(6)),
        )

    created = data.get("created")
    try:
        created_ms = int(created) if created else 0
    except Exception:
        created_ms = 0
    when = (
        datetime.fromtimestamp(created_ms / 1000, tz=timezone.utc)
        if created_ms > 0
        else datetime.now(timezone.utc)
    )

    row = {
        "id": entry_id,
        "tx_type": tx_type,
        "amount": amount,
        "tx_date": date,
        "person": person,
        "category": category,
        "memo": memo,
        "created_at": when.isoformat(),
    }
    return row, None


@app.get("/api/load")
def load():
    """앱이 미니앱을 열 때 처음 부르는 경로. 전체 내역을 고정된 순서로 돌려준다."""
    try:
        entries = fetch_entries()
    except Exception as exc:  # 네트워크·Supabase 오류
        return fail("supabase_unreachable", 502, detail=str(exc)[:200])
    return jsonify(entries=entries, count=len(entries))


@app.get("/api/entries")
def list_entries():
    """페이지가 화면에 다시 돌아올 때(visibilitychange) 부르는 경로."""
    return load()


@app.post("/api/entries")
def save_entry():
    row, why = clean_entry(request.get_json(silent=True))
    if row is None:
        return fail(why or "bad_entry", 400)

    try:
        resp = requests.post(
            TABLE,
            params={"on_conflict": "id"},
            headers=dict(HEADERS, Prefer="resolution=merge-duplicates,return=representation"),
            json=[row],
            timeout=TIMEOUT,
        )
        if resp.status_code >= 300:
            return fail("supabase_rejected", 502, detail=resp.text[:200])
        saved = resp.json()
    except Exception as exc:
        return fail("supabase_unreachable", 502, detail=str(exc)[:200])

    entry = to_entry(saved[0]) if saved else to_entry(row)
    return jsonify(ok=True, entry=entry)


@app.delete("/api/entries/<entry_id>")
def delete_entry(entry_id):
    if not ID_RE.match(entry_id or ""):
        return fail("bad_id", 400)
    try:
        resp = requests.delete(
            TABLE,
            params={"id": "eq." + entry_id},
            headers=dict(HEADERS, Prefer="return=representation"),
            timeout=TIMEOUT,
        )
        if resp.status_code >= 300:
            return fail("supabase_rejected", 502, detail=resp.text[:200])
        removed = resp.json()
    except Exception as exc:
        return fail("supabase_unreachable", 502, detail=str(exc)[:200])
    return jsonify(ok=True, deleted=len(removed) if isinstance(removed, list) else 1)
