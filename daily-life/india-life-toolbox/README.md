# 印度生活百宝箱 · India Life Toolbox

离线可用的印度日常生活工具箱，为在印度 Surat / Kamrej 生活、不懂英语的中文用户而做。
一个页面搞定：双语沟通、算钱、记账、换算、比价、紧急卡。**不联网也能用，数据只存你手机浏览器里。**

## 手机怎么打开（最重要）
方法一（推荐）：把整个 `india-life-toolbox` 文件夹下载到手机，用浏览器（Chrome/Safari）打开里面的 `index.html`，收藏到主屏幕，以后点开就能用。
方法二：电脑上双击 `index.html` 也能用。
注意：购物清单、记账、紧急卡等数据存在浏览器 localStorage 里，**清浏览器缓存会清掉**，记账请定期导出 CSV 备份；换手机时把 CSV 带过去。

## 功能一览

### 1. 🗣️ 双语应急卡片
外卖取餐、打车出行、购物、医院、酒店、求助、日常 10 个场景（另含维修/银行/天气问路），120 条短语，
每条都有中文 / 英文 / 古吉拉特语 / 印地语对照。
- 点场景标签筛选，或搜索中文关键词（如“辣”“多少钱”“地址”）。
- **点任意卡片**会弹出大字版，把手机递给对方看即可。
- 每条可**复制**，也可点 🔊 **朗读**（用手机自带语音，英文/古语/印地语）。
- 外卖场景重点句：请到门口打电话给我、我马上下来取、不要放门口。

### 2. 💱 汇率换算
卢比 INR / 人民币 CNY / 美元 USD 三币互换。
- 默认汇率只是参考，**请按当天实际汇率手动改**（改一次自动保存）。
- 常用金额一键换算；每次换算自动记历史，可清空。
- 买东西时快速判断：这件东西合多少人民币。

### 3. 🛒 购物清单 + 日常记账
- 购物清单：加物品、数量、预估价，买到就勾选，可清空已买。
- 记账：按餐饮/交通/购物/住宿/医疗/其他分类记 INR 开销，看本月总计和分类占比条。
- **导出 CSV**：记账和清单都能导出（Excel/WPS 直接打开，中文不乱码）。

### 4. 📐 单位换算
温度 °C/°F/K、长度、重量（含斤）、面积（含亩）、体积、速度、数据量，
以及印度计数法 **lakh（=10万）/ crore（=1000万）** 与中文万/亿互换——
印度人报价说 “2 lakh” 就是 20 万卢比，别听错。

### 5. 📱 手机价格对比
录入机型：印度价（INR）、中国价（CNY）、屏幕/芯片/内存/存储/电池/相机。
勾选 2–4 台并排对比，自动把印度价折成人民币算差价。
可一键载入示例数据看效果（示例价格请自行核对，以实际售价为准）。

### 6. 🆘 紧急信息卡
填姓名、电话、印度地址、紧急联系人、血型、过敏史，生成大字双语卡片：
地址电话放大给司机/外卖员看，可打印、可截图、可复制地址。
页面附印度紧急号码：112 综合、108 救护车、100 报警（以当地为准）。

### 7. 📖 双语词典 / 📅 节日时间 / 🎴 英语闪卡 / 🚆 出行助手
183 个日常词四语词典；2026-2027 印度节日表与时区转换；84 张英语闪卡+小测验；出行方式对比、火车 PNR 解读、打包清单、地址收藏。

### 8. 🧮 通用小工具
密码生成（长度/字符集可选）、字数统计、JSON 格式化校验、
时间戳转换、颜色 HEX↔RGB 转换。

## Python 命令行版
不用浏览器也能用（纯标准库，无需安装）：
```bash
python3 india_toolbox.py --help
python3 india_toolbox.py fx 1000 INR CNY          # 1000卢比合多少人民币
python3 india_toolbox.py units 30 C F             # 30摄氏度是多少华氏度
python3 india_toolbox.py phrase 外卖               # 查双语短语
python3 india_toolbox.py lakh 2.5                 # 2.5 lakh 是多少
python3 india_toolbox.py expense add 餐饮 250 午饭  # 记一笔账
python3 india_toolbox.py expense stats            # 看分类统计
python3 india_toolbox.py password 16              # 生成16位密码
python3 india_toolbox.py count "要统计的文字"
python3 india_toolbox.py jsonfmt '{"a":1}'
```
跑测试：`python3 -m unittest discover -s tests -v`

## 文件结构
```
india-life-toolbox/
├── index.html          页面入口
├── css/style.css       样式（手机优先、深色模式、打印）
├── js/app.js           主框架（标签/主题/首页）
├── js/phrases.js       双语卡片
├── js/money.js         汇率
├── js/shopping.js      购物清单+记账
├── js/units.js         单位换算
├── js/phones.js        手机比价
├── js/emergency.js     紧急卡
├── js/utils-tools.js   通用小工具
├── data/phrases.js     四语短语数据
├── data/phones-sample.json  示例手机数据
├── data/sample_expenses.csv 示例记账数据
├── india_toolbox.py    Python 命令行版
└── tests/test_toolbox.py    Python 测试
```

## 说明
- 汇率、手机价格均为手动/示例数据，不保证准确，交易前请核对。
- 短语为日常沟通用，医疗/法律等重要场合请找专业翻译。
- 紧急情况请直接拨打 112。
