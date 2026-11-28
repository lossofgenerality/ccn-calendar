#!/usr/bin/env python3
"""Build or read the one-cell release notebook kernel/ff_ccncalendarkernel.nb.

   build <code.txt> : write the notebook from plain code (one string per line, as the
                      front end stores a typed Input cell); @@UPDATED@@ becomes the UTC time.
   extract          : print the cell's code, to edit it in a scratch file outside the repository.
   check            : the cell holds no '*)' or '(*' outside comments, and its comments balance.
© Computational Classnotes · CC BY-NC-SA 4.0
"""
import re, sys, json, datetime, pathlib

NB = pathlib.Path(__file__).resolve().parent.parent / "kernel" / "ff_ccncalendarkernel.nb"

def wl_string(s):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'

def build(src):
    code = pathlib.Path(src).read_text(encoding="utf-8")
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M")
    code = code.replace("@@UPDATED@@", now).rstrip("\n")
    check_code(code)
    parts = []
    for i, line in enumerate(code.split("\n")):
        if i:
            parts.append('"\\n"')
        parts.append(wl_string(line))
    nb = 'Notebook[{Cell[BoxData[{' + ", ".join(parts) + '}], "Input"]}, CharacterEncoding -> "UTF8"]\n'
    NB.write_text(nb, encoding="utf-8")
    print(f"wrote {NB} ({len(code.splitlines())} lines, updated {now} UTC)")

def extract():
    nb = NB.read_text(encoding="utf-8")
    inner = nb[nb.index("BoxData[{") + 9: nb.rindex('}], "Input"]')]
    strings = re.findall(r'"((?:[^"\\]|\\.)*)"', inner)
    def unq(t):
        return re.sub(r'\\(.)', lambda m: m.group(1), t)
    out = "".join("\n" if t == "\\n" else unq(t) for t in strings)
    return out

def check_code(code):
    bare = re.sub(r"\(\*.*?\*\)", "", code, flags=re.S)
    if "*)" in bare or "(*" in bare:
        sys.exit("error: '*)' or '(*' outside a comment")
    if code.count("(*") != code.count("*)"):
        sys.exit("error: comments do not balance")

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    if cmd == "build":
        build(sys.argv[2])
    elif cmd == "extract":
        sys.stdout.write(extract())
    else:
        check_code(extract()); print("ok")
