#!/usr/bin/env python3
"""重い作業（全テスト、ビルドなど）の順番待ち。全プロジェクト共通 版1

使い方:
  python3 heavy.py --need 2600 --name 全テスト -- ./gradlew test
  python3 heavy.py --status

同じ機械の全利用者で、同時に動くのは MAX_RUN 個まで。来た順に始める。
始める前に、空きメモリが --need（MB）以上あるかも見る。
待つ時間の上限（--wait-max 分）を過ぎたら、動かさずに終了コード 75 で終わる。
終わったあとに残した裏の処理は、2個の中に数えない。残さないこと。
動かす時間の上限は「-- timeout 3600 コマンド」のように中に付ける（待ち時間を含めないため）。
"""
import argparse, fcntl, getpass, json, os, signal, subprocess, sys, time

MAX_RUN = 2        # 同時に動かす数
SETTLE = 300       # 始めてからこの秒数は、メモリを使い切る前とみて必要量を空きから引く
POLL = 10          # 見直す間隔（秒）
GRACE = 10         # 止める合図のあと、強制終了までの秒数
LOCK_WAIT = 60     # 置き場のロックを待つ上限（秒）
DIR = os.environ.get("HEAVY_DIR", "/var/tmp/heavy-queue")


def mem_mb(key="MemAvailable"):
    with open("/proc/meminfo") as f:
        for line in f:
            if line.startswith(key + ":"):
                return int(line.split()[1]) // 1024
    return 0


