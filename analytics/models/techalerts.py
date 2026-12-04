"""رویدادهای تکنیکال: RSI، MACD، تقاطع طلایی/مرگ، سقف/کف ۵۲ هفته‌ای."""


def _ema(xs, n):
    k = 2 / (n + 1)
    out = [xs[0]]
    for x in xs[1:]:
        out.append(x * k + out[-1] * (1 - k))
    return out


def events(xs):
    """فهرست رویدادهای امروز: [(کد، متن فارسی)]."""
    ev = []
    if not xs or len(xs) < 60:
        return ev
    from engine import rsi
    r, rp = rsi(xs), rsi(xs[:-1])
    if r is not None and rp is not None:
        if rp < 70 <= r:
            ev.append(("rsi_ob", f"RSI به منطقه‌ی اشباع خرید رسید ({r:.0f})"))
        if rp > 30 >= r:
            ev.append(("rsi_os", f"RSI به منطقه‌ی اشباع فروش رسید ({r:.0f})"))
    e12, e26 = _ema(xs, 12), _ema(xs, 26)
    macd = [a - b for a, b in zip(e12, e26)]
    sig = _ema(macd, 9)
    if macd[-2] <= sig[-2] and macd[-1] > sig[-1]:
        ev.append(("macd_up", "MACD سیگنال را رو به بالا قطع کرد"))
    if macd[-2] >= sig[-2] and macd[-1] < sig[-1]:
        ev.append(("macd_dn", "MACD سیگنال را رو به پایین قطع کرد"))
    if len(xs) >= 201:
        def ma(n, off=0):
            seg = xs[len(xs) - n - off: len(xs) - off]
            return sum(seg) / n
        if ma(50, 1) <= ma(200, 1) and ma(50) > ma(200):
            ev.append(("golden", "تقاطع طلایی: میانگین ۵۰ روزه از ۲۰۰ روزه بالاتر رفت"))
        if ma(50, 1) >= ma(200, 1) and ma(50) < ma(200):
            ev.append(("death", "تقاطع مرگ: میانگین ۵۰ روزه زیر ۲۰۰ روزه رفت"))
    # باندهای بولینگر (۲۰ روزه، ۲ انحراف معیار)
    def _bb(seg):
        m = sum(seg) / len(seg)
        sd = (sum((x - m) ** 2 for x in seg) / len(seg)) ** 0.5
        return m, sd
    m1, s1 = _bb(xs[-20:])
    m0, s0 = _bb(xs[-21:-1])
    if s1 > 0 and s0 > 0:
        if xs[-2] <= m0 + 2 * s0 and xs[-1] > m1 + 2 * s1:
            ev.append(("bb_up", "شکست باند بالایی بولینگر (شتاب صعودی یا اشباع کوتاه‌مدت)"))
        if xs[-2] >= m0 - 2 * s0 and xs[-1] < m1 - 2 * s1:
            ev.append(("bb_dn", "شکست باند پایینی بولینگر (فشار فروش یا اشباع کوتاه‌مدت)"))
    win = xs[-253:-1]
    if len(win) > 200:
        if xs[-1] > max(win):
            ev.append(("hi52", "سقف ۵۲ هفته‌ای جدید"))
        if xs[-1] < min(win):
            ev.append(("lo52", "کف ۵۲ هفته‌ای جدید"))
    return ev
