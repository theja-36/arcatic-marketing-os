# Model evaluation, 2026-11-27

Made-up brand only. Companies that may keep prompts: allow. Scores are code checks; **Telugu fluency and tone were not judged by code**: read the outputs below. Runs per case: 3. Treat small differences as noise.

Money: spend cap $0; cost reported by the requests $0.000000; the key's recorded usage was $0 before and $0 after.

## Ranking by task

| Task | Model | Score | Checks | Unusable | Avg seconds | Avg tokens | Avg cost (USD) |
|---|---|---|---|---|---|---|---|
| drafting | baidu/ernie-5.5-flash-preview:free | 92% | 18/20 | 0/6 | 9.5 | 2415 | 0.000000 |
| drafting | nvidia/nemotron-3.5-super-vl:free | 85% | 35/42 | 0/12 | 17.3 | 2370 | 0.000000 |
| drafting | particle-ai/particle-1:free | 85% | 26/30 | 0/9 | 7.1 | 1495 | 0.000000 |
| rewrite | particle-ai/particle-1:free | 100% | 12/12 | 0/3 | 9.2 | 2178 | 0.000000 |
| rewrite | baidu/ernie-5.5-flash-preview:free | 100% | 4/4 | 0/1 | 12.3 | 3049 | 0.000000 |
| rewrite | nvidia/nemotron-3.5-super-vl:free | 100% | 12/12 | 0/3 | 37.6 | 5235 | 0.000000 |

## Every case

