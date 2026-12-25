#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""india_toolbox 单元测试（unittest，纯标准库）。"""

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from india_toolbox import (  # noqa: E402
    DICTIONARY,
    HOLIDAYS,
    PHRASES,
    budget_file_for,
    budget_status,
    clear_budget,
    get_budget,
    list_dictionary_categories,
    list_holidays,
    next_holiday,
    search_dictionary,
    set_budget,
    add_expense,
    convert_fx,
    convert_length,
    convert_temperature,
    convert_unit,
    convert_weight,
    count_text,
    expense_stats,
    format_indian_number,
    format_json,
    generate_password,
    lakh_to_number,
    list_expenses,
    list_scenes,
    main,
    number_to_lakh_crore,
    search_phrases,
)


class TestFx(unittest.TestCase):
    def test_fx_default_rate(self):
        # 1 USD = 83.5 INR（默认参考汇率）
        self.assertAlmostEqual(convert_fx(1, "USD", "INR"), 83.5)
        self.assertAlmostEqual(convert_fx(83.5, "INR", "USD"), 1.0)
        # 大小写不敏感
        self.assertAlmostEqual(convert_fx(100, "cny", "inr"), 1150.0)

    def test_fx_custom_rate(self):
        self.assertAlmostEqual(convert_fx(100, "CNY", "INR", rate=12.0), 1200.0)
        with self.assertRaises(ValueError):
            convert_fx(100, "CNY", "INR", rate=0)
        with self.assertRaises(ValueError):
            convert_fx(100, "EUR", "INR")


class TestUnits(unittest.TestCase):
    def test_temperature(self):
        self.assertAlmostEqual(convert_temperature(100, "C", "F"), 212.0)
        self.assertAlmostEqual(convert_temperature(32, "F", "C"), 0.0)
        self.assertAlmostEqual(convert_temperature(0, "C", "K"), 273.15)

    def test_length_and_weight(self):
        self.assertAlmostEqual(convert_length(1, "km", "m"), 1000.0)
        self.assertAlmostEqual(convert_length(1, "mile", "km"), 1.609344, places=6)
        self.assertAlmostEqual(convert_weight(1, "kg", "g"), 1000.0)
        self.assertAlmostEqual(convert_weight(2, "jin", "kg"), 1.0)
        self.assertAlmostEqual(convert_weight(1, "lb", "kg"), 0.45359237, places=8)

    def test_convert_unit_auto_and_mismatch(self):
        self.assertAlmostEqual(convert_unit(0, "C", "F"), 32.0)
        self.assertAlmostEqual(convert_unit(500, "g", "kg"), 0.5)
        with self.assertRaises(ValueError):
            convert_unit(1, "kg", "km")
        with self.assertRaises(ValueError):
            convert_unit(1, "xyz", "m")


class TestPhrase(unittest.TestCase):
    def test_phrase_library_size_and_scenes(self):
        self.assertGreaterEqual(len(PHRASES), 30)
        for scene in ("日常", "购物", "餐饮", "交通", "工作", "紧急"):
            self.assertIn(scene, list_scenes())
        for p in PHRASES:
            self.assertTrue(p["zh"] and p["en"] and p["gu"])

    def test_search_phrases(self):
        by_scene = search_phrases(scene="餐饮")
        self.assertTrue(by_scene)
        self.assertTrue(all(p["scene"] == "餐饮" for p in by_scene))
        by_keyword = search_phrases(keyword="多少钱")
        self.assertTrue(any("How much" in p["en"] for p in by_keyword))
        by_english = search_phrases(keyword="spicy")
        self.assertGreaterEqual(len(by_english), 2)
        self.assertEqual(search_phrases(keyword="不存在的词xyz"), [])
        self.assertEqual(len(search_phrases()), len(PHRASES))


class TestExpense(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.tmp.name, "expenses.json")

    def tearDown(self):
        self.tmp.cleanup()

    def test_add_list_stats(self):
        add_expense(self.path, 250, "餐饮", note="午饭", expense_date="2026-12-25")
        add_expense(self.path, 100, "交通", note="打车", expense_date="2026-12-25")
        add_expense(self.path, 150, "餐饮", note="晚饭", expense_date="2026-12-26")
        records = list_expenses(self.path)
        self.assertEqual(len(records), 3)
        stats = expense_stats(self.path)
        self.assertEqual(stats["count"], 3)
        self.assertEqual(stats["total"], 500.0)
        self.assertEqual(stats["by_category"]["餐饮"], 400.0)
        self.assertEqual(stats["by_category"]["交通"], 100.0)

    def test_expense_empty_and_invalid(self):
        self.assertEqual(list_expenses(self.path), [])
        self.assertEqual(expense_stats(self.path)["total"], 0.0)
        with self.assertRaises(ValueError):
            add_expense(self.path, 0, "餐饮")
        with self.assertRaises(ValueError):
            add_expense(self.path, 10, "餐饮", expense_date="25-12-2026")


