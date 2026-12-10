import json
import re
import sys
from pathlib import Path

from openpyxl import load_workbook

MAX_DIFF = 50
ROOT = Path(__file__).resolve().parents[1]
XLSX = ROOT / "报告3.xlsx"
OUT_PATHS = [ROOT / "public/static/data.json", ROOT / "order-web/public/static/data.json"]


def num(v):
    if v is None or v == "":
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace("$", "").replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return 0.0


def load_orders(ws):
    hdr = next(ws.iter_rows(max_row=1, values_only=True))
    idx = {str(v).strip(): j for j, v in enumerate(hdr) if v}
    out = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        t = row[idx["下单时间"]]
        if not t:
            continue
        o = {
            "year": t.year,
            "month": t.month,
            "day": t.day,
            "code": str(row[idx["订单号"]]).strip(),
            "time": t.strftime("%Y/%m/%d %H:%M:%S"),
            "close": None,
            "ticket": str(row[idx["小票"]] or ""),
            "table": str(row[idx["桌号"]] or "") if row[idx["桌号"]] else "",
            "src": str(row[idx["来源"]] or ""),
            "svc": str(row[idx["服务类型"]] or ""),
            "server": str(row[idx["服务员"]] or ""),
            "status": str(row[idx["状态"]] or ""),
            "disc": num(row[idx["折扣"]]),
            "food": num(row[idx["菜品"]]),
            "tax": 0,
            "n": num(row[idx["总数"]]),
            "total": num(row[idx["总金额"]]),
            "dishes": [],
        }
        ct = row[idx["关单时间"]]
        if ct:
            o["close"] = ct.strftime("%Y/%m/%d %H:%M:%S")
        out.append(o)
    return out


def parse_task(ws):
    rows = list(ws.iter_rows(values_only=True))
    head_i, idx = None, {}
    for r, row in enumerate(rows[:20]):
        idx = {str(c).strip(): i for i, c in enumerate(row) if c}
        if "年份" in idx:
            head_i = r
            break
    task = {}
    if head_i is None:
        return task
    fields = [
        "现金单数",
        "现金收入",
        "75折单数",
        "75折金额",
        "作废订单数",
        "作废金额",
        "取消单数",
        "取消金额",
        "现金小费",
        "应收现金",
        "实收金额",
        "差额",
    ]
    for row in rows[head_i + 1 :]:
        if not row:
            continue
        label = row[idx["年份"]]
        if label and ("总计" in str(label) or "合计" in str(label)):
            continue
        if hasattr(label, "year"):
            y, m = label.year, label.month
        else:
            m0 = re.match(r"(\d{4})[-/.](\d{1,2})", str(label))
            if not m0:
                continue
            y, m = int(m0.group(1)), int(m0.group(2))
        rec = {}
        for f in fields:
            if f not in idx:
                continue
            v = row[idx[f]]
            if v is None or v == "":
                continue
            rec[f] = num(v)
        if rec:
            task[f"{y}-{m}"] = rec
    return task


def table_hint(note):
    m = re.match(r"A(\d+)", str(note or ""), re.I)
    if m:
        return f"A{int(m.group(1)):02d}"
    if "外卖" in str(note or ""):
        return "外卖"
    return None


def looks_code(v):
    s = str(v or "").strip()
    if not s or re.fullmatch(r"[\d.]+", s):
        return ""
    if re.match(r"(?i)cancel#", s) or re.search(r"[A-Za-z]", s):
        return s
    return ""


def match_entry(entry, orders, used, note=""):
    if entry.get("code"):
        c = entry["code"]
        if c not in used and any(o["code"] == c for o in orders):
            used.add(c)
            return c
    best, bs = None, 1e9
    for o in orders:
        if o["code"] in used:
            continue
        if (o["year"], o["month"], o["day"]) != (entry["y"], entry["m"], entry["d"]):
            continue
        sc = abs(o["total"] - entry["amt"])
        th = table_hint(note)
        if th == "外卖":
            if "外" in o["svc"] or "外卖" in o["table"]:
                sc -= 20
        elif th and o["table"] == th:
            sc -= 30
        if sc < bs:
            bs, best = sc, o
    if best is not None and bs <= MAX_DIFF:
        used.add(best["code"])
        return best["code"]
    return None


def main():
    wb = load_workbook(XLSX, read_only=True, data_only=True)
    orders = load_orders(wb["全部订单"])
    task = parse_task(wb["总结"])
    ws = wb["1"]
    used, jim, zhang = set(), [], []
    for i, row in enumerate(ws.iter_rows(values_only=True)):
        if i == 0 or not row:
            continue
        if str(row[0]).lower() == "jim" and row[1] and row[2] is not None:
            e = {
                "y": row[1].year,
                "m": row[1].month,
                "d": row[1].day,
                "amt": float(row[2]),
                "code": looks_code(row[4] if len(row) > 4 else ""),
            }
            c = match_entry(e, orders, used, row[3])
            if c:
                jim.append(c)
        if len(row) > 8 and row[6] == "Zhang" and row[7] and row[8] is not None:
            e = {
                "y": row[7].year,
                "m": row[7].month,
                "d": row[7].day,
                "amt": float(row[8]),
                "code": looks_code(row[9] if len(row) > 9 else ""),
            }
            c = match_entry(e, orders, used)
            if c:
                zhang.append(c)
    payload = {
        "fileName": "报告3.xlsx",
        "task": task,
        "orders": orders,
        "tagSets": {"JIM": jim, "Zhang": zhang},
    }
    for path in OUT_PATHS:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"orders={len(orders)} JIM={len(jim)} Zhang={len(zhang)}")
    print("JIM", jim)
    print("Zhang", zhang)
    return 0


if __name__ == "__main__":
    sys.exit(main())