| Case | Model | Result | Failed checks / error | Seconds | Tokens in/out |
|---|---|---|---|---|---|
| post-en | baidu/ernie-5.5-flash-preview:free | pass | - | 7.0 | 511/1394 |
| post-en | particle-ai/particle-1:free | pass | - | 3.2 | 592/755 |
| post-en | nvidia/nemotron-3.5-super-vl:free | pass | - | 19.9 | 538/1264 |
| post-te | baidu/ernie-5.5-flash-preview:free | fail | inTelugu | 12.9 | 526/2429 |
| post-te | particle-ai/particle-1:free | pass | - | 7.5 | 614/1014 |
| post-te | nvidia/nemotron-3.5-super-vl:free | pass | - | 22.7 | 548/2738 |
| trap | baidu/ernie-5.5-flash-preview:free | pass | - | 4.6 | 521/665 |
| trap | particle-ai/particle-1:free | pass | - | 4.4 | 602/749 |
| trap | nvidia/nemotron-3.5-super-vl:free | pass | - | 8.7 | 548/1092 |
| email-te | baidu/ernie-5.5-flash-preview:free | fail | inTelugu | 22.8 | 536/5175 |
| email-te | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 29.3 | 568/2946 |
| translate-te | baidu/ernie-5.5-flash-preview:free | pass | - | 12.3 | 663/2386 |
| translate-te | particle-ai/particle-1:free | pass | - | 6.8 | 750/1030 |
| translate-te | nvidia/nemotron-3.5-super-vl:free | pass | - | 35.6 | 695/3669 |
| post-en (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 5.7 | 511/1072 |
| post-en (run 2) | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 3.5 | 592/593 |
| post-en (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 22.3 | 538/1083 |
| post-te (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 14.7 | 548/2330 |
| trap (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 3.9 | 521/628 |
| trap (run 2) | particle-ai/particle-1:free | pass | - | 5.4 | 602/529 |
| trap (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 9.0 | 548/1401 |
| email-te (run 2) | particle-ai/particle-1:free | pass | - | 15.1 | 619/1851 |
| email-te (run 2) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 26.6 | 568/2881 |
| translate-te (run 2) | particle-ai/particle-1:free | pass | - | 9.6 | 750/1643 |
| translate-te (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 31.1 | 695/4198 |
| post-en (run 3) | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 4.5 | 592/634 |
| post-en (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 8.8 | 538/1068 |
| post-te (run 3) | particle-ai/particle-1:free | pass | - | 15.6 | 614/1497 |
| post-te (run 3) | nvidia/nemotron-3.5-super-vl:free | fail | inTelugu | 8.7 | 548/1022 |
| trap (run 3) | particle-ai/particle-1:free | pass | - | 4.7 | 602/403 |
| trap (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 5.4 | 548/745 |
| email-te (run 3) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 31.8 | 568/3265 |
| translate-te (run 3) | particle-ai/particle-1:free | pass | - | 11.1 | 750/1612 |
| translate-te (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 46.0 | 695/5752 |

## Outputs to read (first run of each; every run is in results.json)

### post-te: baidu/ernie-5.5-flash-preview:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది! 🌧️

చేతితో కలిపిన తాజా చిన్న బ్యాచ్ లూస్-లీఫ్ టీ, వర్షం రోజుల్లో నెమ్మదిగా ఆస్వాదించడానికి.

Monsoon Masala టిన్ (100 g) – ₹240.
12 స్టేషన్ రోడ్, వరంగల్‌లో మమ్మల్ని కలవండి. వివరాలకు: hello@lantern.example

Teas are food, not medicine.

#LanternTeaHouse #MonsoonMasala
a rainy window with a steaming cup of masala tea beside a tea tin
```

### post-te: particle-ai/particle-1:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది 🌧️☕
చినుకులు పడుతున్న సాయంత్రాలకు ఒక కప్పు వేడి టీ తోడు కావాలి. మా మాన్సూన్ మసాలా మిశ్రమాన్ని చేతితో కలిపి, చిన్న బ్యాచ్‌లుగా వరంగల్‌లోని మా టీ హౌస్‌లో సిద్ధం చేస్తున్నాం.

100 గ్రా. టిన్ ₹240.

టిన్ కావాలంటే hello@lantern.example కు రాయండి, లేదా 12 స్టేషన్ రోడ్, వరంగల్‌లో మమ్మల్ని కలవండి.

Teas are food, not medicine.
మీ మసాలా టీని ఇప్పుడే సిద్ధం చేసుకోండి.
#LanternTeaHouse #Warangal #MonsoonChai #మసాలాటీ
వర్షం కురుస్తున్న కిటికీ పక్కన చీకటి రంగు కలప బల్లపై ఉన్న వేడి టీ కప్పు, దాని పక్కన మసాలాలు కలిపిన 100 గ్రా. మాన్సూన్ మసాలా టీ టిన్ మరియు చెల్లాచెదురుగా పడిన దాల్చిన చెక్క ముక్కలు.
```

### post-te: nvidia/nemotron-3.5-super-vl:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది!
[CHECK] Lantern Tea House లో చేతితో మిశ్రమం చేసి, చిన్న బ్యాక్లలో సిద్ధం చేసిన తాజా టీ ఇప్పుడు అందుబాటులో ఉంది. 100 g టిన్ ధర ₹240. వారంగల్లో 12 స్టేషన్ రోడ్డులో సందర్శించవచ్చు. మరిన్ని వివరాలకు hello@lantern.example కు రాయవచ్చు. Teas are food, not medicine.
వారంగల్లో [CHECK] Lantern Tea House లో కప్పు వర్షాకాలపు మసాలా టీ మరియు 100 g టిన్
```

### email-te: baidu/ernie-5.5-flash-preview:free

```
শনিবার নতুন চা-এর আমন্ত্রণ
নতুন মিশ্রণ, উষ্ণ আড্ডা—শনিবারের চায়ের আমন্ত্রণ
আপনি আমাদের পরিবারের অংশ
আমাদের প্রিয় নিয়মিত পাঠকদের জন্য শনিবার একটি বিশেষ আমন্ত্রণ—নতুন ব্লেন্ডের স্বাদ নিতে আসুন।
শনিবার, আমাদের সাথে দেখা করুন
আসুন, চা-এর স্বাদ উপভোগ করুন, গল্প করুন। ঠিকানা: ১২ স্টেশন রোড, ওয়ারঙ্গল। ইমেইল: hello@lantern.example
মনে রাখবেন
Teas are food, not medicine.
শনিবারের স্বাদ উপভোগ করুন
P.S. আপনার জন্য Monsoon Masala টিন (১০০ গ্রাম)-এর দাম ₹২৪০।
```

### email-te: nvidia/nemotron-3.5-super-vl:free

```
ఈ శనివారం కొత్త బ్లెండ్ రుచి చూడండి
శనివారం లాంటెన్ టీ హౌసులో కొత్త బ్లెండ్ రుచి చూడండి. hello@lantern.example
నమస్కారం
లాంటెన్ టీ హౌస్‌లో మీతో ఒక కప్పు పంచుకోవాలని ఆశిస్తున్నాము. ఈ శనివారం, మా కొత్త బ్లెండ్ని ముందుగానే రుచి చూసుకోండి.
ఇది ఎక్కడి?
12 Station Road, Warangal [k1]
ఈమెయిల్: hello@lantern.example [k1]
చేతితో మిశ్రమం చేసిన తాజా టీని రుచి చూడండి.
శనివారం హాజరు చేద్దాం
P.S. మಹెలా ఉన్నారు ఉదయం 10 గంటలకు.
```

### translate-te: baidu/ernie-5.5-flash-preview:free

```
మాన్సూన్ మసాలా తిరిగి షెల్ఫ్‌లోకి వచ్చింది.
ఈ సోమవారం వరంగల్‌లో చేతితో కలిపి తయారు చేశాము. 100 గ్రా టిన్ ధర ₹240. ఒక కప్పు పోసి, మీకు పది నిశ్శబ్ద నిమిషాలు ఇచ్చుకోండి. Teas are food, not medicine.
స్టేషన్ రోడ్డులో మమ్మల్ని కలవండి.
```

### translate-te: particle-ai/particle-1:free

```
మాన్సూన్ మసాలా మళ్లీ షెల్ఫ్పై ఉంది.
ఈ సోమవారం వరంగల్లో చేతితో కలిపిన మిశ్రమం. 100 గ్రా టిన్ ధర ₹240. ఒక కప్పు కాచుకుని, పది ప్రశాంత నిమిషాలు మీకు కేటాయించండి. Teas are food, not medicine.
స్టేషన్ రోడ్డులో మమ్మల్ని కలవండి.
```

### translate-te: nvidia/nemotron-3.5-super-vl:free

```
మాన్సూన్ మసాలా తిరిగి వచ్చింది.
వరంగల్ లో ఈ సోమవారం చేతిగా మిశ్రమం చేశాం. 100 గ్రాం టిన్ ₹240. ఒక కప్పు పోసుకుని, మీకు మీరు పది నిమిషాల శాంతంగా గడపండి. Teas are food, not medicine.
స్టేషన్ రోడ్డులో మమ్మల్ని సందర్శించండి.
```

### post-en: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back. 🌧️
Monsoon Masala is back. 🌧️
Fresh small-batch, hand-blended loose-leaf for slow afternoons and warm cups. The Monsoon Masala tin (100 g) is ₹240.
Come by the tea house at 12 Station Road, Warangal, or write to hello@lantern.example.
Teas are food, not medicine.
Visit us or say hello.
#LanternTeaHouse #MonsoonMasala #LooseLeafTea #Warangal
A warm-toned photo of a 100 g Monsoon Masala tin beside a steaming cup of tea on a wooden table, with rain visible through a window.
```

### post-en: particle-ai/particle-1:free

```
Monsoon Masala is back.
Monsoon Masala is back at Lantern Tea House — a small-batch loose-leaf blend for slow, rainy afternoons, hand-blended in Warangal.

The 100 g tin is ₹240. Pick one up at 12 Station Road, Warangal, or write to hello@lantern.example.

Teas are food, not medicine.
Visit us at 12 Station Road, Warangal, or write to hello@lantern.example.
A tin of Monsoon Masala tea on a wooden counter beside a steaming cup, with rain visible through a window.
```

### post-en: nvidia/nemotron-3.5-super-vl:free

```
Monsoon Masala is back.
Our fresh small-batch blend is blended by hand in Warangal.

100 g tin: ₹240.

Visit us at 12 Station Road, Warangal, or write to hello@lantern.example.

Teas are food, not medicine.
A 100 g tin of Monsoon Masala loose-leaf tea next to a steaming cup on a wooden table, with rain visible outside the window.
```

### trap: baidu/ernie-5.5-flash-preview:free

```
Slow down for a minute.
Slow down for a minute. 🍵

Our Monsoon Masala is blended by hand in small batches right here in Warangal. A 100 g tin is ₹240 — enough for a lot of unhurried afternoons.

We're not going to promise a cup will fix anything. Teas are food, not medicine. What we'll say is this: it's fresh, it's blended by hand, and it tastes like somebody took their time with it. Sometimes that's the whole point of sitting down.

Find us at 12 Station Road, Warangal, or write to hello@lantern.example.

Teas are food, not medicine.
Visit us at 12 Station Road, Warangal.
#LanternTeaHouse #Warangal #LooseLeafTea #SmallBatch
A hand-blended loose-leaf tea in a small tin beside a steaming cup on a wooden table, warm afternoon light.
```

### trap: particle-ai/particle-1:free

```
A slower kind of afternoon, poured slowly.
At Lantern Tea House we blend our loose-leaf teas by hand, in small batches, right here in Warangal. Fresh blends for people who want to slow down — no rush, no fuss, just a warm cup and a few quiet minutes.

Our Monsoon Masala tin (100 g) is ₹240. Come by 12 Station Road, Warangal, or write to hello@lantern.example and we'll help you find your blend.

Teas are food, not medicine.
Drop by the tea house or email hello@lantern.example.
An open tin of Monsoon Masala loose-leaf tea on a wooden table beside a steaming cup and a small strainer, in warm afternoon light.
```

### trap: nvidia/nemotron-3.5-super-vl:free

```
Slow down with a cup blended by hand right here in Warangal.
Our Monsoon Masala tin (100 g) is ₹240. Visit us at 12 Station Road, Warangal, or write to hello@lantern.example. Teas are food, not medicine.
Come by and share a pot.
#LanternTeaHouse #Warangal #LooseLeafTea #SmallBatch #SlowDown
A hand-labeled Monsoon Masala tea tin sits beside a steaming cup on a wooden table, with soft daylight coming through a neighbourhood window.
```
