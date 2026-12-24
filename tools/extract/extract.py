"""Trích dữ liệu từ file zip "PHỤ LỤC SK" thành inital.db (SQLite).

Dùng:  python -I tools/extract/extract.py <file.zip> <inital.db>
Cần:   pip install pymupdf

Nguyên tắc: chỉ ghi những gì có trong PDF. Bộ câu hỏi gốc không kèm đáp án nên
cột `answer` luôn để NULL; giáo viên nhập đáp án trong ứng dụng.
"""
import hashlib, json, os, re, sqlite3, sys, unicodedata, uuid, zipfile
import fitz

NS = uuid.UUID("5b1d7c1e-12c0-4a51-9f0e-2027c4e12000")
uid = lambda *k: str(uuid.uuid5(NS, "/".join(map(str, k))))

CHAPTERS = {
    1: ("Ester – Lipid", range(1, 4)),
    2: ("Carbohydrate", range(4, 8)),
    3: ("Hợp chất chứa nitrogen", range(8, 12)),
    4: ("Polymer", range(12, 15)),
    5: ("Pin điện và điện phân", range(15, 18)),
    6: ("Đại cương về kim loại", range(18, 24)),
    7: ("Nguyên tố nhóm IA và nhóm IIA", range(24, 27)),
    8: ("Sơ lược về dãy kim loại chuyển tiếp thứ nhất và phức chất", range(27, 31)),
}
LESSONS = {
    1: "Ester – Lipid", 2: "Xà phòng và chất giặt rửa", 3: "Ôn tập chương 1",
    4: "Giới thiệu về carbohydrate. Glucose và fructose", 5: "Saccharose và maltose",
    6: "Tinh bột và cellulose", 7: "Ôn tập chương 2", 8: "Amine",
    9: "Amino acid và peptide", 10: "Protein và enzyme", 11: "Ôn tập chương 3",
    12: "Đại cương về polymer", 13: "Vật liệu polymer", 14: "Ôn tập chương 4",
    15: "Thế điện cực và nguồn điện hóa học", 16: "Điện phân", 17: "Ôn tập chương 5",
    18: "Cấu tạo và liên kết trong tinh thể kim loại",
    19: "Tính chất vật lí và tính chất hóa học của kim loại",
    20: "Kim loại trong tự nhiên và phương pháp tách kim loại", 21: "Hợp kim",
    22: "Sự ăn mòn kim loại", 23: "Ôn tập chương 6", 24: "Nguyên tố nhóm IA",
    25: "Nguyên tố nhóm IIA", 26: "Ôn tập chương 7",
    27: "Đại cương về kim loại chuyển tiếp dãy thứ nhất", 28: "Sơ lược về phức chất",
    29: "Một số tính chất và ứng dụng của phức chất", 30: "Ôn tập chương 8",
}
chapter_of = lambda n: next(c for c, (_, r) in CHAPTERS.items() if n in r)

# Tài liệu lý thuyết: số thứ tự trong tên file -> chương
THEORY = {1: 1, 2: 2, 3: 3, 4: 3, 5: 3, 6: 4, 7: 5, 8: 6, 9: 6, 10: 6, 11: 7, 12: 7, 13: 8}

