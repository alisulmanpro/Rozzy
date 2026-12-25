"""Conservative Urdu-script normalization for billing."""

import re
import unicodedata


WORDS = {
    # Numbers
    "ایک": "aik",
    "دو": "do",
    "تین": "teen",
    "چار": "char",
    "پانچ": "panch",
    "چھ": "chhe",
    "سات": "saat",
    "آٹھ": "aath",
    "نو": "nau",
    "دس": "das",
    "بیس": "bees",
    "تیس": "tees",
    "چالیس": "chalees",
    "پچاس": "pachas",
    "ساٹھ": "saath",
    "ستر": "sattar",
    "اسی": "assi",
    "نوے": "nabbay",
    "سو": "sau",
    "ہزار": "hazaar",

    # Fractions
    "آدھا": "aadha",
    "آدھی": "aadha",
    "ڈیڑھ": "dedh",
    "ڈھائی": "dhai",
    "پونا": "paun",
    "سوا": "sawa",

    # Units
    "کلو": "kilo",
    "کلوگرام": "kilogram",
    "گرام": "gram",
    "لیٹر": "litre",
    "پاؤ": "pao",
    "پاو": "pao",
    "درجن": "darjan",
    "عدد": "adad",
    "پیکٹ": "packet",
    "سیر": "seer",
    "من": "mann",
    "چھٹانک": "chhatank",

    # Common product names
    "گھی": "ghee",
    "نمک": "namak",
    "چینی": "cheeni",
    "آٹا": "ata",
    "چاول": "chawal",
    "دال": "daal",
    "دودھ": "doodh",
    "تیل": "tail",
    "انڈے": "ande",
    "انڈا": "anda",
    "آلو": "aloo",
    "پیاز": "piyaz",
    "ٹماٹر": "tamatar",

    # Billing vocabulary
    "روپے": "rupay",
    "روپیہ": "rupee",
    "اور": "aur",
    "کے": "ke",
    "کی": "ki",
    "کا": "ka",
    "حساب": "hisaab",
    "سے": "se",
    "فی": "per",
    "ریٹ": "rate",
    "قیمت": "qeemat",
    "ٹوٹل": "total",
}


URDU_SCRIPT = re.compile(r"[\u0600-\u06ff]")


def normalize_urdu(text: str) -> str:
    """Convert known Urdu words without guessing missing information."""

    if not URDU_SCRIPT.search(text):
        return text

    text = unicodedata.normalize("NFC", text)

    text = text.translate(str.maketrans({
        "ي": "ی",
        "ك": "ک",
        "،": ",",
        "۔": " ",
        "٫": ".",
    }))

    text = re.sub(r"[\u064b-\u065f\u0670]", "", text)

    text = "".join(
        str(unicodedata.decimal(c))
        if c.isdecimal() else c
        for c in text
    )

    text = re.sub(
        r"[\u0621-\u063a\u0641-\u064a\u066e-\u06d3]+",
        lambda match: WORDS.get(match.group(), match.group()),
        text,
    )

    return " ".join(text.split())


def has_unresolved_urdu(text: str) -> bool:
    """Unknown Urdu words must not silently become billable items."""
    return bool(re.search(
        r"[\u0621-\u063a\u0641-\u064a\u066e-\u06d3]",
        text,
    ))
