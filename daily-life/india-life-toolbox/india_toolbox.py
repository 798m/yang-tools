#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
印度生活百宝箱 - 纯标准库命令行工具

子命令：
    fx       汇率换算（INR / CNY / USD，可用 --rate 指定直接汇率）
    units    温度 / 长度 / 重量换算
    phrase   按场景或关键词查中英古吉拉特语短语（内置 36 条）
    expense  记账（add / list / stats，JSON 文件存储）
    password 生成随机密码
    count    字数统计（支持文本或文件）
    jsonfmt  JSON 格式化与校验
    lakh     lakh / crore 与普通数字换算
    dictionary 查内置词典（中/英/古吉拉特语/印地语，48 词）
    holiday  列 2026-2027 印度节日与距今天数
    budget   月度预算设置 / 查看 / 超支提醒（预算文件在记账 JSON 旁边）

所有核心函数均可被 import 后直接测试，例如：
    from india_toolbox import convert_fx, search_phrases
"""

import argparse
import json
import os
import re
import secrets
import string
import sys
from collections import Counter
from datetime import date

__version__ = "1.1.0"

# ---------------------------------------------------------------------------
# 汇率
# ---------------------------------------------------------------------------
# 默认参考汇率：1 单位外币 = 多少 INR（仅为离线参考值，请用 --rate 覆盖最新价）
DEFAULT_RATES_TO_INR = {
    "INR": 1.0,
    "CNY": 11.5,   # 1 元人民币 ≈ 11.5 卢比（参考）
    "USD": 83.5,   # 1 美元 ≈ 83.5 卢比（参考）
}
SUPPORTED_CURRENCIES = tuple(DEFAULT_RATES_TO_INR.keys())


def convert_fx(amount, from_currency, to_currency, rate=None, rates=None):
    """汇率换算。

    Args:
        amount: 金额（数字）
        from_currency / to_currency: 'INR' / 'CNY' / 'USD'（大小写不敏感）
        rate: 可选，直接汇率，表示 1 单位 from_currency = rate 单位 to_currency，
              给定后忽略默认汇率表。
        rates: 可选，自定义汇率表，格式同 DEFAULT_RATES_TO_INR（每单位外币值多少 INR）。

    Returns:
        float: 换算后的金额

    Raises:
        ValueError: 货币不支持或汇率不合法时
    """
    src = str(from_currency).upper()
    dst = str(to_currency).upper()
    table = dict(DEFAULT_RATES_TO_INR)
    if rates:
        table.update({str(k).upper(): float(v) for k, v in rates.items()})
    for code in (src, dst):
        if code not in table:
            raise ValueError(
                f"不支持的货币：{code}，目前支持 {'/'.join(SUPPORTED_CURRENCIES)}"
            )
    amount = float(amount)
    if rate is not None:
        rate = float(rate)
        if rate <= 0:
            raise ValueError("汇率 --rate 必须大于 0")
        return amount * rate
    if table[src] <= 0 or table[dst] <= 0:
        raise ValueError("汇率表中的汇率必须大于 0")
    return amount * table[src] / table[dst]


# ---------------------------------------------------------------------------
# 单位换算
# ---------------------------------------------------------------------------
_LENGTH_TO_METER = {
    "mm": 0.001, "cm": 0.01, "m": 1.0, "km": 1000.0,
    "inch": 0.0254, "in": 0.0254, "ft": 0.3048, "foot": 0.3048, "feet": 0.3048,
    "mile": 1609.344, "mi": 1609.344,
}
_WEIGHT_TO_KG = {
    "g": 0.001, "kg": 1.0, "t": 1000.0, "ton": 1000.0,
    "lb": 0.45359237, "oz": 0.028349523125, "jin": 0.5,  # 1 斤 = 0.5 kg
}
_TEMP_UNITS = {"c", "f", "k", "celsius", "fahrenheit", "kelvin"}


def _norm_unit(unit):
    return str(unit).strip().lower().replace("°", "")


def convert_temperature(value, from_unit, to_unit):
    """温度换算，支持 C / F / K。"""
    src, dst = _norm_unit(from_unit), _norm_unit(to_unit)
    aliases = {"celsius": "c", "fahrenheit": "f", "kelvin": "k"}
    src, dst = aliases.get(src, src), aliases.get(dst, dst)
    if src not in ("c", "f", "k") or dst not in ("c", "f", "k"):
        raise ValueError(f"不支持的温度单位：{from_unit} -> {to_unit}，请用 C/F/K")
    value = float(value)
    # 先转摄氏度
    if src == "c":
        celsius = value
    elif src == "f":
        celsius = (value - 32) * 5 / 9
    else:
        celsius = value - 273.15
    if dst == "c":
        return celsius
    if dst == "f":
        return celsius * 9 / 5 + 32
    return celsius + 273.15


def _convert_linear(value, from_unit, to_unit, table, kind):
    src, dst = _norm_unit(from_unit), _norm_unit(to_unit)
    if src not in table or dst not in table:
        raise ValueError(
            f"不支持的{kind}单位：{from_unit} -> {to_unit}，"
            f"支持：{', '.join(sorted(table))}"
        )
    return float(value) * table[src] / table[dst]


def convert_length(value, from_unit, to_unit):
    """长度换算，支持 mm/cm/m/km/inch/ft/mile。"""
    return _convert_linear(value, from_unit, to_unit, _LENGTH_TO_METER, "长度")


def convert_weight(value, from_unit, to_unit):
    """重量换算，支持 g/kg/t/lb/oz/jin（斤）。"""
    return _convert_linear(value, from_unit, to_unit, _WEIGHT_TO_KG, "重量")


def convert_unit(value, from_unit, to_unit):
    """自动判断类别（温度/长度/重量）并换算，类别不一致时报错。"""
    src, dst = _norm_unit(from_unit), _norm_unit(to_unit)
    if src in _TEMP_UNITS and dst in _TEMP_UNITS:
        return convert_temperature(value, src, dst)
    if src in _LENGTH_TO_METER and dst in _LENGTH_TO_METER:
        return convert_length(value, src, dst)
    if src in _WEIGHT_TO_KG and dst in _WEIGHT_TO_KG:
        return convert_weight(value, src, dst)
    raise ValueError(
        f"无法换算：{from_unit} -> {to_unit}，请确认两个单位属于同一类别"
        "（温度 C/F/K，长度 mm/cm/m/km/inch/ft/mile，重量 g/kg/t/lb/oz/jin）"
    )


# ---------------------------------------------------------------------------
# 短语库（中 / 英 / 古吉拉特语，36 条）
# ---------------------------------------------------------------------------
PHRASES = [
    # 日常
    {"scene": "日常", "zh": "你好", "en": "Hello", "gu": "નમસ્તે (Namaste)"},
    {"scene": "日常", "zh": "谢谢", "en": "Thank you", "gu": "આભાર (Aabhar)"},
    {"scene": "日常", "zh": "对不起", "en": "Sorry", "gu": "માફ કરજો (Maaf karjo)"},
    {"scene": "日常", "zh": "你好吗？", "en": "How are you?", "gu": "કેમ છો? (Kem chho?)"},
    {"scene": "日常", "zh": "我很好", "en": "I am fine", "gu": "હું મજામાં છું (Hu majama chhu)"},
    {"scene": "日常", "zh": "再见", "en": "Goodbye", "gu": "આવજો (Aavjo)"},
    {"scene": "日常", "zh": "请慢一点说", "en": "Please speak slowly", "gu": "ધીમે બોલો (Dhime bolo)"},
    {"scene": "日常", "zh": "我不会说英语", "en": "I don't speak English", "gu": "મને અંગ્રેજી આવડતું નથી (Mane angreji aavadtu nathi)"},
    # 购物
    {"scene": "购物", "zh": "这个多少钱？", "en": "How much is this?", "gu": "આ કેટલાનું છે? (Aa ketlanu chhe?)"},
    {"scene": "购物", "zh": "太贵了", "en": "Too expensive", "gu": "બહુ મોંઘું છે (Bahu monghu chhe)"},
    {"scene": "购物", "zh": "可以便宜一点吗？", "en": "Can you give a discount?", "gu": "થોડું સસ્તું કરો (Thodu sastu karo)"},
    {"scene": "购物", "zh": "我要这个", "en": "I want this one", "gu": "મને આ જોઈએ છે (Mane aa joie chhe)"},
    {"scene": "购物", "zh": "可以刷卡吗？", "en": "Can I pay by card?", "gu": "કાર્ડથી ચૂકવણી થશે? (Cardthi chukavani thashe?)"},
    {"scene": "购物", "zh": "请给我账单", "en": "Please give me the bill", "gu": "બિલ આપો (Bill aapo)"},
    # 餐饮
    {"scene": "餐饮", "zh": "不要辣", "en": "No spicy, please", "gu": "તીખું નહીં (Tikhu nahi)"},
    {"scene": "餐饮", "zh": "少放辣", "en": "Less spicy, please", "gu": "ઓછું તીખું (Ochhu tikhu)"},
    {"scene": "餐饮", "zh": "我是素食者", "en": "I am vegetarian", "gu": "હું શાકાહારી છું (Hu shakahari chhu)"},
    {"scene": "餐饮", "zh": "请给我水", "en": "Water, please", "gu": "પાણી આપો (Pani aapo)"},
    {"scene": "餐饮", "zh": "很好吃", "en": "Very delicious", "gu": "બહુ સ્વાદિષ્ટ છે (Bahu swadisht chhe)"},
    {"scene": "餐饮", "zh": "打包带走", "en": "Parcel / takeaway, please", "gu": "પાર્સલ કરી આપો (Parcel kari aapo)"},
    # 交通 / 外卖收货
    {"scene": "交通", "zh": "请到门口给我打电话", "en": "Please call me when you arrive at the gate", "gu": "દરવાજે આવીને ફોન કરો (Darvaje aavine phone karo)"},
    {"scene": "交通", "zh": "我到大门来取", "en": "I will come to the gate to pick it up", "gu": "હું દરવાજે લેવા આવીશ (Hu darvaje leva aavish)"},
    {"scene": "交通", "zh": "请停在这里", "en": "Please stop here", "gu": "અહીં ઊભા રહો (Ahi ubha raho)"},
    {"scene": "交通", "zh": "去这个地址", "en": "Please go to this address", "gu": "આ સરનામે જાઓ (Aa sarnamae jao)"},
    {"scene": "交通", "zh": "还要多久？", "en": "How much longer?", "gu": "કેટલી વાર લાગશે? (Ketli vaar lagshe?)"},
    {"scene": "交通", "zh": "左转 / 右转", "en": "Turn left / Turn right", "gu": "ડાબે વળો / જમણે વળો (Dabe valo / Jamne valo)"},
    # 工作
    {"scene": "工作", "zh": "请检查这台机器", "en": "Please check this machine", "gu": "આ મશીન ચેક કરો (Aa machine check karo)"},
    {"scene": "工作", "zh": "今天产量多少？", "en": "What is today's output?", "gu": "આજનું ઉત્પાદન કેટલું છે? (Aajnu utpadan ketlu chhe?)"},
    {"scene": "工作", "zh": "注意安全", "en": "Please be careful / Safety first", "gu": "સાવધાન રહો (Savdhan raho)"},
    {"scene": "工作", "zh": "开会了", "en": "Time for the meeting", "gu": "મીટિંગનો સમય થયો (Meetingno samay thayo)"},
    {"scene": "工作", "zh": "明天见", "en": "See you tomorrow", "gu": "કાલે મળીએ (Kale malie)"},
    # 紧急
    {"scene": "紧急", "zh": "救命！", "en": "Help!", "gu": "મદદ કરો! (Madad karo!)"},
    {"scene": "紧急", "zh": "请叫医生", "en": "Please call a doctor", "gu": "ડૉક્ટરને બોલાવો (Doctorne bolavo)"},
    {"scene": "紧急", "zh": "我不舒服", "en": "I feel unwell", "gu": "મને સારું નથી લાગતું (Mane saru nathi lagtu)"},
    {"scene": "紧急", "zh": "最近的医院在哪里？", "en": "Where is the nearest hospital?", "gu": "નજીકની હોસ્પિટલ ક્યાં છે? (Najikni hospital kya chhe?)"},
    {"scene": "紧急", "zh": "请报警", "en": "Please call the police", "gu": "પોલીસને ફોન કરો (Policene phone karo)"},
]


def list_scenes():
    """返回短语库中所有场景（按出现顺序去重）。"""
    seen = []
    for p in PHRASES:
        if p["scene"] not in seen:
            seen.append(p["scene"])
    return seen


def search_phrases(keyword=None, scene=None):
    """按场景和/或关键词查短语。

    keyword 在中文、英文、古吉拉特语三栏中做不区分大小写的子串匹配；
    两个条件都给时取交集，都不给时返回全部。
    """
    result = list(PHRASES)
    if scene:
        result = [p for p in result if p["scene"] == scene]
    if keyword:
        kw = str(keyword).lower()
        result = [
            p for p in result
            if kw in p["zh"].lower() or kw in p["en"].lower() or kw in p["gu"].lower()
        ]
    return result


# ---------------------------------------------------------------------------
# 记账
# ---------------------------------------------------------------------------
DEFAULT_EXPENSE_FILE = os.path.join(os.path.expanduser("~"), ".india_toolbox_expenses.json")


def _load_expenses(path):
    if not os.path.exists(path):
        return []
    with open(path, "r", encoding="utf-8") as f:
        content = f.read().strip()
    if not content:
        return []
    try:
        data = json.loads(content)
    except json.JSONDecodeError as exc:
        raise ValueError(f"记账文件 {path} 不是合法 JSON：{exc}") from exc
    if not isinstance(data, list):
        raise ValueError(f"记账文件 {path} 格式不对：应为 JSON 数组")
    return data


def _save_expenses(path, records):
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)


def add_expense(path, amount, category, note="", expense_date=None):
    """新增一条记账记录并写入 JSON 文件，返回该记录 dict。"""
    amount = float(amount)
    if amount == 0:
        raise ValueError("金额不能为 0")
    if not str(category).strip():
        raise ValueError("分类不能为空，例如：餐饮 / 交通 / 购物")
    record = {
        "date": expense_date or date.today().isoformat(),
        "category": str(category).strip(),
        "amount": amount,
        "note": str(note or ""),
    }
    # 校验日期格式
    try:
        date.fromisoformat(record["date"])
    except ValueError as exc:
        raise ValueError(f"日期格式不对：{record['date']}，请用 YYYY-MM-DD") from exc
    records = _load_expenses(path)
    records.append(record)
    _save_expenses(path, records)
    return record


def list_expenses(path):
    """返回全部记账记录（list）。"""
    return _load_expenses(path)


def expense_stats(path):
    """记账统计：总笔数、总金额、按分类汇总。"""
    records = _load_expenses(path)
    by_category = Counter()
    total = 0.0
    for r in records:
        amount = float(r.get("amount", 0))
        total += amount
        by_category[str(r.get("category", "未分类"))] += amount
    return {
        "count": len(records),
        "total": round(total, 2),
        "by_category": {k: round(v, 2) for k, v in sorted(by_category.items())},
    }


# ---------------------------------------------------------------------------
# 密码
# ---------------------------------------------------------------------------
def generate_password(length=16, use_symbols=True, use_digits=True,
                      use_upper=True, use_lower=True):
    """生成随机密码（使用 secrets 模块），保证包含每个启用的字符类别。"""
    length = int(length)
    if length < 4:
        raise ValueError("密码长度至少为 4")
    pools = []
    if use_lower:
        pools.append(string.ascii_lowercase)
    if use_upper:
        pools.append(string.ascii_uppercase)
    if use_digits:
        pools.append(string.digits)
    if use_symbols:
        pools.append("!@#$%^&*()-_=+")
    if not pools:
        raise ValueError("至少启用一种字符类型")
    if length < len(pools):
        raise ValueError(f"密码长度 {length} 小于字符类别数 {len(pools)}")
    chars = [secrets.choice(pool) for pool in pools]
    alphabet = "".join(pools)
    chars += [secrets.choice(alphabet) for _ in range(length - len(chars))]
    # Fisher-Yates 洗牌（用 secrets 保证随机性）
    for i in range(len(chars) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        chars[i], chars[j] = chars[j], chars[i]
    return "".join(chars)


# ---------------------------------------------------------------------------
# 字数统计
# ---------------------------------------------------------------------------
def count_text(text):
    """统计文本：总字符、不含空白字符、行数、英文单词数、中文字符数。"""
    text = str(text)
    return {
        "chars": len(text),
        "chars_no_space": len(re.sub(r"\s", "", text)),
        "lines": text.count("\n") + 1 if text else 0,
        "words": len(re.findall(r"[A-Za-z0-9']+", text)),
        "chinese_chars": len(re.findall(r"[\u4e00-\u9fff]", text)),
    }


# ---------------------------------------------------------------------------
# JSON 格式化
# ---------------------------------------------------------------------------
def format_json(text, indent=2):
    """校验并格式化 JSON 文本，返回格式化后的字符串；非法时抛 ValueError。"""
    try:
        data = json.loads(text)
    except (json.JSONDecodeError, TypeError) as exc:
        raise ValueError(f"JSON 不合法：{exc}") from exc
    return json.dumps(data, ensure_ascii=False, indent=int(indent), sort_keys=False)


# ---------------------------------------------------------------------------
# lakh / crore
# ---------------------------------------------------------------------------
LAKH = 100_000          # 1 lakh = 10 万
CRORE = 10_000_000      # 1 crore = 1000 万 = 100 lakh


def lakh_to_number(value, unit="lakh"):
    """把 lakh/crore 数值换算成普通数字。unit: 'lakh' 或 'crore'。"""
    unit = str(unit).lower()
    if unit == "lakh":
        return float(value) * LAKH
    if unit == "crore":
        return float(value) * CRORE
    raise ValueError(f"不支持的单位：{unit}，请用 lakh 或 crore")


def number_to_lakh_crore(number):
    """把普通数字换算成 lakh / crore 表示，返回 dict。"""
    number = float(number)
    return {
        "number": number,
        "lakh": number / LAKH,
        "crore": number / CRORE,
    }


def format_indian_number(number):
    """按印度计数习惯格式化数字（千位后每两位一组），如 12,34,567。"""
    number = float(number)
    sign = "-" if number < 0 else ""
    number = abs(number)
    if number == int(number):
        int_part, frac = str(int(number)), ""
    else:
        int_part, frac_part = f"{number:.2f}".split(".")
        frac = "." + frac_part
    if len(int_part) <= 3:
        return sign + int_part + frac
    head, tail = int_part[:-3], int_part[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return sign + ",".join(groups + [tail]) + frac



# ---------------------------------------------------------------------------
# 内置词典（中 / 英 / 古吉拉特语 / 印地语，48 词，与网页版 data/dictionary.js 同源摘选）
# ---------------------------------------------------------------------------
DICTIONARY_CATEGORIES = {
    "food": "食物", "home": "家居", "transport": "交通",
    "body": "身体健康", "number": "数字量词", "time": "时间日期",
}

DICTIONARY = [
    {'cat': 'food', 'zh': '洋葱', 'en': 'onion', 'gu': 'ડુંગળી', 'hi': 'प्याज़'},
    {'cat': 'food', 'zh': '土豆', 'en': 'potato', 'gu': 'બટાકા', 'hi': 'आलू'},
    {'cat': 'food', 'zh': '番茄', 'en': 'tomato', 'gu': 'ટામેટા', 'hi': 'टमाटर'},
    {'cat': 'food', 'zh': '青辣椒', 'en': 'green chilli', 'gu': 'લીલા મરચા', 'hi': 'हरी मिर्च'},
    {'cat': 'food', 'zh': '红辣椒', 'en': 'red chilli', 'gu': 'લાલ મરચું', 'hi': 'लाल मिर्च'},
    {'cat': 'food', 'zh': '生姜', 'en': 'ginger', 'gu': 'આદુ', 'hi': 'अदरक'},
    {'cat': 'food', 'zh': '大蒜', 'en': 'garlic', 'gu': 'લસણ', 'hi': 'लहसुन'},
    {'cat': 'food', 'zh': '香菜', 'en': 'coriander leaves', 'gu': 'કોથમીર', 'hi': 'धनिया पत्ता'},
    {'cat': 'food', 'zh': '柠檬', 'en': 'lemon', 'gu': 'લીંબુ', 'hi': 'नींबू'},
    {'cat': 'food', 'zh': '黄瓜', 'en': 'cucumber', 'gu': 'કાકડી', 'hi': 'खीरा'},
    {'cat': 'home', 'zh': '房子', 'en': 'house', 'gu': 'ઘર', 'hi': 'घर'},
    {'cat': 'home', 'zh': '房间', 'en': 'room', 'gu': 'રૂમ', 'hi': 'कमरा'},
    {'cat': 'home', 'zh': '门', 'en': 'door', 'gu': 'દરવાજો', 'hi': 'दरवाज़ा'},
    {'cat': 'home', 'zh': '钥匙', 'en': 'key', 'gu': 'ચાવી', 'hi': 'चाबी'},
    {'cat': 'home', 'zh': '床', 'en': 'bed', 'gu': 'પલંગ', 'hi': 'पलंग'},
    {'cat': 'home', 'zh': '枕头', 'en': 'pillow', 'gu': 'ઓશીકું', 'hi': 'तकिया'},
    {'cat': 'home', 'zh': '毯子', 'en': 'blanket', 'gu': 'ધાબળો', 'hi': 'कंबल'},
    {'cat': 'home', 'zh': '毛巾', 'en': 'towel', 'gu': 'ટુવાલ', 'hi': 'तौलिया'},
    {'cat': 'transport', 'zh': '三轮车（rickshaw）', 'en': 'auto-rickshaw', 'gu': 'રિક્ષા', 'hi': 'रिक्शा'},
    {'cat': 'transport', 'zh': '出租车', 'en': 'taxi', 'gu': 'ટેક્સી', 'hi': 'टैक्सी'},
    {'cat': 'transport', 'zh': '公交车', 'en': 'bus', 'gu': 'બસ', 'hi': 'बस'},
    {'cat': 'transport', 'zh': '火车', 'en': 'train', 'gu': 'ટ્રેન', 'hi': 'ट्रेन'},
    {'cat': 'transport', 'zh': '火车站', 'en': 'railway station', 'gu': 'રેલવે સ્ટેશન', 'hi': 'रेलवे स्टेशन'},
    {'cat': 'transport', 'zh': '机场', 'en': 'airport', 'gu': 'એરપોર્ટ', 'hi': 'हवाई अड्डा'},
    {'cat': 'transport', 'zh': '飞机', 'en': 'aeroplane', 'gu': 'વિમાન', 'hi': 'हवाई जहाज़'},
    {'cat': 'transport', 'zh': '自行车', 'en': 'bicycle', 'gu': 'સાયકલ', 'hi': 'साइकिल'},
    {'cat': 'body', 'zh': '头', 'en': 'head', 'gu': 'માથું', 'hi': 'सिर'},
    {'cat': 'body', 'zh': '眼睛', 'en': 'eye', 'gu': 'આંખ', 'hi': 'आँख'},
    {'cat': 'body', 'zh': '耳朵', 'en': 'ear', 'gu': 'કાન', 'hi': 'कान'},
    {'cat': 'body', 'zh': '鼻子', 'en': 'nose', 'gu': 'નાક', 'hi': 'नाक'},
    {'cat': 'body', 'zh': '嘴巴', 'en': 'mouth', 'gu': 'મોં', 'hi': 'मुँह'},
    {'cat': 'body', 'zh': '牙齿', 'en': 'tooth', 'gu': 'દાંત', 'hi': 'दाँत'},
    {'cat': 'body', 'zh': '脖子', 'en': 'neck', 'gu': 'ગરદન', 'hi': 'गर्दन'},
    {'cat': 'body', 'zh': '肩膀', 'en': 'shoulder', 'gu': 'ખભો', 'hi': 'कंधा'},
    {'cat': 'number', 'zh': '1（一）', 'en': 'one (1)', 'gu': 'એક', 'hi': 'एक'},
    {'cat': 'number', 'zh': '2（二）', 'en': 'two (2)', 'gu': 'બે', 'hi': 'दो'},
    {'cat': 'number', 'zh': '3（三）', 'en': 'three (3)', 'gu': 'ત્રણ', 'hi': 'तीन'},
    {'cat': 'number', 'zh': '4（四）', 'en': 'four (4)', 'gu': 'ચાર', 'hi': 'चार'},
    {'cat': 'number', 'zh': '5（五）', 'en': 'five (5)', 'gu': 'પાંચ', 'hi': 'पाँच'},
    {'cat': 'number', 'zh': '6（六）', 'en': 'six (6)', 'gu': 'છ', 'hi': 'छह'},
    {'cat': 'number', 'zh': '7（七）', 'en': 'seven (7)', 'gu': 'સાત', 'hi': 'सात'},
    {'cat': 'time', 'zh': '今天', 'en': 'today', 'gu': 'આજે', 'hi': 'आज'},
    {'cat': 'time', 'zh': '明天', 'en': 'tomorrow', 'gu': 'કાલે', 'hi': 'कल (आने वाला)'},
    {'cat': 'time', 'zh': '昨天', 'en': 'yesterday', 'gu': 'ગઈકાલે', 'hi': 'कल (बीता हुआ)'},
    {'cat': 'time', 'zh': '早上', 'en': 'morning', 'gu': 'સવાર', 'hi': 'सुबह'},
    {'cat': 'time', 'zh': '中午', 'en': 'noon', 'gu': 'બપોર', 'hi': 'दोपहर'},
    {'cat': 'time', 'zh': '下午', 'en': 'afternoon', 'gu': 'બપોર પછી', 'hi': 'दोपहर बाद'},
    {'cat': 'time', 'zh': '傍晚', 'en': 'evening', 'gu': 'સાંજ', 'hi': 'शाम'},
]


def list_dictionary_categories():
    """返回词典分类 {英文键: 中文名} 的副本。"""
    return dict(DICTIONARY_CATEGORIES)


def search_dictionary(keyword=None, category=None):
    """查内置词典。

    keyword 在中文、英文、古吉拉特语、印地语四栏中做不区分大小写的子串匹配；
    category 可用英文键（food/home/transport/body/number/time）或中文名（食物等）。
    两个条件都给时取交集，都不给时返回全部 48 词。未知分类抛 ValueError。
    """
    result = list(DICTIONARY)
    if category:
        cat = str(category).strip()
        if cat in DICTIONARY_CATEGORIES:
            key = cat
        elif cat in DICTIONARY_CATEGORIES.values():
            key = next(k for k, v in DICTIONARY_CATEGORIES.items() if v == cat)
        else:
            raise ValueError(
                f"没有这个词典分类：{category}，可用："
                + "、".join(f"{k}({v})" for k, v in DICTIONARY_CATEGORIES.items())
            )
        result = [w for w in result if w["cat"] == key]
    if keyword:
        kw = str(keyword).strip().lower()
        result = [
            w for w in result
            if kw in w["zh"].lower() or kw in w["en"].lower()
            or kw in w["gu"].lower() or kw in w["hi"].lower()
        ]
    return result


# ---------------------------------------------------------------------------
# 印度节日（2026-2027，与网页版 js/calendar.js 同表）
# ---------------------------------------------------------------------------
# estimated=True 为预计日期（印度教农历推算 / 伊斯兰观月），可能前后差一天，
# 以印度/古吉拉特邦政府官方公布与工厂放假通知为准；end_date 为多日节日结束日。
HOLIDAYS = [
    {'date': '2026-01-01', 'zh': '元旦', 'en': "New Year's Day", 'estimated': False},
    {'date': '2026-01-14', 'zh': '风筝节', 'en': 'Uttarayan / Makar Sankranti', 'estimated': False},
    {'date': '2026-01-26', 'zh': '共和国日', 'en': 'Republic Day', 'estimated': False},
    {'date': '2026-02-15', 'zh': '湿婆之夜', 'en': 'Maha Shivaratri', 'estimated': False},
    {'date': '2026-03-04', 'zh': '洒红节', 'en': 'Holi', 'estimated': False},
    {'date': '2026-03-21', 'zh': '开斋节', 'en': 'Eid-ul-Fitr', 'estimated': True},
    {'date': '2026-03-26', 'zh': '罗摩诞辰', 'en': 'Ram Navami', 'estimated': False},
    {'date': '2026-03-31', 'zh': '大雄诞辰', 'en': 'Mahavir Jayanti', 'estimated': False},
    {'date': '2026-04-03', 'zh': '耶稣受难日', 'en': 'Good Friday', 'estimated': False},
    {'date': '2026-05-01', 'zh': '古吉拉特邦日', 'en': 'Gujarat Day', 'estimated': False},
    {'date': '2026-05-01', 'zh': '佛陀诞辰', 'en': 'Buddha Purnima', 'estimated': False},
    {'date': '2026-05-27', 'zh': '古尔邦节', 'en': 'Eid-ul-Zuha (Bakrid)', 'estimated': True},
    {'date': '2026-06-26', 'zh': '穆哈兰姆', 'en': 'Muharram', 'estimated': True},
    {'date': '2026-08-15', 'zh': '独立日', 'en': 'Independence Day', 'estimated': False},
    {'date': '2026-08-26', 'zh': '圣纪节', 'en': 'Milad-un-Nabi', 'estimated': True},
    {'date': '2026-08-28', 'zh': '兄妹节', 'en': 'Raksha Bandhan', 'estimated': False},
    {'date': '2026-09-04', 'zh': '黑天诞辰', 'en': 'Janmashtami', 'estimated': False},
    {'date': '2026-09-14', 'zh': '象头神节', 'en': 'Ganesh Chaturthi', 'estimated': False},
    {'date': '2026-10-02', 'zh': '甘地诞辰', 'en': 'Gandhi Jayanti', 'estimated': False},
    {'date': '2026-10-11', 'zh': '九夜节', 'en': 'Navratri', 'estimated': False, 'end_date': '2026-10-19'},
    {'date': '2026-10-20', 'zh': '十胜节', 'en': 'Dussehra (Vijayadashami)', 'estimated': False},
    {'date': '2026-11-08', 'zh': '排灯节', 'en': 'Diwali (Deepavali)', 'estimated': False},
    {'date': '2026-11-10', 'zh': '古吉拉特新年', 'en': 'Bestu Varas (Gujarati New Year)', 'estimated': False},
    {'date': '2026-11-24', 'zh': '锡克教祖诞辰', 'en': 'Guru Nanak Jayanti', 'estimated': False},
    {'date': '2026-12-25', 'zh': '圣诞节', 'en': 'Christmas', 'estimated': False},
    {'date': '2027-01-01', 'zh': '元旦', 'en': "New Year's Day", 'estimated': False},
    {'date': '2027-01-15', 'zh': '风筝节', 'en': 'Uttarayan / Makar Sankranti', 'estimated': False},
    {'date': '2027-01-26', 'zh': '共和国日', 'en': 'Republic Day', 'estimated': False},
    {'date': '2027-03-06', 'zh': '湿婆之夜', 'en': 'Maha Shivaratri', 'estimated': False},
    {'date': '2027-03-10', 'zh': '开斋节', 'en': 'Eid-ul-Fitr', 'estimated': True},
    {'date': '2027-03-23', 'zh': '洒红节', 'en': 'Holi', 'estimated': False},
    {'date': '2027-03-26', 'zh': '耶稣受难日', 'en': 'Good Friday', 'estimated': False},
    {'date': '2027-04-15', 'zh': '罗摩诞辰', 'en': 'Ram Navami', 'estimated': False},
    {'date': '2027-04-19', 'zh': '大雄诞辰', 'en': 'Mahavir Jayanti', 'estimated': False},
    {'date': '2027-05-01', 'zh': '古吉拉特邦日', 'en': 'Gujarat Day', 'estimated': False},
    {'date': '2027-05-17', 'zh': '古尔邦节', 'en': 'Eid-ul-Zuha (Bakrid)', 'estimated': True},
    {'date': '2027-05-20', 'zh': '佛陀诞辰', 'en': 'Buddha Purnima', 'estimated': False},
    {'date': '2027-06-16', 'zh': '穆哈兰姆', 'en': 'Muharram', 'estimated': True},
    {'date': '2027-08-15', 'zh': '独立日', 'en': 'Independence Day', 'estimated': False},
    {'date': '2027-08-15', 'zh': '圣纪节', 'en': 'Milad-un-Nabi', 'estimated': True},
    {'date': '2027-08-17', 'zh': '兄妹节', 'en': 'Raksha Bandhan', 'estimated': False},
    {'date': '2027-08-25', 'zh': '黑天诞辰', 'en': 'Janmashtami', 'estimated': False},
    {'date': '2027-09-04', 'zh': '象头神节', 'en': 'Ganesh Chaturthi', 'estimated': False},
    {'date': '2027-09-30', 'zh': '九夜节', 'en': 'Navratri', 'estimated': False, 'end_date': '2027-10-08'},
    {'date': '2027-10-02', 'zh': '甘地诞辰', 'en': 'Gandhi Jayanti', 'estimated': False},
    {'date': '2027-10-09', 'zh': '十胜节', 'en': 'Dussehra (Vijayadashami)', 'estimated': False},
    {'date': '2027-10-29', 'zh': '排灯节', 'en': 'Diwali (Deepavali)', 'estimated': False},
    {'date': '2027-10-30', 'zh': '古吉拉特新年', 'en': 'Bestu Varas (Gujarati New Year)', 'estimated': False},
    {'date': '2027-11-14', 'zh': '锡克教祖诞辰', 'en': 'Guru Nanak Jayanti', 'estimated': True},
    {'date': '2027-12-25', 'zh': '圣诞节', 'en': 'Christmas', 'estimated': False},
]


def _coerce_date(value, label="日期"):
    """把 None / date / 'YYYY-MM-DD' 字符串统一成 date 对象。"""
    if value is None:
        return date.today()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value).strip())
    except ValueError as exc:
        raise ValueError(f"{label}格式不对：{value}，请用 YYYY-MM-DD") from exc


def list_holidays(year=None, today=None, upcoming_only=False):
    """列 2026-2027 印度节日，每条附 days_until（距今天数，今天=0、明天=1、昨天=-1）。

    year 只看某一年（2026 或 2027）；today 可固定“今天”（date 或 'YYYY-MM-DD'，供测试）；
    upcoming_only=True 时只返回今天及以后的节日。
    """
    base = _coerce_date(today, "今天")
    result = []
    for h in HOLIDAYS:
        holiday_date = date.fromisoformat(h["date"])
        if year is not None and holiday_date.year != int(year):
            continue
        days = (holiday_date - base).days
        if upcoming_only and days < 0:
            continue
        row = dict(h)
        row["days_until"] = days
        result.append(row)
    return result


def next_holiday(today=None):
    """返回下一个未过的节日（含 days_until）；表内没有时返回 None。"""
    upcoming = list_holidays(today=today, upcoming_only=True)
    return upcoming[0] if upcoming else None


# ---------------------------------------------------------------------------
# 月度预算（存在记账 JSON 旁边的预算文件里，也可用 --budget-file 指定）
# ---------------------------------------------------------------------------
def budget_file_for(expense_file):
    """预算文件路径：与记账文件同目录，文件名加 _budget 后缀。

    例：~/.india_toolbox_expenses.json -> ~/.india_toolbox_expenses_budget.json
         /tmp/expenses.json            -> /tmp/expenses_budget.json
    """
    path = os.path.abspath(str(expense_file))
    directory, name = os.path.split(path)
    stem, ext = os.path.splitext(name)
    return os.path.join(directory, stem + "_budget" + (ext or ".json"))


def _resolve_budget_file(expense_file, budget_file):
    return budget_file or budget_file_for(expense_file or DEFAULT_EXPENSE_FILE)


def set_budget(amount, expense_file=None, budget_file=None):
    """设置每月预算（INR，必须 >0），写入预算文件，返回写入的 dict。"""
    amount = float(amount)
    if amount <= 0:
        raise ValueError("月度预算必须大于 0（单位 INR），例如 budget set 20000")
    path = _resolve_budget_file(expense_file, budget_file)
    data = {
        "monthly_budget_inr": amount,
        "currency": "INR",
        "updated_at": date.today().isoformat(),
    }
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    return data


def get_budget(expense_file=None, budget_file=None):
    """读取每月预算（INR float）；未设置返回 None；文件损坏抛 ValueError。"""
    path = _resolve_budget_file(expense_file, budget_file)
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        content = f.read().strip()
    if not content:
        return None
    try:
        data = json.loads(content)
    except json.JSONDecodeError as exc:
        raise ValueError(f"预算文件 {path} 不是合法 JSON：{exc}") from exc
    value = data.get("monthly_budget_inr") if isinstance(data, dict) else data
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def clear_budget(expense_file=None, budget_file=None):
    """清除月度预算（删除预算文件）。原本有预算返回 True，没有返回 False。"""
    path = _resolve_budget_file(expense_file, budget_file)
    if os.path.exists(path):
        os.remove(path)
        return True
    return False


def budget_status(month=None, expense_file=None, budget_file=None, today=None):
    """某月预算执行情况与超支提醒。

    month: 'YYYY-MM'，缺省为本月（today 可固定“今天”供测试）。
    返回 {month, budget, spent, remaining, percent, over, level, message}：
      level: 'unset' 未设预算 / 'ok' 正常 / 'warn' 已用 >=80% / 'over' 已超支。
    """
    expense_path = expense_file or DEFAULT_EXPENSE_FILE
    if month:
        month = str(month).strip()
        if not re.fullmatch(r"\d{4}-\d{2}", month) or not (1 <= int(month[5:7]) <= 12):
            raise ValueError(f"月份格式不对：{month}，请用 YYYY-MM，例如 2026-12")
    else:
        month = _coerce_date(today, "今天").strftime("%Y-%m")
    budget = get_budget(expense_path, budget_file)
    spent = round(sum(
        float(r.get("amount", 0))
        for r in _load_expenses(expense_path)
        if str(r.get("date", "")).startswith(month)
    ), 2)
    if not budget:
        return {
            "month": month, "budget": None, "spent": spent,
            "remaining": None, "percent": None, "over": False,
            "level": "unset",
            "message": f"{month} 未设置月度预算，本月已花 {spent:,.2f} INR，"
                       "可用 budget set 金额 设置。",
        }
    remaining = round(budget - spent, 2)
    percent = round(spent / budget * 100, 1)
    if spent > budget:
        level, over = "over", True
        message = (f"⚠️ {month} 已超支：预算 {budget:,.2f} INR，已花 {spent:,.2f} INR"
                   f"（{percent}%），超出 {-remaining:,.2f} INR。")
    elif percent >= 80:
        level, over = "warn", False
        message = (f"⚠️ {month} 预算快用完了：已花 {spent:,.2f} / {budget:,.2f} INR"
                   f"（{percent}%），还剩 {remaining:,.2f} INR。")
    else:
        level, over = "ok", False
        message = (f"{month} 预算正常：已花 {spent:,.2f} / {budget:,.2f} INR"
                   f"（{percent}%），还剩 {remaining:,.2f} INR。")
    return {
        "month": month, "budget": budget, "spent": spent,
        "remaining": remaining, "percent": percent, "over": over,
        "level": level, "message": message,
    }


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def _fmt_num(value):
    """友好地格式化数字：整数不带小数点，其余保留至多 4 位小数。"""
    value = float(value)
    if value == int(value):
        return f"{int(value):,}"
    return f"{value:,.4f}".rstrip("0").rstrip(".")


def build_parser():
    parser = argparse.ArgumentParser(
        prog="india_toolbox",
        description="印度生活百宝箱：汇率 / 单位 / 短语 / 记账 / 密码 / 字数 / JSON / lakh / 词典 / 节日 / 预算",
    )
    parser.add_argument("--version", action="version",
                        version=f"india_toolbox {__version__}", help="显示版本号")
    sub = parser.add_subparsers(dest="command", metavar="子命令")

    p = sub.add_parser("fx", help="汇率换算 INR/CNY/USD")
    p.add_argument("amount", type=float, help="金额")
    p.add_argument("from_currency", help="源货币：INR/CNY/USD")
    p.add_argument("to_currency", help="目标货币：INR/CNY/USD")
    p.add_argument("--rate", type=float, default=None,
                   help="直接汇率（1 单位源货币 = 多少目标货币），覆盖默认参考汇率")

    p = sub.add_parser("units", help="温度/长度/重量换算")
    p.add_argument("value", type=float, help="数值")
    p.add_argument("from_unit", help="源单位，如 C、km、kg、lb、jin")
    p.add_argument("to_unit", help="目标单位，如 F、mile、g")

    p = sub.add_parser("phrase", help="查中英古吉拉特语短语")
    p.add_argument("keyword", nargs="?", default=None, help="关键词（中/英/古语均可）")
    p.add_argument("--scene", default=None,
                   help=f"按场景筛选：{'/'.join(list_scenes())}")
    p.add_argument("--list-scenes", action="store_true", help="列出所有场景")

    p = sub.add_parser("expense", help="记账 add/list/stats")
    p.add_argument("action", choices=["add", "list", "stats"], help="操作：add/list/stats")
    p.add_argument("--amount", type=float, default=None, help="金额（add 时必填，单位 INR）")
    p.add_argument("--category", default=None, help="分类（add 时必填，如 餐饮）")
    p.add_argument("--note", default="", help="备注")
    p.add_argument("--date", default=None, help="日期 YYYY-MM-DD，默认今天")
    p.add_argument("--file", default=DEFAULT_EXPENSE_FILE,
                   help=f"记账 JSON 文件路径（默认 {DEFAULT_EXPENSE_FILE}）")

    p = sub.add_parser("password", help="生成随机密码")
    p.add_argument("--length", type=int, default=16, help="密码长度，默认 16")
    p.add_argument("--no-symbols", action="store_true", help="不使用符号")
    p.add_argument("--count", type=int, default=1, help="生成几个，默认 1")

    p = sub.add_parser("count", help="字数统计")
    p.add_argument("text", nargs="?", default=None, help="要统计的文本")
    p.add_argument("--file", default=None, help="从文件读取文本统计")

    p = sub.add_parser("jsonfmt", help="JSON 格式化与校验")
    p.add_argument("text", nargs="?", default=None, help="JSON 文本")
    p.add_argument("--file", default=None, help="从文件读取 JSON")
    p.add_argument("--indent", type=int, default=2, help="缩进空格数，默认 2")

    p = sub.add_parser("lakh", help="lakh/crore 换算")
    p.add_argument("value", type=float, help="数值")
    p.add_argument("--from", dest="from_unit", default="lakh",
                   choices=["lakh", "crore", "inr"],
                   help="输入单位：lakh（默认）/crore/inr（普通数字）")

    p = sub.add_parser("dictionary", help="查内置词典（中/英/古/印，48 词）")
    p.add_argument("keyword", nargs="?", default=None, help="关键词（中/英/古/印均可）")
    p.add_argument("--cat", "--category", dest="category", default=None,
                   help="按分类筛选：food/home/transport/body/number/time 或中文名")
    p.add_argument("--list-cats", action="store_true", help="列出所有分类")

    p = sub.add_parser("holiday", help="列 2026-2027 印度节日与距今天数")
    p.add_argument("--year", type=int, default=None, choices=[2026, 2027],
                   help="只看某一年（2026 或 2027），默认两年都列")
    p.add_argument("--upcoming", action="store_true", help="只列今天及以后的节日")
    p.add_argument("--next", action="store_true", help="只显示下一个节日")
    p.add_argument("--today", default=None, help="把“今天”固定为 YYYY-MM-DD（测试/预演用）")

    p = sub.add_parser("budget", help="月度预算 set/show/check/clear")
    p.add_argument("action", choices=["set", "show", "check", "clear"],
                   help="set 设置 / show 查看 / check 本月超支检查 / clear 清除")
    p.add_argument("amount", nargs="?", type=float, default=None,
                   help="每月预算金额 INR（set 时必填）")
    p.add_argument("--month", default=None, help="检查哪个月 YYYY-MM，默认本月（check 用）")
    p.add_argument("--file", default=DEFAULT_EXPENSE_FILE,
                   help=f"记账 JSON 文件路径（默认 {DEFAULT_EXPENSE_FILE}），预算文件自动放在它旁边")
    p.add_argument("--budget-file", default=None,
                   help="直接指定预算文件路径（覆盖自动位置）")
    return parser


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    if not args.command:
        parser.print_help()
        return 0
    try:
        if args.command == "fx":
            result = convert_fx(args.amount, args.from_currency,
                                args.to_currency, rate=args.rate)
            note = "（使用指定汇率）" if args.rate else "（默认参考汇率，可用 --rate 覆盖）"
            print(f"{_fmt_num(args.amount)} {args.from_currency.upper()} = "
                  f"{_fmt_num(result)} {args.to_currency.upper()} {note}")

        elif args.command == "units":
            result = convert_unit(args.value, args.from_unit, args.to_unit)
            print(f"{_fmt_num(args.value)} {args.from_unit} = "
                  f"{_fmt_num(result)} {args.to_unit}")

        elif args.command == "phrase":
            if args.list_scenes:
                print("可用场景：" + "、".join(list_scenes()))
                return 0
            if args.scene and args.scene not in list_scenes():
                print(f"没有这个场景：{args.scene}。可用场景："
                      f"{'、'.join(list_scenes())}", file=sys.stderr)
                return 1
            rows = search_phrases(keyword=args.keyword, scene=args.scene)
            if not rows:
                print("没有找到匹配的短语，换个关键词试试，"
                      f"或用 --scene 按场景查（{'/'.join(list_scenes())}）。")
                return 0
            for r in rows:
                print(f"[{r['scene']}] {r['zh']} | {r['en']} | {r['gu']}")
            print(f"共 {len(rows)} 条")

        elif args.command == "expense":
            if args.action == "add":
                if args.amount is None or not args.category:
                    print("记账 add 需要 --amount 和 --category，"
                          "例如：expense add --amount 250 --category 餐饮 --note 午饭",
                          file=sys.stderr)
                    return 1
                rec = add_expense(args.file, args.amount, args.category,
                                  note=args.note, expense_date=args.date)
                print(f"已记账：{rec['date']} {rec['category']} "
                      f"{_fmt_num(rec['amount'])} INR {rec['note']}".rstrip())
            elif args.action == "list":
                records = list_expenses(args.file)
                if not records:
                    print("暂无记账记录，用 expense add 添加第一条吧。")
                for r in records:
                    print(f"{r.get('date','')}  {r.get('category','')}  "
                          f"{_fmt_num(r.get('amount', 0))} INR  {r.get('note','')}".rstrip())
            else:  # stats
                stats = expense_stats(args.file)
                print(f"共 {stats['count']} 笔，合计 {_fmt_num(stats['total'])} INR")
                for cat, amt in stats["by_category"].items():
                    print(f"  {cat}: {_fmt_num(amt)} INR")

        elif args.command == "password":
            if args.count < 1:
                print("--count 至少为 1", file=sys.stderr)
                return 1
            for _ in range(args.count):
                print(generate_password(length=args.length,
                                        use_symbols=not args.no_symbols))

        elif args.command == "count":
            if args.file:
                if not os.path.exists(args.file):
                    print(f"文件不存在：{args.file}", file=sys.stderr)
                    return 1
                with open(args.file, "r", encoding="utf-8") as f:
                    text = f.read()
            elif args.text is not None:
                text = args.text
            else:
                print("请提供文本，或用 --file 指定文件，"
                      "例如：count \"你好 India\"", file=sys.stderr)
                return 1
            stats = count_text(text)
            print(f"总字符：{stats['chars']}，不含空白：{stats['chars_no_space']}，"
                  f"行数：{stats['lines']}，英文单词：{stats['words']}，"
                  f"中文字符：{stats['chinese_chars']}")

        elif args.command == "jsonfmt":
            if args.file:
                if not os.path.exists(args.file):
                    print(f"文件不存在：{args.file}", file=sys.stderr)
                    return 1
                with open(args.file, "r", encoding="utf-8") as f:
                    text = f.read()
            elif args.text is not None:
                text = args.text
            else:
                print("请提供 JSON 文本，或用 --file 指定文件", file=sys.stderr)
                return 1
            print(format_json(text, indent=args.indent))
            print("JSON 合法 ✓", file=sys.stderr)

        elif args.command == "lakh":
            if args.from_unit == "inr":
                conv = number_to_lakh_crore(args.value)
                print(f"{format_indian_number(args.value)} = "
                      f"{_fmt_num(conv['lakh'])} lakh = {_fmt_num(conv['crore'])} crore")
            else:
                number = lakh_to_number(args.value, args.from_unit)
                conv = number_to_lakh_crore(number)
                print(f"{_fmt_num(args.value)} {args.from_unit} = "
                      f"{format_indian_number(number)}"
                      f"（= {_fmt_num(conv['lakh'])} lakh = {_fmt_num(conv['crore'])} crore）")

        elif args.command == "dictionary":
            if args.list_cats:
                print("可用分类：" + "、".join(
                    f"{k}({v})" for k, v in list_dictionary_categories().items()))
                return 0
            rows = search_dictionary(keyword=args.keyword, category=args.category)
            if not rows:
                print("没有找到匹配的词，换个关键词试试，或用 --cat 按分类查"
                      "（food/home/transport/body/number/time）。")
                return 0
            for w in rows:
                print(f"[{DICTIONARY_CATEGORIES[w['cat']]}] {w['zh']} | {w['en']} | "
                      f"{w['gu']} | {w['hi']}")
            print(f"共 {len(rows)} 词")

        elif args.command == "holiday":
            if args.next:
                nxt = next_holiday(today=args.today)
                rows = [nxt] if nxt else []
            else:
                rows = list_holidays(year=args.year, today=args.today,
                                     upcoming_only=args.upcoming)
            if not rows:
                print("这个范围内没有节日了（节日表覆盖 2026-2027 年）。")
                return 0
            for h in rows:
                days = h["days_until"]
                when = "就是今天" if days == 0 else (
                    f"还有 {days} 天" if days > 0 else f"已过 {-days} 天")
                span = f" ~ {h['end_date']}" if h.get("end_date") else ""
                est = "（预计日期，以官方公布为准）" if h.get("estimated") else ""
                print(f"{h['date']}{span}  {h['zh']} / {h['en']}  {when}{est}")
            print(f"共 {len(rows)} 个节日")

        elif args.command == "budget":
            if args.action == "set":
                if args.amount is None:
                    print("设置预算需要金额，例如：budget set 20000", file=sys.stderr)
                    return 1
                data = set_budget(args.amount, expense_file=args.file,
                                  budget_file=args.budget_file)
                print(f"月度预算已设置：{_fmt_num(data['monthly_budget_inr'])} INR/月"
                      f"（存于 {_resolve_budget_file(args.file, args.budget_file)}）")
            elif args.action == "show":
                budget = get_budget(args.file, args.budget_file)
                if budget is None:
                    print("还没有设置月度预算，用 budget set 金额 设置，例如 budget set 20000。")
                else:
                    print(f"当前月度预算：{_fmt_num(budget)} INR/月")
            elif args.action == "clear":
                if clear_budget(args.file, args.budget_file):
                    print("月度预算已清除。")
                else:
                    print("原本就没有设置月度预算，无需清除。")
            else:  # check
                status = budget_status(month=args.month, expense_file=args.file,
                                       budget_file=args.budget_file)
                print(status["message"])
    except ValueError as exc:
        print(f"出错了：{exc}", file=sys.stderr)
        return 1
    except OSError as exc:
        print(f"文件读写出错：{exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
