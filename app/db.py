import json
import os
import sqlite3
import time

con = sqlite3.connect(
    os.getenv("DB_PATH", "ops.db"), check_same_thread=False, isolation_level=None
)
for t in ("workflows", "runs", "outbox"):
    con.execute(f"create table if not exists {t}(id text primary key, data text)")


def save(table, obj):
    con.execute(
        f"insert or replace into {table} values(?,?)", (obj["id"], json.dumps(obj))
    )
    return obj


def get(table, key):
    row = con.execute(f"select data from {table} where id=?", (key,)).fetchone()
    return json.loads(row[0]) if row else None


def all_(table):
    return [
        json.loads(r[0])
        for r in con.execute(f"select data from {table} order by rowid desc")
    ]


def delete(table, key):
    con.execute(f"delete from {table} where id=?", (key,))


def log(run, message, level="info"):
    run.setdefault("logs", []).append(
        {"t": time.time(), "level": level, "message": message}
    )
    save("runs", run)
