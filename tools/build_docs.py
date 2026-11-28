#!/usr/bin/env python3
"""Write docs/*.html from docs/*.md with pandoc (the HTML the page links to).
© Computational Classnotes · CC BY-NC-SA 4.0"""
import subprocess, pathlib
D = pathlib.Path(__file__).resolve().parent.parent / "docs"
CSS = """<style>body{font:16px/1.55 "IBM Plex Sans",system-ui,sans-serif;color:#17202b;max-width:900px;margin:0 auto;padding:24px 20px 60px}
h1,h2,h3{font-family:"Bricolage Grotesque",system-ui,sans-serif}h2{border-bottom:3px solid #fa8f2b;padding-bottom:4px;margin-top:2em}
img{max-width:100%;border:1px solid #e1e4ea;border-radius:10px}table{border-collapse:collapse}td,th{border:1px solid #e1e4ea;padding:4px 8px;vertical-align:top}
code{background:#f6f7f9;padding:1px 4px;border-radius:4px}pre{background:#f6f7f9;padding:10px;border-radius:8px;overflow:auto}a{color:#a35206}
.brand{display:flex;gap:10px;align-items:center;font-family:"Bricolage Grotesque",sans-serif;font-weight:700}.brand b{background:#fa8f2b;border-radius:8px;padding:6px 7px;font-size:13px}.brand span em{font-style:normal;color:#a35206}
@font-face{font-family:"IBM Plex Sans";src:url(../fonts/ibm-plex-sans-latin-400-normal.woff2)}@font-face{font-family:"IBM Plex Sans";font-weight:600;src:url(../fonts/ibm-plex-sans-latin-600-normal.woff2)}
@font-face{font-family:"Bricolage Grotesque";font-weight:700;src:url(../fonts/bricolage-grotesque-latin-700-normal.woff2)}
@media(max-width:600px){table img{min-width:70px}}</style>"""
HEAD = '<div class="brand"><b>CCN</b><span>Computational <em>Classnotes</em></span></div>'
for md in ["user-guide", "api", "deployment", "architecture"]:
    src = D / f"{md}.md"
    hdr = D / ".head.html"; hdr.write_text(CSS); before = D / ".before.html"; before.write_text(HEAD)
    title = src.read_text().split("\n# ", 1)[-1].split("\n", 1)[0] if not src.read_text().startswith("# ") else src.read_text()[2:].split("\n", 1)[0]
    subprocess.run(["pandoc", str(src), "-s", "-o", str(D / f"{md}.html"), "-H", str(hdr), "-B", str(before),
                    "--variable", "pagetitle=" + title, "-V", "lang=en-GB", "--toc", "--toc-depth=2"], check=True)
    hdr.unlink(); before.unlink()
    print("wrote", md + ".html")
