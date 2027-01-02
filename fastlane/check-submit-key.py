#!/usr/bin/env python3
"""審査に出せる鍵を読むのが、ios-appstore.yml の prepare と submit だけで、どちらも Environment「app-store」を使うかを見る (#298)。

この鍵は提出も公開もできるので、読む所を増やさない。名前を書かずに全部の鍵を渡す書き方も、ほかの所では止める。
GitHub は run の中のコメントの ${{ }} も展開するので、コメントも外さずに見る(説明でも、この鍵の名前と丸ごとの書き方は書かない)。
ios-appstore.yml の初めと、npm run check で動く。
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE, JOBS, ENVIRONMENT = ".github/workflows/ios-appstore.yml", {"prepare", "submit"}, "app-store"
# 名前を書いて読む / secrets の後が「.名前」でない式(丸ごと・名前の組み立て) / 呼んだ先に全部渡す
READS = re.compile(
    r"""APPSTORE_SUBMIT|\bsecrets\s*(?:[)\[,|&=!}]|\.\s*\*)|\bsecrets["']?\s*:\s*["']?inherit\b""", re.I)


def jobs_by_line(text):
    """行ごとの job の名前。読めない形の見出しは None(= 許さない)"""
    section, job, names = None, None, []
    for line in text.splitlines():
        if re.match(r"[^\s#]", line):
            section, job = line.split(":")[0].strip("\"' "), None
        elif re.match(r"  [^\s#]", line):
            head = re.match(r"""  (["']?)([\w-]+)\1\s*:""", line)
            job = head[2] if head and section == "jobs" else None
        names.append(job)
    return names


def problems(root=ROOT):
    found = []
    for path in sorted((root / ".github").rglob("*.y*ml")):
        text, name = path.read_text(encoding="utf-8"), path.relative_to(root).as_posix()
        lines, jobs = text.splitlines(), jobs_by_line(text)
        for read in READS.finditer(text):
            at = text.count("\n", 0, read.start())
            if not (name == FILE and jobs[at] in JOBS):
                found.append(f"{name}:{at + 1}: 審査に出せる鍵を読める(読んでよいのは ios-appstore.yml の {'・'.join(sorted(JOBS))} だけ)")
        if name == FILE:
            for job in sorted(JOBS):
                own = [line for line, owner in zip(lines, jobs) if owner == job]
                for need in (f"    environment: {ENVIRONMENT}", "    if: github.ref == 'refs/heads/main' && inputs.action == '%s'" % job):
                    if own.count(need) != 1:
                        found.append(f"{name}: {job} に「{need.strip()}」が無い")
    return found


if __name__ == "__main__":
    bad = problems()
    if bad:
        sys.exit("\n".join(bad))
    print("check-submit-key: OK")