SUB = dict(zip("0123456789+-−=()aehijklmnoprstuvx", "₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ"))
SUP = dict(zip("0123456789+-−–=()naoi", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾ⁿᵃᵒⁱ"))
SYMBOL = {0xF02B: "+", 0xF02D: "−", 0xF0AE: "→", 0xF0BE: "—", 0xF061: "α", 0xF062: "β",
          0xF067: "γ", 0xF065: "ε", 0xF044: "Δ", 0xF0B0: "°", 0xF0B3: "≥", 0xF0A3: "≤",
          0xF0B4: "×", 0xF0DE: "⇒", 0xF070: "π", 0xF073: "σ", 0xF02E: ".", 0xF0D7: "·",
          0xF0B7: "•", 0xF020: " ", 0xF028: "(", 0xF029: ")", 0xF03D: "=", 0xF0BB: "≈",
          0xF0AF: "↓", 0xF0AD: "↑", 0xF0DB: "⇔", 0xF0AB: "↔"}


def script(text, table, mark):
    lead = " " if text[:1] == " " else ""
    trail = " " if text[-1:] == " " else ""
    core = text.strip()
    if not core:
        return text
    m = re.match(r"(.+?)([.,;:?!]+)$", core)
    if m and not re.search(r"\d,\d", core):      # dấu câu gõ nhầm cỡ chữ chỉ số
        core, trail = m[1], m[2] + trail
    elif re.fullmatch(r"[.,;:?!]+", core):
        return text
    if all(c in table or c == " " for c in core):
        return lead + "".join(table.get(c, c) for c in core) + trail
    return f"{lead}{mark}{{{core}}}{trail}"


def rows_of(page):
    """Các dòng nhìn thấy trên trang, theo thứ tự đọc, giữ chỉ số trên/dưới."""
    spans = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                if s["text"] == "" or s["color"] == 0x5B9BD4 and s["text"].strip().isdigit():
                    continue
                if s["bbox"][1] > 790:
                    continue
                spans.append(s)
    rows = []
    big = sorted((s for s in spans if s["size"] > 9.6), key=lambda s: s["origin"][1])
    for s in big:
        y = s["origin"][1]
        if rows and abs(rows[-1]["y"] - y) < 3.2:
            rows[-1]["spans"].append(s)
        else:
            rows.append({"y": y, "spans": [s]})
    for s in spans:
        if s["size"] > 9.6:
            continue
        y = s["origin"][1]
        near = min(rows, key=lambda r: abs(r["y"] - y), default=None)
        if near and -7.5 < y - near["y"] < 5:
            near["spans"].append(s)
        elif s["text"].strip():
            rows.append({"y": y, "spans": [s], "loose": True})
    rows.sort(key=lambda r: r["y"])
    out = []
    for r in rows:
        txt, odd, prev = "", bool(r.get("loose")), None
        for s in sorted(r["spans"], key=lambda s: s["bbox"][0]):
            t = "".join(SYMBOL.get(ord(c), c) for c in s["text"])
            if any(0xE000 <= ord(c) <= 0xF8FF for c in t) or ".Vn" in s["font"]:
                odd = True
            if s["size"] <= 9.6 and not r.get("loose"):
                dy = s["origin"][1] - r["y"]
                t = script(t, SUP, "^") if dy < -1.2 or (s["flags"] & 1 and dy <= 0.3) else script(t, SUB, "_")
            elif s["flags"] & 1:
                t = script(t, SUP, "^")
            if prev is not None and s["bbox"][0] - prev > 6 and not txt.endswith(" "):
                txt += " "
            if s["flags"] & 16 and re.match(r"\s*[A-Da-d]\s*[.)]?\s*$|\s*[A-Da-d]\s*[.)]", t):
                txt += "\x01"
            txt += t
            prev = s["bbox"][2]
        if txt.strip(" \x01"):
            top = min(s["bbox"][1] for s in r["spans"])
            bot = max(s["bbox"][3] for s in r["spans"])
            out.append({"text": txt, "y0": top, "y1": bot, "odd": odd})
    return out


def clean(t):
    t = t.replace("\x01", "")
    t = re.sub(r"[ \t\u00a0]+", " ", t)
    t = re.sub(r" ?\n ?", "\n", t)
    return unicodedata.normalize("NFC", t).strip()


def reflow(lines):
    """Nối các dòng bị ngắt do khổ giấy; giữ xuống dòng trước 'Bước n', '(1)', '-'."""
    out = ""
    for ln in lines:
        s = ln.strip()
        if not s.strip("\x01"):
            continue
        brk = re.match(r"\x01?(Bước \d|\(\d+\)|\([a-e]\)|[-–•+] |Thí nghiệm \d|Cho các phát biểu)", s)
        out += ("\n" if brk and out else " " if out else "") + s
    return out


def split_marks(text, letters):
    """Tách A/B/C/D (hoặc a/b/c/d) theo đúng thứ tự; ưu tiên ký hiệu in đậm."""
    for pat in (r"\x01\s*{c}\s*[.):]?\s*\x01?", r"(?<!\w)\({c}\)\s*", r"(?:(?<=\n)|(?<=\s)|(?<=\x01)|^){c}\s*[.)]\s*"):
        spans, pos = [], 0
        for c in letters:
            m = re.compile(pat.replace("{c}", f"[{c}{c.lower()}]")).search(text, pos)
            if not m:
                break
            spans.append(m)
            pos = m.end()
        if len(spans) == len(letters):
            ends = [m.start() for m in spans[1:]] + [len(text)]
            return text[: spans[0].start()], [text[m.end(): e] for m, e in zip(spans, ends)]
    return None


def parse_questions(doc):
    qs, lesson, part, cur = [], 0, 0, None

    def close():
        nonlocal cur
        if cur:
            qs.append(cur)
        cur = None

    for pno, page in enumerate(doc):
        for r in rows_of(page):
            plain = clean(r["text"])
            m = re.match(r"B[ÀA]I\s*(\d+)\s*[:.]?\s", plain + " ", re.I)
            if m and int(m[1]) in (lesson + 1, lesson + 2) and len(plain) < 110:
                close(); lesson, part = int(m[1]), 1
                continue
            if re.match(r"Phần\s*(I|1)\b\s*[.:]", plain, re.I):
                close()
                if part != 1:            # bài thiếu tiêu đề riêng (Bài 2, Bài 12)
                    lesson += 1
                part = 1
                continue
            m = re.match(r"Phần\s*(II|2|III|3)\b\s*[.:]", plain, re.I)
            if m:
                close(); part = 2 if m[1].upper() in ("II", "2") else 3
                continue
            if "Mặc định đáp án đúng" in plain or re.match(r"\d\.\d\s*:\s*[A-ZĐ]+$", plain):
                close(); continue
            m = re.match(r"\s*\x01?\s*C[âa]u\s*(\d+)\s*[.:]*\s*[.:]?\s*(.*)$", r["text"], re.S)
            if m and lesson:
                close()
                cur = {"lesson": lesson, "part": part, "no": int(m[1]), "page": pno + 1,
                       "lines": [m[2]], "odd": r["odd"], "regions": {pno: [r["y0"], r["y1"]]}}
                continue
            if cur:
                cur["lines"].append(r["text"])
                cur["odd"] |= r["odd"]
                g = cur["regions"].setdefault(pno, [r["y0"], r["y1"]])
                g[1] = max(g[1], r["y1"])
    close()
    return qs


def figure_boxes(page):
    out = [fitz.Rect(i["bbox"]) for i in page.get_image_info()]
    for g in page.get_drawings():
        f, r = g.get("fill"), g["rect"]
        if g["type"] == "f" and (f is None or min(f) > 0.93 or f[:2] == (1.0, 1.0)):
            continue
        if r.width > 2 or r.height > 2:
            out.append(r)
    return [r & page.rect for r in out if r.y0 < 790 and r.y1 > 0]


def snapshot(doc, q, nxt, figs):
    """Ảnh chụp vùng câu hỏi trong PDF gốc, chỉ khi câu có hình/bảng/công thức vẽ."""
    pages = sorted(q["regions"])
    last = pages[-1]
    # hình nằm sau dòng chữ cuối nhưng trước câu kế tiếp vẫn thuộc câu này
    if nxt and nxt["page"] - 1 > last:
        pages += [p for p in range(last + 1, nxt["page"]) if p not in pages]
    clips, has_fig = [], q["odd"]
    for p in pages:
        page = doc[p]
        y0 = q["regions"][p][0] if p == q["page"] - 1 else 36
        if nxt and nxt["page"] - 1 == p:
            limit = nxt["regions"][p][0] - 1
        elif p == pages[-1] and p in q["regions"] and (not nxt or nxt["page"] - 1 == p):
            limit = 790
        else:
            limit = 790
        if nxt and (nxt["lesson"], nxt["part"]) != (q["lesson"], q["part"]) and p in q["regions"]:
            limit = min(limit, q["regions"][p][1] + 2)
        text_end = q["regions"].get(p, [y0, y0])[1]
        inside = [f for f in figs[p] if (f.y0 + f.y1) / 2 > y0 - 2 and (f.y0 + f.y1) / 2 < limit]
        has_fig = has_fig or bool(inside)
        y1 = max([text_end] + [min(f.y1, limit) for f in inside])
        if y1 - y0 > 6:
            clips.append((p, fitz.Rect(30, y0 + 1.5, page.rect.width - 25, y1 - 0.5)))
    if not has_fig or not clips:
        return None
    pix = [doc[p].get_pixmap(clip=c, dpi=130, colorspace=fitz.csRGB) for p, c in clips]
    if len(pix) == 1:
        return pix[0].tobytes("png")
    w, h = max(x.width for x in pix), sum(x.height for x in pix)
    tmp = fitz.open(); pg = tmp.new_page(width=w, height=h); y = 0
    for x in pix:
        pg.insert_image(fitz.Rect(0, y, x.width, y + x.height), pixmap=x); y += x.height
    return pg.get_pixmap().tobytes("png")


def build_question(q):
    kind = {1: "mcq", 2: "true_false", 3: "short"}[q["part"]]
    body = reflow(q["lines"])
    options, ok = [], True
    if kind != "short":
        got = split_marks(body, "ABCD")
        if got:
            body, options = got[0], [clean(x).rstrip(" ;") for x in got[1]]
            ok = all(options)
        else:
            ok = False
    elif (got := split_marks(body, "ABCD")) and all(clean(x) for x in got[1]):
        body, options, kind = got[0], [clean(x) for x in got[1]], "mcq"
    stem = clean(body)
    return kind, stem, options, ok and len(stem) > 3


def teaching_plan(doc):
    """Bảng phân phối chương trình trong KHDH."""
    items, program, chapter, on, cur = [], "", "", False, None
    norm = lambda s: re.sub(r"\s+", " ", s or "").strip()
    for pno, page in enumerate(doc):
        text = page.get_text()
        m = re.search(r"Phân phối chương trình[^\n]*(?:\n[^\n]*)?\(([^)]*)\)", text)
        if m:
            program = norm(m[1])
        for t in page.find_tables().tables:
            for row in t.extract():
                c = [x or "" for x in row]
                line = norm(" ".join(c))
                if "Tuần" in c[0] and "Bài học" in line:
                    on, cur = True, None
                    continue
                if re.match(r"(STT|Bài kiểm tra)", line):
                    on = False
                if not on:
                    continue
                if re.match(r"(CHƯƠNG|HỌC KÌ|CHUYÊN ĐỀ)", line) and len([x for x in c if norm(x)]) == 1:
                    if not line.startswith("HỌC KÌ"):
                        chapter = line
                    cur = None
                    continue
                if len(c) < 4:
                    continue
                week, name, periods, req = norm(c[0]), norm(c[1]), norm(c[2]), c[3].strip()
                dig = "\n".join(x.strip() for x in c[4:] if x.strip())
                if cur and not week and periods.startswith("("):   # dòng bị cắt sang trang
                    cur["lesson"] += " " + name; cur["periods"] += " " + periods
                    cur["req"] += "\n" + req; cur["dig"] += "\n" + dig
                elif name and (periods or week):
                    cur = {"program": program, "chapter": chapter, "week": week, "lesson": name,
                           "periods": periods, "req": req, "dig": dig, "page": pno + 1}
                    items.append(cur)
                elif cur:
                    if name: cur["lesson"] += " " + name
                    if req: cur["req"] += "\n" + req
                    if dig: cur["dig"] += "\n" + dig
    # Hai phân phối chương trình: lớp có và không học chuyên đề (mỗi phần bắt đầu lại ở Bài 1)
    starts = [i for i, it in enumerate(items) if it["lesson"].startswith("Bài 1.")]
    for i, it in enumerate(items):
        second = len(starts) > 1 and i >= starts[1]
        it["program"] = "Không học chuyên đề (70 tiết)" if second else "Có học chuyên đề (105 tiết)"
    return items


SCHEMA = """
PRAGMA journal_mode=DELETE;
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE chapters(no INTEGER PRIMARY KEY, title TEXT NOT NULL);
CREATE TABLE lessons(no INTEGER PRIMARY KEY, chapter_no INTEGER NOT NULL REFERENCES chapters(no), title TEXT NOT NULL);
CREATE TABLE materials(id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, chapter_no INTEGER REFERENCES chapters(no),
  filename TEXT NOT NULL, mime TEXT NOT NULL, size_bytes INTEGER NOT NULL, page_count INTEGER NOT NULL, sha256 TEXT NOT NULL,
  text_content TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE questions(id TEXT PRIMARY KEY, lesson_no INTEGER NOT NULL REFERENCES lessons(no), part INTEGER NOT NULL, number INTEGER NOT NULL,
  seq INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN('mcq','true_false','short')), stem TEXT NOT NULL, options TEXT NOT NULL,
  answer TEXT, source_page INTEGER NOT NULL, needs_review INTEGER NOT NULL DEFAULT 0, image BLOB);
CREATE TABLE teaching_plan(id TEXT PRIMARY KEY, seq INTEGER NOT NULL, program TEXT NOT NULL, chapter TEXT NOT NULL, week TEXT NOT NULL,
  lesson TEXT NOT NULL, periods TEXT NOT NULL, requirements TEXT NOT NULL, digital_competence TEXT NOT NULL, source_page INTEGER NOT NULL);
"""


def main(zpath, out):
    if os.path.exists(out):
        os.remove(out)
    db = sqlite3.connect(out)
    db.executescript(SCHEMA)
    db.executemany("INSERT INTO chapters VALUES(?,?)", [(k, v[0]) for k, v in CHAPTERS.items()])
    db.executemany("INSERT INTO lessons VALUES(?,?,?)", [(n, chapter_of(n), t) for n, t in LESSONS.items()])
    bank = plan = None
    with zipfile.ZipFile(zpath) as z:
        for i in z.infolist():
            if i.is_dir() or not i.filename.lower().endswith(".pdf"):
                continue
            name = i.filename if i.flag_bits & 0x800 else i.filename.encode("cp437").decode("utf-8", "replace")
            name = unicodedata.normalize("NFC", os.path.basename(name))
            data = z.read(i)
            doc = fitz.open(stream=data, filetype="pdf")
            base = re.sub(r"\s+", " ", name[:-4]).strip()
            m = re.match(r"(\d+)\.\s*(.+?)(?:\s*\(\d+\))?$", base)
            if m:
                kind, ch, title = "theory", THEORY[int(m[1])], f"Lý thuyết {m[1]}: {m[2]}"
            elif base.startswith("KHDH"):
                kind, ch, title, plan = "plan", None, "Kế hoạch dạy học Hóa 12, năm học 2026–2027", doc
            elif base.startswith("Tài liệu"):
                kind, ch, title, bank = "exercise", None, "Tài liệu Hóa 12 chính khóa (bộ câu hỏi 30 bài)", doc
            else:
                kind, ch, title = "theory", None, "Tổng hợp lý thuyết Hóa 12"
            text = clean("\n".join(p.get_text() for p in doc)).replace("\x00", "")
            db.execute("INSERT INTO materials VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                       (uid("material", name), title, kind, ch, name, "application/pdf", len(data), len(doc),
                        hashlib.sha256(data).hexdigest(), text, data))
    qs = parse_questions(bank)
    figs = [figure_boxes(p) for p in bank]
    stats, seen, bad = {}, {}, []
    for k, q in enumerate(qs):
        kind, stem, options, ok = build_question(q)
        key = (q["lesson"], q["part"])
        seen[key] = seen.get(key, 0) + 1
        raw = stem + " ".join(options)
        # công thức chồng tầng / mũi tên phản ứng: chữ trích không đủ tin cậy, kèm ảnh gốc
        q["odd"] |= bool(re.search(r"\^\{[^}]*[A-Za-zÀ-ỹ]|——|[\ue000-\uf8ff\ufffd]|_\{H", raw))
        ok = ok and (len(set(options)) == len(options))   # hai phương án trùng nhau trong bản gốc
        img = snapshot(bank, q, qs[k + 1] if k + 1 < len(qs) else None, figs)
        if not ok:
            bad.append((q["page"], q["lesson"], q["part"], q["no"], stem[:90]))
            # vẫn giữ câu, kèm ảnh gốc, đánh dấu để giáo viên rà
            if img is None:
                img = snapshot(bank, {**q, "odd": True}, qs[k + 1] if k + 1 < len(qs) else None, figs)
        db.execute("INSERT INTO questions VALUES(?,?,?,?,?,?,?,?,NULL,?,?,?)",
                   (uid("question", *key, seen[key]), q["lesson"], q["part"], q["no"], seen[key], kind, stem or "(Xem hình)",
                    json.dumps(options, ensure_ascii=False), q["page"], 0 if ok else 1, img))
        s = stats.setdefault(q["lesson"], [0, 0, 0]); s[q["part"] - 1] += 1
    for n, it in enumerate(teaching_plan(plan), 1):
        db.execute("INSERT INTO teaching_plan VALUES(?,?,?,?,?,?,?,?,?,?)",
                   (uid("plan", n), n, it["program"], it["chapter"], it["week"], it["lesson"], it["periods"],
                    it["req"], it["dig"], it["page"]))
    db.executemany("INSERT INTO meta VALUES(?,?)", [
        ("format", "chem12-content"), ("version", "1"), ("school_year", "2026-2027"),
        ("note", "Bộ câu hỏi gốc không kèm đáp án; answer = NULL.")])
    db.commit(); db.execute("VACUUM"); db.close()
    print("câu hỏi/bài [P1,P2,P3]:", stats)
    print("cần rà:", len(bad)); [print("  ", b) for b in bad]


if __name__ == "__main__":
    main(*sys.argv[1:3])
