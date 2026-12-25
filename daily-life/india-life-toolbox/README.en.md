# India Life Toolbox · 印度生活百宝箱

An offline toolbox for everyday life in India, built for Chinese speakers living in
Surat / Kamrej who don't speak English. One page covers bilingual communication,
currency math, expense tracking, unit conversion, phone price comparison and an
emergency card. **It works without a network connection, and your data stays in
your own phone's browser.**

> 中文说明见 [README.md](README.md)；详细场景指南见
> [docs/使用指南.md](docs/使用指南.md)，数据与隐私细节见
> [docs/数据与隐私说明.md](docs/数据与隐私说明.md)。

## How to open it on your phone (most important)

- **Option 1 (recommended):** Download the whole `india-life-toolbox` folder to
  your phone, open `index.html` inside it with a browser (Chrome / Safari), then
  bookmark it or add it to your home screen. After that, one tap opens it —
  no network needed, because every page, style, script and phrase/dictionary
  dataset is a local file (no CDN, no online fonts).
- **Option 2:** On a computer, just double-click `index.html`.
- **Option 3 (hosted / PWA):** If the toolbox is served over http(s), the first
  online visit caches the app shell via a service worker (`sw.js`) and the web
  app manifest (`manifest.webmanifest`) lets the browser offer "Add to Home
  Screen", so it launches full-screen like an app and keeps working offline.
  Note: in this mode, a newer version only becomes the offline version after
  you have opened it once while online.

