"""توضیح‌دهنده‌ی فارسی قالبی: از لنزها و رژیم، یک متن کوتاه «چرا این امتیاز؟» می‌سازد."""

NAMES = {"trend": "روند", "momentum": "مومنتوم", "valuation": "ارزش‌گذاری", "flow": "جریان پول",
         "sentiment": "احساسات", "macro": "شرایط کلان", "risk": "ریسک", "structure": "ساختار قیمت",
         "classm": "مدل ویژه‌ی بازار"}
REG = {"volatile": "بازار پرنوسان است و اطمینان کمتر حساب شده", "trending": "بازار در روند مشخصی است",
       "calm": "بازار آرام است", "range": "بازار در محدوده‌ی خنثی است"}


def explain(sc):
    if not sc or sc.get("value") is None:
        return None
    L = sc.get("lenses") or {}
    items = [(k, x["v"]) for k, x in L.items() if x.get("v") is not None and x.get("w", 0) > 0]
    if not items:
        return None
    sg = 1 if sc["value"] > 0 else -1
    ranked = sorted(items, key=lambda t: -abs(t[1]))
    pro = [NAMES.get(k, k) for k, v in ranked if v * sg > 0.1][:2]
    con = [NAMES.get(k, k) for k, v in ranked if v * sg < -0.1][:2]
    parts = [f"امتیاز {round(sc['value'])} ({sc['label']}) با اطمینان {sc['confidence']}."]
    if pro:
        parts.append("بیشترین حمایت از " + " و ".join(pro) + " می‌آید.")
    if con:
        parts.append("اما " + " و ".join(con) + " مخالف است؛ این یعنی احتیاط.")
    elif pro:
        parts.append("هیچ لنزی مخالف جدی نیست.")
    r = REG.get((sc.get("model") or {}).get("regime"))
    if r:
        parts.append(r + ".")
    if (sc.get("model") or {}).get("coverage", 1) < 0.7:
        parts.append("بخشی از داده‌ها ناموجود است، پس به امتیاز کمتر تکیه کن.")
    return " ".join(parts)
