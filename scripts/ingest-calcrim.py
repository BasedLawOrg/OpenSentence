#!/usr/bin/env python3
"""Turn the official CALCRIM PDFs into src/data/generated/calcrim.json.

Standard library + poppler's `pdftotext` only. Run: npm run ingest-calcrim

Uses `pdftotext -bbox` (word coordinates) rather than `-layout`, because the
coordinates preserve things -layout loses: paragraph breaks, element indents,
heading sizes and the fill-in blanks (which the PDF draws as rules, not text).

SECONDARY SOURCES sections (the publisher's own references) and all front
matter are dropped. See BUILD_PLAN.md section 2.5.
"""
import argparse, hashlib, html, json, os, re, subprocess, sys, tempfile, zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "vendor" / "calcrim"
OUT = ROOT / "src" / "data" / "generated" / "calcrim.json"
SOURCES = [
    {"id": "2026", "file": "CALCRIM_FULL_2026.pdf", "label": "2026 edition",
     "origin": "Judicial Council of California Criminal Jury Instructions, 2026 edition (LexisNexis Matthew Bender, official publisher)"},
    {"id": "2026-10-supp", "file": "calcrim_2026_supplement.pdf", "label": "October 2026 supplement",
     "origin": "Judicial Council of California Criminal Jury Instructions, October 2026 supplement (courts.ca.gov)"},
]

WORD = re.compile(r'<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">(.*?)</word>')
HEADING_MIN = 11.2      # section and title headings are set larger than body text
LEADING = 14.6          # baseline gap within a paragraph is 13pt; between paragraphs 17pt+
BLANK_GAP = 8           # a horizontal gap this wide inside a line is a fill-in rule

CODES = {
    "Pen.": "PC", "Veh.": "VC", "Health & Saf.": "HS", "Bus. & Prof.": "BP", "Welf. & Inst.": "WI",
    "Fish & G.": "FG", "Gov.": "GC", "Ins.": "IC", "Fam.": "FAM", "Lab.": "LC", "Corp.": "CC",
    "Rev. & Tax.": "RT", "Unemp. Ins.": "UI", "Elec.": "EL", "Harb. & Nav.": "HN", "Educ.": "EC",
    "Ed.": "EC", "Food & Agr.": "FA", "Civ.": "CI", "Pub. Resources": "PR", "Evid.": "EVID",
    "Mil. & Vet.": "MV", "Water": "WC", "Fin.": "FC", "Pub. Util.": "PU", "Prob.": "PROB",
}
CODE_RE = re.compile("(" + "|".join(re.escape(k) for k in sorted(CODES, key=len, reverse=True)) + r")\s*Code,?\s*§{1,2}\s*")
SECTION_RE = re.compile(r"\d+[a-z]{0,2}(?:\.\d+[a-z]?)?(?:\([A-Za-z0-9]+\))*")

SECTION_KEYS = {
    "BENCH NOTES": "bench", "AUTHORITY": "authority", "SECONDARY SOURCES": None,
    "COMMENTARY": "commentary", "RELATED ISSUES": "related", "RELATED ISSUE": "related",
    "LESSER INCLUDED OFFENSES": "lesser", "LESSER INCLUDED OFFENSE": "lesser",
}


def sha256(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def strip_hidden_layer(data):
    """The supplement carries a second, invisible copy of its text for screen
    readers (render mode 3, font /FTag). pdftotext would interleave the two.
    Blank those streams in place, keeping every byte offset."""
    out, n = bytearray(data), 0
    for m in re.finditer(rb"stream\r?\n", data):
        start = m.end()
        end = data.find(b"endstream", start)
        if data[max(0, m.start() - 3):m.start()] == b"end" or end < 0:
            continue
        try:
            d = zlib.decompressobj()
            body = d.decompress(data[start:end])
        except zlib.error:
            continue
        if b"/FTag" in body and b"3 Tr" in body:
            fonts = set(re.findall(rb"/(\w+) [\d.]+ Tf", body))
            if fonts != {b"FTag"}:
                raise SystemExit("hidden text layer is mixed with visible text; the parser needs a new rule")
            blank = zlib.compress(b" ")
            out[start:end] = blank + b"\0" * (end - start - len(blank))
            n += 1
    return bytes(out), n


def page_count(pdf):
    info = subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True, check=True).stdout
    return int(re.search(r"^Pages:\s+(\d+)", info, re.M).group(1))


