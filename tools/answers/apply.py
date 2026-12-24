"""Ghi đáp án nháp vào inital.db (chạy sau tools/extract/extract.py).

Dùng: python -I tools/answers/apply.py inital.db tools/answers/ch1-2.txt
Dấu "?" sau đáp án nghĩa là không chắc. Dừng lại nếu số câu hoặc dạng đáp án không khớp.
"""
import json, re, sqlite3, sys

TF_IN_PART1 = [(3, 25), (3, 27), (3, 28), (3, 29)] + [(7, n) for n in range(26, 31)]
COUNTING = [(1, 7), (5, 6), (7, 9), (7, 10)]          # "có bao nhiêu phát biểu..." bị tách nhầm thành phương án
JUNK = re.compile(r"\s*(Từ câu \d+ đên \d+ ,.*|A\. K₂SO₄\. B\. NaCl\..*|-{10,}\*+-*)$", re.S)

db = sqlite3.connect(sys.argv[1])
if "answer_review" not in [c[1] for c in db.execute("pragma table_info(questions)")]:
    db.execute("alter table questions add column answer_review text")

def fix(lesson, part, seq, kind=None, merge=False):
    qid, k, stem, opts = db.execute("select id,kind,stem,options from questions where lesson_no=? and part=? and seq=?", (lesson, part, seq)).fetchone()
    opts = json.loads(opts)
    if merge and opts:
        stem, opts = stem + "".join(f"\n({c}) {o}" for c, o in zip("abcd", opts)), []
    stem, opts = JUNK.sub("", stem), [JUNK.sub("", o) for o in opts]
    db.execute("update questions set kind=?,stem=?,options=? where id=?", (kind or k, stem, json.dumps(opts, ensure_ascii=False), qid))

for l, s in TF_IN_PART1: fix(l, 1, s, "true_false")
for l, s in COUNTING: fix(l, 3, s, "short", True)

n = unsure = 0
for path in sys.argv[2:]:
    lesson = None
    for line in open(path, encoding="utf-8"):
        t = line.split()
        if not t or t[0].startswith("#"): continue
        if t[0][0] == "L": lesson = int(t[0][1:]); continue
        part = int(t[0][1:])
        rows = db.execute("select id,seq,kind from questions where lesson_no=? and part=? order by seq", (lesson, part)).fetchall()
        assert len(rows) == len(t) - 1, (lesson, part, len(rows), len(t) - 1)
        for (qid, seq, kind), a in zip(rows, t[1:]):
            q, a = a.endswith("?"), a.rstrip("?")
            assert re.fullmatch({"mcq": "[ABCD]", "true_false": "[DS]{4}", "short": r"-?[\d,]+"}[kind], a), (lesson, part, seq, kind, a)
            fix(lesson, part, seq)
            db.execute("update questions set answer=?,answer_review=? where id=?", (a, "unsure" if q else "draft", qid))
            n += 1; unsure += q
db.execute("update meta set value=? where key='note'", ("Đáp án có sẵn là bản nháp do AI giải, cần giáo viên duyệt; câu khác answer = NULL.",))
db.commit(); db.execute("vacuum")
print("đáp án:", n, "không chắc:", unsure)
