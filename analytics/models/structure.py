"""لنز ساختار قیمت: فاصله از سقف یک‌ساله و کیفیت روند (سقف/کف‌های بالاتر، شکست). بالاتر = ساختار صعودی‌تر."""


def lens_structure(xs, market):
    if len(xs) < 130:
        return None, "تاریخچه کافی نیست"
    win = xs[-250:]
    hi, lo = max(win), min(win)
    near_hi = xs[-1] / hi - 1
    # سقف/کف سه‌ماهه جدید در برابر سه‌ماهه قبل
    a, b = xs[-63:], xs[-126:-63]
    hh = max(a) > max(b)
    hl = min(a) > min(b)
    v = (0.4 if hh else -0.2) + (0.4 if hl else -0.4)
    if near_hi > -0.03:
        v += 0.2   # نزدیک سقف/شکست
    elif near_hi < -0.4:
        v -= 0.2
    note = f"{'سقف' if hh else 'بدون سقف'} و {'کف' if hl else 'بدون کف'} بالاتر، {near_hi*100:.0f}٪ از سقف سالانه"
    return max(-1, min(1, v)), note