class TestPassword(unittest.TestCase):
    def test_password_length_and_classes(self):
        pwd = generate_password(length=20)
        self.assertEqual(len(pwd), 20)
        self.assertTrue(any(c.islower() for c in pwd))
        self.assertTrue(any(c.isupper() for c in pwd))
        self.assertTrue(any(c.isdigit() for c in pwd))
        no_symbol = generate_password(length=12, use_symbols=False)
        self.assertTrue(no_symbol.isalnum())
        # 两次生成应不同（随机性）
        self.assertNotEqual(generate_password(16), generate_password(16))

    def test_password_invalid_length(self):
        with self.assertRaises(ValueError):
            generate_password(length=3)


class TestCountAndJson(unittest.TestCase):
    def test_count_text(self):
        stats = count_text("你好 India\n第二行 hello")
        self.assertEqual(stats["chinese_chars"], 5)
        self.assertEqual(stats["words"], 2)
        self.assertEqual(stats["lines"], 2)
        self.assertEqual(count_text("")["chars"], 0)

    def test_format_json(self):
        formatted = format_json('{"b":1,"a":[1,2]}')
        self.assertEqual(json.loads(formatted), {"b": 1, "a": [1, 2]})
        self.assertIn("\n", formatted)
        with self.assertRaises(ValueError):
            format_json("{not json}")


class TestLakh(unittest.TestCase):
    def test_lakh_crore_conversion(self):
        self.assertEqual(lakh_to_number(1, "lakh"), 100_000)
        self.assertEqual(lakh_to_number(1, "crore"), 10_000_000)
        self.assertEqual(lakh_to_number(2.5, "lakh"), 250_000)
        conv = number_to_lakh_crore(500_000)
        self.assertEqual(conv["lakh"], 5.0)
        self.assertEqual(conv["crore"], 0.05)
        with self.assertRaises(ValueError):
            lakh_to_number(1, "million")

    def test_indian_number_format(self):
        self.assertEqual(format_indian_number(1000), "1,000")
        self.assertEqual(format_indian_number(100000), "1,00,000")
        self.assertEqual(format_indian_number(1234567), "12,34,567")


class TestCli(unittest.TestCase):
    def test_cli_smoke(self):
        self.assertEqual(main(["fx", "100", "CNY", "INR"]), 0)
        self.assertEqual(main(["units", "37", "C", "F"]), 0)
        self.assertEqual(main(["lakh", "5"]), 0)
        self.assertEqual(main(["phrase", "--scene", "购物"]), 0)
        self.assertEqual(main(["count", "你好 India"]), 0)
        # 友好报错：返回 1 而不是抛异常
        self.assertEqual(main(["fx", "100", "EUR", "INR"]), 1)
        self.assertEqual(main(["jsonfmt", "{bad"]), 1)


class TestDictionary(unittest.TestCase):
    def test_dictionary_size_and_fields(self):
        self.assertGreaterEqual(len(DICTIONARY), 40)
        for w in DICTIONARY:
            self.assertTrue(w["zh"] and w["en"] and w["gu"] and w["hi"])
            self.assertIn(w["cat"], list_dictionary_categories())

    def test_search_dictionary_zh_en_and_category(self):
        by_zh = search_dictionary(keyword="洋葱")
        self.assertTrue(any(w["en"] == "onion" for w in by_zh))
        by_en = search_dictionary(keyword="ONION")  # 英文不区分大小写
        self.assertTrue(any(w["zh"] == "洋葱" for w in by_en))
        food = search_dictionary(category="food")
        self.assertTrue(food and all(w["cat"] == "food" for w in food))
        self.assertEqual(search_dictionary(category="食物"), food)  # 中文分类名
        self.assertEqual(len(search_dictionary()), len(DICTIONARY))
        self.assertEqual(search_dictionary(keyword="不存在的词xyz"), [])
        with self.assertRaises(ValueError):
            search_dictionary(category="不存在的分类")