def read_words(pdf):
    """Return a list of pages, each a list of (x0, y0, x1, y1, text)."""
    n, workers = page_count(pdf), max(2, min(8, (os.cpu_count() or 4) // 2))
    size = -(-n // workers)
    def chunk(first):
        r = subprocess.run(["pdftotext", "-bbox", "-f", str(first), "-l", str(min(n, first + size - 1)), str(pdf), "-"],
                           capture_output=True, text=True, check=True)
        return [[(float(a), float(b), float(c), float(d), html.unescape(w)) for a, b, c, d, w in WORD.findall(pg)]
                for pg in r.stdout.split("<page ")[1:]]
    with ThreadPoolExecutor(workers) as ex:
        pages = [p for part in ex.map(chunk, range(1, n + 1, size)) for p in part]
    assert len(pages) == n, "page count mismatch"
    return pages


def clean(s):
    # Undo ligatures (this PDF maps "ffi" to "ff" + dotless i), soft hyphens and odd spaces.
    s = s.replace("\ufb01", "fi").replace("\ufb02", "fl").replace("\u0131", "i").replace("\u00ad", "").replace("\u00a0", " ")
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"___ (?=[\]),;:.])", "___", s)
    return re.sub(r"(?<=[\[(/]) ___", "___", s)


LABEL_RE = re.compile(r"^(\[?•|[\[(<]*(\d{1,4}[A-Z]?(/\d{1,2}[A-Z]?)*|[A-Za-z])[.)][\].)]*|<\S+>)$")     # list labels are followed by a fixed indent


def page_lines(words):
    """Group words into lines: dicts with x, y (bottom), h (height), text."""
    rows = []
    for w in sorted(words, key=lambda w: (w[3], w[0])):
        if rows and abs(rows[-1][0][3] - w[3]) <= 3.2:
            rows[-1].append(w)
        else:
            rows.append([w])
    lines = []
    for r in rows:
        r.sort(key=lambda w: w[0])
        parts, prev = [], None
        for w in r:
            if prev is not None:
                gap = w[0] - prev[2]
                if gap > BLANK_GAP and not LABEL_RE.match(parts[-1]) and parts[-2:] != [" ___ ", "."]:
                    parts.append(" ___ ")
                elif gap > 1.2:
                    parts.append(" ")
            parts.append(w[4])
            prev = w
        hs = sorted(w[3] - w[1] for w in r)
        lines.append({"x": r[0][0], "x1": r[-1][2], "y": max(w[3] for w in r), "h": hs[len(hs) // 2],
                      "text": clean("".join(parts)), "raw": clean(" ".join(w[4] for w in r))})
    return lines


def body_lines(words):
    """Lines of a page without running heads and page numbers; x is relative to the page margin."""
    lines = page_lines(words)
    head = [l for l in lines if l["y"] < 52]
    body = [l for l in lines if l["y"] >= 52 and not (l["y"] > 654 and re.fullmatch(r"[\divxlc]+(-\d+)?", l["text"]))]
    if not body:
        return []
    margin = min([69.0] + [l["x"] for l in head + body])     # text starts at 60pt (left pages) or 69pt (right pages)
    contents = not any("CALCRIM No" in l["text"] for l in head)
    for l in body:
        l["contents"] = contents
        l["x"] -= margin
        l["x1"] -= margin
    return body


# A title starts with a letter; "667.61(d)(6), ..." is a wrapped citation, not a title.
TITLE_RE = re.compile(r"^(\d{2,4}[A-Z]?)\s?\.\s+([A-Z“\"<\[(].*)$")


# "1. ", "[2A. ", "[1.] ", "(2/3). ", "[(1/2).] "
NUM_RE = re.compile(r"^(?P<open>[\[<]*)\(?(?P<n>\d{1,2}[A-Z]?(?:/\d{1,2}[A-Z]?)*)\)?\.(?P<close>\]?)\s+(?P<body>.*)$", re.S)
CONNECTOR_RE = re.compile(r"^[\[(]*(AND/OR|AND|OR)[\])]*$")


def is_title(l):
    """Titles are set at heading size; the same line in a contents list is body size."""
    return l["h"] >= HEADING_MIN and TITLE_RE.match(l["text"])


def paragraphs(lines):
    """Join lines into paragraphs: (indent, text). Page breaks don't end a paragraph by themselves."""
    out, prev = [], None
    for l in lines:
        t = l["text"]
        new = prev is None
        if prev is not None:
            starts = t.startswith("•") or NUM_RE.match(t) or CONNECTOR_RE.match(t)
            if l["page"] == prev["page"]:
                new = l["y"] - prev["y"] > LEADING
            else:
                new = bool(starts) or (l["x"] < 3 and prev["x"] >= 3 and not out[-1][1].startswith("•")
                                       and re.search(r"[.;:\]>]$", prev["text"]) is not None) \
                      or (re.search(r"[.\]>:]$", prev["text"]) is not None and re.match(r"[\[<A-Z“]", t) is not None
                          and prev["x1"] < 330)
        if new:
            out.append([l["x"], t])
        else:
            if t.startswith("<insert") and l["x"] - prev["x"] > BLANK_GAP and prev["text"][-1:] not in ".:;":
                t = "___ " + t
            joined = out[-1][1]
            out[-1][1] = joined + ("" if joined.endswith(("—", "–", "-")) or (joined.endswith("/") and not t.startswith("[or]")) else " ") + t
        prev = l
    return [(0 if x < 6 else 1 if x < 40 else 2, t) for x, t in out]


def join(paras):
    return "\n\n".join("    " * i + t for i, t in paras)


def element_lists(paras):
    """Numbered lists. kind 'elements' = what the People must prove; 'definition' = any
    other numbered test inside the instruction (e.g. 521's torture theory)."""
    lists, cur, note, last = [], None, None, ""
    def open_list(intro):
        kind = "elements" if re.search(r"\bprove[ds]?\b", intro) else "definition"
        lists.append({"kind": kind, "intro": intro, "items": []})
        return lists[-1]
    for ind, t in paras:
        m, c = NUM_RE.match(t), CONNECTOR_RE.match(t)
        if m:
            n = m["n"]
            if cur is None:
                if n not in ("1", "1A") and not last.endswith(":"):
                    continue
                cur = open_list(last)
            # "[1.] text" brackets only the number; "[1. text]" brackets the element itself.
            item = {"n": n, "text": (m["open"][1:] if m["close"] else m["open"]) + m["body"]}
            if note:
                item["note"], note = note, None
            cur["items"].append(item)
            last = ""
        elif c and cur and cur["items"]:
            cur["items"][-1]["connector"] = c.group(1)
        elif t.startswith("<") and t.endswith(">"):
            if cur:
                note = t
            elif not last:
                last = ""
        elif cur and ind and cur["items"]:
            cur["items"][-1]["text"] += "\n" + t
        else:
            cur, note, last = None, None, t
    return [l for l in lists if l["items"]]


GROUP_RE = re.compile(r"\([A-Za-z0-9]+\)")


def level(g):
    """Depth of a subdivision label: (a) = 0, (1) = 1, (A) = 2."""
    c = g[1]
    return 0 if c.islower() else 1 if c.isdigit() else 2


def citations(text):
    """Every (code, section) cited, in order. Expands '§§ 664, 211' and '245(a)(1)–(4), (b)'."""
    found = []
    def add(code, sec):
        if (code, sec) not in found:
            found.append((code, sec))
    for m in CODE_RE.finditer(text):
        code, pos, base, groups, sep = CODES[m.group(1)], m.end(), None, [], None
        while True:
            s = SECTION_RE.match(text, pos)
            if s:
                base, groups = re.match(r"[^(]+", s.group(0)).group(0), GROUP_RE.findall(s.group(0))
            else:
                s = re.compile(r"(?:\([A-Za-z0-9]+\))+").match(text, pos)
                if not (s and base):
                    break
                new = GROUP_RE.findall(s.group(0))
                old = groups
                groups = [g for g in groups if level(g) < level(new[0])] + new
                if sep and re.search("[-–]", sep.group(0)) and len(new) == 1 and old and level(old[-1]) == level(new[0]):
                    a, b = old[-1][1:-1], new[0][1:-1]
                    seq = range(int(a) + 1, int(b)) if a.isdigit() and b.isdigit() else \
                          [chr(c) for c in range(ord(a) + 1, ord(b))] if len(a) == len(b) == 1 else []
                    for v in seq:
                        add(code, base + "".join(groups[:-1]) + f"({v})")
            add(code, base + "".join(groups))
            pos = s.end()
            sep = re.compile(r"\s*(?:,\s*(?:and\s+|or\s+|&\s*)?|&\s*|and\s+|or\s+|[-–]\s*)(?=[\d(])").match(text, pos)
            if not sep:
                break
            pos = sep.end()
    return found


HISTORY_RE = re.compile(r"^(New|Revised|Renumbered|Derived|Adopted|Withdrawn)\b.*\b(19|20)\d\d")


def parse(pages, source):
    lines = []
    for i, words in enumerate(pages):
        for l in body_lines(words):
            l["page"] = i
            lines.append(l)

    # Find titles. A title page also carries body text; contents pages list many numbers.
    starts, i = [], 0
    while i < len(lines):
        if not is_title(lines[i]):
            i += 1
            continue
        num = TITLE_RE.match(lines[i]["text"]).group(1)
        title, j = TITLE_RE.match(lines[i]["text"]).group(2), i + 1
        while j < len(lines) and lines[j]["h"] >= HEADING_MIN and lines[j]["page"] == lines[i]["page"] \
                and lines[j]["y"] - lines[j - 1]["y"] < 18 and not is_title(lines[j]) and lines[j]["text"] not in SECTION_KEYS \
                and not lines[j]["text"].startswith("<"):
            title += " " + lines[j]["text"]
            j += 1
        starts.append((i, j, num, clean(title)))
        i = j
    items, headings = {}, {}
    for k, (i, j, num, title) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        if re.search(r"Reserved for Future Use", title):
            continue
        parts, key, buf = {}, "text", []
        def flush():
            if key:
                parts.setdefault(key, []).extend(paragraphs(buf))
        for l in lines[i + 0 + (j - i):end]:
            if l["text"].endswith("Reserved for Future Use"):   # "1552–1599. Reserved for Future Use"
                break
            if l["h"] >= HEADING_MIN and l["x"] > 30:
                t = l["text"].upper()
                headings[t] = headings.get(t, 0) + 1
                if t in SECTION_KEYS:
                    flush()
                    key, buf = SECTION_KEYS[t], []
                    continue
                if re.match(r"^\(?[A-Z]{1,2}\)?\s?\.\s|^\([IVX]+\)|^SERIES ", t):   # next series banner
                    break
            buf.append(l)
        flush()
        text, history = [], []
        for ind, t in parts.get("text", []):
            (history if history or HISTORY_RE.match(t) else text).append((ind, t))
        cites = [{"code": c, "section": s, "from": "title"} for c, s in citations(title)]
        for _, t in parts.get("authority", []):
            if re.match(r"•\s*(Elements?|Enhancements?|Factors?)\b[^.]*\.", t):
                cites += [{"code": c, "section": s, "from": "authority"} for c, s in citations(t)
                          if not any(x["code"] == c and x["section"] == s for x in cites)]
        item = {"num": num, "title": title, "source": source, "text": join(text),
                "history": " ".join(t for _, t in history), "elementLists": element_lists(text), "statutes": cites}
        for key2 in ("bench", "authority", "lesser", "related", "commentary"):
            if parts.get(key2):
                item[key2] = join(parts[key2])
        items[num] = item            # the last occurrence wins
    return items, headings, lines


def contents_numbers(lines):
    """Numbers listed in the series tables of contents, minus reserved ranges."""
    listed = {}
    titled = {l["page"] for l in lines if is_title(l)}
    for l in lines:
        if l["contents"] and l["page"] not in titled and l["h"] < HEADING_MIN and l["x"] < 3:
            m = TITLE_RE.match(l["text"])
            if m and "Reserved for Future Use" not in m.group(2):
                listed[m.group(1)] = m.group(2)
    return listed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--debug", action="store_true")
    ap.add_argument("--out", type=Path, default=OUT)
    a = ap.parse_args()
    missing = [s["file"] for s in SOURCES if not (SRC / s["file"]).exists()]
    if missing:
        sys.exit("Missing in vendor/calcrim/: " + ", ".join(missing) + ". Ask the attorney for the PDFs.")
    all_items, meta, contents = {}, [], {}
    with tempfile.TemporaryDirectory() as tmp:
        for s in SOURCES:
            data, n = strip_hidden_layer((SRC / s["file"]).read_bytes())
            pdf = Path(tmp) / s["file"]
            pdf.write_bytes(data)
            items, heads, lines = parse(read_words(pdf), s["id"])
            contents[s["id"]] = contents_numbers(lines)
            replaced = sorted((k for k in items if k in all_items), key=lambda k: int(re.match(r"\d+", k).group()))
            print(f"{s['label']}: {len(items)} instructions" + (f", {n} hidden-layer streams removed" if n else "")
                  + (f"; replaces {len(replaced)}, adds {len(items) - len(replaced)}" if all_items else ""))
            if a.debug:
                print(" headings:", dict(sorted(heads.items(), key=lambda x: -x[1])[:60]))
                print(" titles:", [(k, v["title"]) for k, v in items.items()][:12])
            all_items.update(items)
            meta.append({"id": s["id"], "label": s["label"], "file": s["file"], "origin": s["origin"],
                         "sha256": sha256(SRC / s["file"]), "instructions": len(items), "numbers": sorted(items) if s["id"] != "2026" else None})
            if not items:
                sys.exit("No instructions found in " + s["file"])
    for m in meta:
        if m["numbers"] is None:
            del m["numbers"]
    ordered = sorted(all_items.values(), key=lambda x: (int(re.match(r"\d+", x["num"]).group()), x["num"]))
    toc = contents["2026"]
    toc_diff = {"listedNotFound": sorted(set(toc) - set(all_items)), "foundNotListed": sorted(set(all_items) - set(toc))}
    leaks = [x["num"] for x in ordered if "(Matthew Bender)" in json.dumps(x)]
    if leaks:
        sys.exit(f"Publisher references leaked into the output: {leaks}")
    out = {"meta": {"credit": "Judicial Council of California Criminal Jury Instructions (2026 ed., Oct. 2026 supp.)",
                    "sources": meta, "count": len(ordered), "contentsCount": len(toc), "contentsCheck": toc_diff},
           "instructions": ordered}
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Total {len(ordered)}; with elements {sum(any(l['kind'] == 'elements' for l in x['elementLists']) for x in ordered)}; contents lists {len(toc)}; diff {toc_diff}")
    print(f"Wrote {a.out} ({a.out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
