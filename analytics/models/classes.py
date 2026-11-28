"""مدل مخصوص هر کلاس دارایی (فقط از قیمت): کریپتو=داغ‌شدن، طلا=پناهگاه پایدار، نفت=مومنتوم ۱۲-۱، شاخص=فاصله از میانگین ۲۰۰ روزه."""
import math


def _sma(xs, n):
    return sum(xs[-n:]) / n


def lens_class(xs, market):
    if len(xs) < 200:
        return None, "تاریخچه کافی نیست"
    p = xs[-1]
    d200 = p / _sma(xs, 200) - 1
    if market == "crypto":
        # روند میان‌مدت خوب است ولی بیش از ۸۰٪ بالای میانگین ۲۰۰ روزه یعنی حباب کوتاه‌مدت
        v = max(-1, min(1, d200 * 2)) if d200 < 0.8 else -0.5
        return v, f"{d200*100:.0f}٪ نسبت به میانگین ۲۰۰ روزه" + (" (داغ)" if d200 >= 0.8 else "")
    if market == "gold":
        rets = [math.log(b / a) for a, b in zip(xs[-61:], xs[-60:]) if a > 0 and b > 0]
        vol = (sum(r * r for r in rets) / len(rets)) ** .5 * 252 ** .5
        v = max(-1, min(1, d200 * 4)) * (1 if vol < 0.2 else 0.6)
        return v, f"{d200*100:.0f}٪ از میانگین ۲۰۰ روزه، نوسان سالانه {vol*100:.0f}٪"
    if market == "oil":
        n = min(len(xs) - 1, 250)
        m = xs[-21] / xs[-n] - 1 if n > 21 else 0
        return max(-1, min(1, m * 2)), f"مومنتوم ۱۲ماه منهای ۱ماه: {m*100:.0f}٪"
    if market == "index":
        v = max(-1, min(1, d200 * 5))
        return v, f"{d200*100:.0f}٪ از میانگین ۲۰۰ روزه"
    return None, "برای این بازار مدل ویژه نیست"
