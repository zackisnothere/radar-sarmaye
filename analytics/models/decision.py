"""موتور تصمیم: سناریوها، ورود پله‌ای و «چه چیزی نظرم را عوض می‌کند» (فقط از قیمت)."""


def _sma(xs, n):
    return sum(xs[-n:]) / n


def decision(xs, score):
    if len(xs) < 60 or not score or score.get("value") is None:
        return None
    p = xs[-1]
    v = score["value"]
    atr = sum(abs(b - a) for a, b in zip(xs[-15:-1], xs[-14:])) / 14
    s50 = _sma(xs, 50)
    s200 = _sma(xs, 200) if len(xs) >= 200 else None
    hi, lo = max(xs[-60:]), min(xs[-60:])
    side = "buy" if v > 15 else "sell" if v < -15 else "wait"
    sg = 1 if side != "sell" else -1
    # سناریوها: افق ~۲۰ روز، با نوسان ATR (۴.۵ برابر ≈ √۲۰)
    span = atr * 4.5
    base_bias = span * 0.3 * (v / 100) * 3
    sc = [
        {"name": "خوش‌بینانه", "price": round(p + span + base_bias, 4), "prob": 25 if v > 15 else 20 if v > -15 else 15},
        {"name": "پایه", "price": round(p + base_bias, 4), "prob": 50},
        {"name": "بدبینانه", "price": round(p - span + base_bias, 4), "prob": 25 if v < -15 else 20 if v < 15 else 25},
    ]
    sc[0]["prob"] = 100 - sc[1]["prob"] - sc[2]["prob"]
    changes = []
    if side == "buy":
        changes.append(f"بسته شدن زیر {round(s50,4)} (میانگین ۵۰ روزه) نظر خرید رو ضعیف می‌کنه")
        if s200:
            changes.append(f"شکست {round(s200,4)} (میانگین ۲۰۰ روزه) به سمت پایین = لغو کامل")
        changes.append(f"رسیدن به کف ۶۰ روزه ({round(lo,4)}) یعنی روند خراب شده")
    elif side == "sell":
        changes.append(f"بسته شدن بالای {round(s50,4)} (میانگین ۵۰ روزه) نظر فروش رو ضعیف می‌کنه")
        changes.append(f"شکست سقف ۶۰ روزه ({round(hi,4)}) به بالا = لغو")
    else:
        changes.append(f"عبور بالای {round(s50,4)} با حجم یعنی گرایش به خرید")
        changes.append(f"افت زیر {round(lo,4)} یعنی گرایش به فروش")
    entries = None
    if side == "buy":
        entries = [{"label": "پله ۱ (الان)", "price": round(p, 4), "pct": 40},
                   {"label": "پله ۲ (پولبک)", "price": round(p - atr * 1.5, 4), "pct": 30},
                   {"label": "پله ۳ (تایید)", "price": round(p - atr * 3, 4), "pct": 30}]
    chase = (p - s50) / s50
    warn = "قیمت بیش از ۱۰٪ از میانگین ۵۰ روزه فاصله گرفته؛ دنبال‌کردن قیمت ریسک داره" if side == "buy" and chase > .1 else None
    txt = {"buy": "تمایل به خرید", "sell": "تمایل به کاهش", "wait": "صبر"}[side]
    return {"side": side, "summary": f"{txt}؛ امتیاز {round(v)} و فاصله از میانگین ۵۰ روزه {chase*100:.0f}٪",
            "scenarios": sc, "change_mind": changes, "entries": entries, "warn": warn, "horizon_days": 20}