class Mutex:
    """置き場のフォルダそのものをロックして、札の読み書きを1人ずつにする。"""
    def __enter__(self):
        try:
            os.mkdir(DIR)
            os.chmod(DIR, 0o1777)
        except FileExistsError:
            pass
        self.fd = os.open(DIR, os.O_RDONLY | os.O_DIRECTORY)
        end = time.time() + LOCK_WAIT
        while True:
            try:
                return fcntl.flock(self.fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                if time.time() > end:
                    print(f"[heavy] 置き場のロックが{LOCK_WAIT}秒取れない", file=sys.stderr)
                    sys.exit(75)
                time.sleep(0.05)

    def __exit__(self, *_):
        os.close(self.fd)


def tickets():
    """生きている札を来た順に返す。持ち主が死んだ札はロックが外れているので数えない。"""
    out = []
    for name in sorted(os.listdir(DIR)):
        if not name.endswith(".json"):
            continue
        path = os.path.join(DIR, name)
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        except OSError:
            continue
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError:
                t = json.loads(os.read(fd, 4096))
                if not valid(t):
                    continue
                t["file"] = name
                out.append(t)
            else:
                try:
                    os.unlink(path)   # 自分の古い札だけ消せる
                except OSError:
                    pass
        except (ValueError, RecursionError, OSError):
            pass
        finally:
            os.close(fd)
    return out


def valid(t):
    return (isinstance(t, dict) and t.get("state") in ("waiting", "running")
            and all(type(t.get(k)) in (int, float) and t[k] >= 0 for k in ("need", "queued", "started"))
            and all(isinstance(t.get(k), str) for k in ("user", "name")))


def session_pids(sid):
    out = []
    for p in filter(str.isdigit, os.listdir("/proc")):
        try:
            with open(f"/proc/{p}/stat", errors="replace") as f:
                v = f.read().rpartition(")")[2].split()
        except OSError:
            continue
        if int(v[3]) == sid and v[0] != "Z":
            out.append(int(p))
    return out


def kill_session(sid, sig):
    for p in session_pids(sid):
        try:
            os.kill(p, sig)
        except OSError:
            pass


def save(fd, data):
    os.ftruncate(fd, 0)
    os.pwrite(fd, json.dumps(data, ensure_ascii=False).encode(), 0)


def can_start(me, live, now, avail):
    running = [t for t in live if t["state"] == "running"]
    waiting = [t for t in live if t["state"] == "waiting"]
    if not waiting or waiting[0]["file"] != me:
        return False, "前に待っている人がいる"
    if len(running) >= MAX_RUN:
        return False, f"{len(running)}個が動いている"
    free = avail - sum(t["need"] for t in running if now - t["started"] < SETTLE)
    if free < waiting[0]["need"]:
        return False, f"メモリ待ち（使える空き {free}MB、必要 {waiting[0]['need']}MB）"
    return True, ""


def status():
    with Mutex():
        live = tickets()
    now = time.time()
    print(f"空き {mem_mb()}MB、同時に {MAX_RUN} 個まで")
    for t in live:
        since = t["started"] if t["state"] == "running" else t["queued"]
        label = "動作中" if t["state"] == "running" else "待ち"
        print(f"{label} {t['user']} {t['name']} {t['need']}MB {int((now - since) / 60)}分")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--status", action="store_true")
    p.add_argument("--need", type=int, help="要る空きメモリ（MB）")
    p.add_argument("--name", default="重い作業")
    p.add_argument("--wait-max", type=float, default=60, help="待つ上限（分）")
    p.add_argument("cmd", nargs=argparse.REMAINDER)
    a = p.parse_args()
    if a.status:
        return status()
    cmd = a.cmd[1:] if a.cmd[:1] == ["--"] else a.cmd
    if not cmd or not a.need or a.need <= 0:
        p.error("--need と、-- のあとのコマンドが要る")
    if a.need > mem_mb("MemTotal"):
        p.error("--need が、この機械の全部のメモリより多い")

    if os.environ.get("HEAVY_HELD"):
        os.execvp(cmd[0], cmd)   # 外側で順番を取っているので、並び直さない
    user = getpass.getuser()
    t = {"user": user, "name": a.name[:60].encode(errors="replace").decode(),
         "need": a.need, "state": "waiting", "queued": time.time(), "started": 0}
    with Mutex():
        me = f"{time.time_ns():020d}-{user}-{os.getpid()}.json"
        path = os.path.join(DIR, me)
        fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_EXCL, 0o644)
        os.fchmod(fd, 0o644)
        fcntl.flock(fd, fcntl.LOCK_EX)
        save(fd, t)

    child = None
    starting = False
    got = []

    def stop(sig, _):
        if child is None and not starting:
            try:
                os.unlink(path)
            except OSError:
                pass
            os._exit(128 + sig)
        got.append(sig)
        if child is not None:
            kill_session(child.pid, sig)
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    if signal.getsignal(signal.SIGHUP) != signal.SIG_IGN:
        signal.signal(signal.SIGHUP, stop)

    last = None
    try:
        while True:
            with Mutex():
                now = time.time()
                ok, why = can_start(me, tickets(), now, mem_mb())
                if ok:
                    t.update(state="running", started=now)
                    save(fd, t)
                    break
            if now - t["queued"] > a.wait_max * 60:
                print(f"[heavy] {a.wait_max:g}分待っても始められない: {why}", file=sys.stderr)
                return 75
            key = why.split("（")[0]
            if key != last:
                print(f"[heavy] 待ち: {why}", file=sys.stderr, flush=True)
                last = key
            time.sleep(POLL)
        print(f"[heavy] 開始（待ち {int(now - t['queued'])}秒）", file=sys.stderr, flush=True)
        starting = True
        try:
            child = subprocess.Popen(cmd, start_new_session=True, pass_fds=(fd,),
                                     env={**os.environ, "HEAVY_HELD": "1"})
        except OSError as e:
            print(f"[heavy] 始められない: {e}", file=sys.stderr)
            return 127
        if got:
            kill_session(child.pid, got[-1])
        end = None
        while child.poll() is None or (got and session_pids(child.pid)):
            if got:   # 止める合図のあと、GRACE 秒たっても残るものは強制終了
                end = end or time.time() + GRACE
                if time.time() > end:
                    kill_session(child.pid, signal.SIGKILL)
            time.sleep(0.2)
        rc = child.returncode
        return rc if rc >= 0 else 128 - rc
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass


if __name__ == "__main__":
    sys.exit(main())