⚠️ Keep the folder intact — copying only `index.html` gives a blank page.
Shopping lists, expenses and the emergency card live in the browser's
`localStorage`, so **clearing browser site data erases them**. Export your
expenses to CSV regularly as a backup, and take that CSV with you when you
change phones (see [Data & privacy](#data--privacy)).

## Features

### 1. 🗣️ Bilingual phrase cards
10 everyday scenes — food-delivery pickup, taxi/rides, shopping, hospital,
hotel, asking for help, daily life, plus repairs, banking and weather/directions —
with 120 phrases, each in Chinese / English / Gujarati / Hindi.
- Filter by scene tab, or search by a Chinese keyword (e.g. “辣” spicy,
  “多少钱” how much, “地址” address).
- **Tap any card** to open a large-text view — just hand the phone to the other
  person and let them read.
- Every phrase can be **copied**, or read aloud with 🔊 **text-to-speech**
  (the phone's built-in voice; English / Gujarati / Hindi, subject to the
  voice packs installed on the device).
- Key delivery lines are included: "Please call me when you arrive",
  "I will come down to pick it up right away", "Please don't leave it at the door".

### 2. 💱 Currency converter
Convert between Indian rupees (INR), Chinese yuan (CNY) and US dollars (USD).
- The built-in rates are only a rough reference — **edit them to the day's real
  rate** (saved automatically after one edit).
- One-tap conversion for common amounts; every conversion is kept in a history
  list you can clear.
- Handy while shopping: instantly see what something costs in yuan.

### 3. 🛒 Shopping list + expense tracker
- Shopping list: add items, quantities and estimated prices, tick things off as
  you buy them, clear bought items in one go.
- Expenses: record INR spending by category (food / transport / shopping /
  housing / medical / other), see the monthly total and per-category share bars,
  and set a monthly budget.
- **CSV export**: both expenses and the shopping list export to CSV
  (UTF-8 with BOM, so Excel/WPS open the Chinese text without mojibake).
  Expenses can also be **imported** from CSV — that is the supported way to
  move them to a new phone.

### 4. 📐 Unit converter
Temperature (°C/°F/K), length, weight (including Chinese 斤 jin), area
(including 亩 mu), volume, speed and data size — plus the Indian numbering
system, **lakh (= 100,000) / crore (= 10,000,000)**, converted to and from
Chinese 万/亿. When someone quotes "2 lakh", that is ₹200,000 — don't mishear it.

### 5. 📱 Phone price comparison
Enter phone models with their India price (INR), China price (CNY) and specs
(screen / chip / RAM / storage / battery / camera). Tick 2–4 models to compare
them side by side; the India price is converted to yuan automatically so the
price gap is obvious. Sample data can be loaded with one tap to see how it
looks (sample prices are illustrative — check the real selling price yourself).

### 6. 🆘 Emergency info card
Fill in your name, phone, address in India, emergency contact, blood type and
allergies to generate a large-text bilingual card: address and phone shown big
for drivers and delivery riders. It can be printed, screenshotted, or the
address copied as plain text. The page also lists Indian emergency numbers:
112 (general), 108 (ambulance), 100 (police) — subject to local practice.

### 7. 📖 Dictionary / 📅 Holidays & time / 🎴 Flashcards / 🚆 Travel helper
A 183-word everyday dictionary in four languages; a 2026–2027 Indian holiday
table with time-zone conversion; 84 English flashcards with a quiz; and a
travel helper with transport-mode comparison, train PNR reading, a packing
list and saved addresses.

### 8. 🧮 General mini-tools
Password generator (configurable length/character sets), character counter,
JSON formatter/validator, timestamp converter, and HEX↔RGB colour conversion.

## Modules

| Tab | Module file | What it does | Stores data? |
|---|---|---|---|
| 🏠 Home | `js/app.js` | Entry points, India/Beijing clocks, quick facts, theme | Theme only |
| 🗣️ Phrase cards | `js/phrases.js` + `data/phrases.js` | 120 phrases × 4 languages, large-text view, copy, TTS | No |
| 💱 Currency | `js/money.js` | INR/CNY/USD conversion, editable rates, history | Rates + last 50 conversions |
| 🛒 Shopping & expenses | `js/shopping.js` | Shopping list, categorised expenses, budget, CSV in/out | Yes |
| 📐 Units | `js/units.js` | Everyday units + lakh/crore | No |
| 📱 Phone prices | `js/phones.js` | India vs China price/spec comparison | Models you enter |
| 🆘 Emergency card | `js/emergency.js` | Large-text bilingual card, print/copy | Yes (sensitive) |
| 📖 Dictionary | `js/dictionary.js` + `data/dictionary.js` | 183 words × 4 languages | No |
| 📅 Holidays & time | `js/calendar.js` | 2026–2027 holidays, time-zone conversion | No |
| 🎴 Flashcards | `js/flashcards.js` | 84 English cards + quiz | Mastered/unfamiliar marks |
| 🚆 Travel helper | `js/travel.js` | Transport comparison, PNR, packing list, saved addresses | Packing list + addresses (sensitive) |
| 🧮 Mini-tools | `js/utils-tools.js` | Passwords, counting, JSON, timestamps, colours | No (passwords are never saved) |

## Python command-line version

No browser needed — pure standard library, nothing to install:

```bash
python3 india_toolbox.py --help
python3 india_toolbox.py fx 1000 INR CNY            # how many yuan is ₹1,000?
python3 india_toolbox.py units 30 C F               # 30 °C in Fahrenheit
python3 india_toolbox.py phrase 外卖                 # look up bilingual phrases
python3 india_toolbox.py lakh 2.5                   # what is 2.5 lakh?
python3 india_toolbox.py expense add --category 餐饮 --amount 250 --note 午饭
python3 india_toolbox.py expense stats              # totals by category
python3 india_toolbox.py budget set 20000           # monthly budget (INR)
python3 india_toolbox.py budget check               # this month vs budget
python3 india_toolbox.py dictionary --list-cats     # built-in dictionary (48 words)
python3 india_toolbox.py holiday --next             # next Indian holiday
python3 india_toolbox.py password 16                # generate a 16-char password
python3 india_toolbox.py count "text to count"
python3 india_toolbox.py jsonfmt '{"a":1}'
```

CLI expenses are stored in a local JSON file
(`~/.india_toolbox_expenses.json` by default; use `--file` to change it), and
the budget in a sibling file. The CLI and the web version do **not** share data
automatically — move expenses between them via CSV.

Run the tests:

```bash
python3 -m unittest discover -s tests -v
node tests/test_js.js
```

## Data & privacy

- **No server, no account, no analytics.** The web version makes no network
  requests of its own (the service worker only caches this site's own files for
  offline use). Text-to-speech and copy-to-clipboard happen on-device.
- Everything you enter (expenses, shopping list, emergency card, saved
  addresses, rates, flashcard progress…) is stored only in your browser's
  `localStorage`, under keys starting with `ilt_`. It is **not encrypted** —
  anyone who can unlock your phone and open your browser can read it, so keep a
  lock-screen password and don't fill in the emergency card on a shared computer.
- The flip side: clearing browser site data, switching browsers, or using a
  private/incognito window can make the data disappear, and it does not follow
  you to a new phone by itself. **Export expenses to CSV about once a month**,
  screenshot the emergency card, and import the CSV on the new phone.
  Stick to one browser and one way of opening the toolbox so the data stays in
  one place.
- Full details — every storage key, the CSV formats, how to clear data, how to
  migrate to a new phone, and how offline/PWA mode works — are in
  [docs/数据与隐私说明.md](docs/数据与隐私说明.md) (Chinese).

## Project layout

```
india-life-toolbox/
├── index.html              page entry point
├── css/style.css           styles (mobile-first, dark mode, print)
├── js/app.js               shell (tabs / theme / home)
├── js/phrases.js           bilingual phrase cards
├── js/money.js             currency converter
├── js/shopping.js          shopping list + expenses
├── js/units.js             unit converter
├── js/phones.js            phone price comparison
├── js/emergency.js         emergency card
├── js/dictionary.js        four-language dictionary
├── js/calendar.js          holidays & time zones
├── js/flashcards.js        English flashcards
├── js/travel.js            travel helper
├── js/utils-tools.js       general mini-tools
├── data/phrases.js         phrase data (4 languages)
├── data/dictionary.js      dictionary data (4 languages)
├── data/phones-sample.json sample phone data
├── data/sample_expenses.csv sample expense data (importable)
├── docs/使用指南.md         scenario-based user guide (Chinese)
├── docs/数据与隐私说明.md    data & privacy details (Chinese)
├── manifest.webmanifest    PWA manifest
├── sw.js                   service worker (offline cache)
├── icon.svg                app icon
├── india_toolbox.py        Python CLI version
└── tests/                  Python + JS tests
```

## Disclaimer

- Exchange rates and phone prices are manually entered / sample data and are
  not guaranteed accurate or current. The toolbox does not fetch live rates;
  before exchanging money, paying, or buying, check the bank's / seller's rate
  or price for the day and update the rate in the tool.
- Phrases and dictionary entries are plain everyday translations. For medical,
  legal, contractual or other high-stakes situations, use a professional
  interpreter instead of relying on the cards.
- Holiday dates for 2026–2027 that are marked as estimated (lunar-calendar and
  moon-sighting festivals) may be off by a day; actual days off vary by state
  and employer — follow official government / workplace notices.
- In a real emergency, call **112** directly — don't stop to open this toolbox.