class TestHoliday(unittest.TestCase):
    def test_holidays_cover_2026_2027(self):
        years = {h["date"][:4] for h in HOLIDAYS}
        self.assertEqual(years, {"2026", "2027"})
        self.assertGreaterEqual(len(list_holidays(year=2026, today="2026-01-01")), 20)
        self.assertGreaterEqual(len(list_holidays(year=2027, today="2026-01-01")), 20)
        dates = [h["date"] for h in HOLIDAYS]
        self.assertEqual(dates, sorted(dates))

    def test_holiday_days_until_and_next(self):
        rows = list_holidays(year=2026, today="2026-12-25")
        christmas = [h for h in rows if h["date"] == "2026-12-25"][0]
        self.assertEqual(christmas["days_until"], 0)
        self.assertEqual(christmas["zh"], "圣诞节")
        nxt = next_holiday(today="2026-12-26")
        self.assertEqual(nxt["date"], "2027-01-01")
        self.assertEqual(nxt["days_until"], 6)
        upcoming = list_holidays(today="2027-12-01", upcoming_only=True)
        self.assertTrue(all(h["days_until"] >= 0 for h in upcoming))
        self.assertIsNone(next_holiday(today="2028-01-01"))
        with self.assertRaises(ValueError):
            list_holidays(today="25-12-2026")


class TestBudget(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.tmp.name, "expenses.json")

    def tearDown(self):
        self.tmp.cleanup()

    def test_budget_file_location_and_set_get_clear(self):
        # 预算文件在记账 JSON 旁边：expenses.json -> expenses_budget.json
        self.assertEqual(budget_file_for(self.path),
                         os.path.join(self.tmp.name, "expenses_budget.json"))
        self.assertIsNone(get_budget(self.path))
        set_budget(20000, expense_file=self.path)
        self.assertTrue(os.path.exists(budget_file_for(self.path)))
        self.assertEqual(get_budget(self.path), 20000.0)
        self.assertTrue(clear_budget(self.path))
        self.assertIsNone(get_budget(self.path))
        self.assertFalse(clear_budget(self.path))
        with self.assertRaises(ValueError):
            set_budget(0, expense_file=self.path)

    def test_budget_status_ok_warn_over_unset(self):
        add_expense(self.path, 900, "餐饮", expense_date="2026-12-10")
        add_expense(self.path, 500, "交通", expense_date="2026-11-10")  # 上月不计
        unset = budget_status(month="2026-12", expense_file=self.path)
        self.assertEqual(unset["level"], "unset")
        self.assertEqual(unset["spent"], 900.0)
        set_budget(2000, expense_file=self.path)
        ok = budget_status(month="2026-12", expense_file=self.path)
        self.assertEqual((ok["level"], ok["over"], ok["remaining"]), ("ok", False, 1100.0))
        set_budget(1000, expense_file=self.path)
        warn = budget_status(month="2026-12", expense_file=self.path)
        self.assertEqual(warn["level"], "warn")  # 已用 90% >= 80%
        self.assertIn("快用完了", warn["message"])
        set_budget(800, expense_file=self.path)
        over = budget_status(month="2026-12", expense_file=self.path)
        self.assertEqual((over["level"], over["over"]), ("over", True))
        self.assertIn("已超支", over["message"])
        with self.assertRaises(ValueError):
            budget_status(month="2026-13", expense_file=self.path)

    def test_budget_custom_budget_file(self):
        custom = os.path.join(self.tmp.name, "my_budget.json")
        set_budget(5000, budget_file=custom)
        self.assertEqual(get_budget(budget_file=custom), 5000.0)
        status = budget_status(month="2026-12", expense_file=self.path,
                               budget_file=custom)
        self.assertEqual(status["budget"], 5000.0)


class TestNewCli(unittest.TestCase):
    def test_cli_dictionary_holiday_budget(self):
        self.assertEqual(main(["dictionary", "洋葱"]), 0)
        self.assertEqual(main(["dictionary", "--cat", "food"]), 0)
        self.assertEqual(main(["dictionary", "--list-cats"]), 0)
        self.assertEqual(main(["dictionary", "--cat", "不存在"]), 1)
        self.assertEqual(main(["holiday", "--next", "--today", "2026-12-26"]), 0)
        self.assertEqual(main(["holiday", "--year", "2027", "--today", "2026-12-25"]), 0)
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "expenses.json")
            self.assertEqual(main(["budget", "set", "1000", "--file", path]), 0)
            self.assertEqual(main(["budget", "show", "--file", path]), 0)
            self.assertEqual(main(["budget", "check", "--month", "2026-12",
                                   "--file", path]), 0)
            self.assertEqual(main(["budget", "clear", "--file", path]), 0)
            self.assertEqual(main(["budget", "set", "--file", path]), 1)  # 缺金额


if __name__ == "__main__":
    unittest.main()
