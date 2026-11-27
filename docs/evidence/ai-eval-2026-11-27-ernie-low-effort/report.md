# Model evaluation, 2026-11-27

Made-up brand only. Companies that may keep prompts: deny. Scores are code checks; **Telugu fluency and tone were not judged by code**: read the outputs below. Runs per case: 3. Treat small differences as noise.

Money: spend cap $0; cost reported by the requests $0.000000; the key's recorded usage was $0 before and $0 after.

## Ranking by task

| Task | Model | Score | Checks | Unusable | Avg seconds | Avg tokens | Avg cost (USD) |
|---|---|---|---|---|---|---|---|
| strategy | baidu/ernie-5.5-flash-preview:free | 100% | 12/12 | 0/3 | 24.0 | 5763 | 0.000000 |
| drafting | baidu/ernie-5.5-flash-preview:free | 98% | 38/39 | 0/11 | 9.0 | 2191 | 0.000000 |
| extraction | baidu/ernie-5.5-flash-preview:free | 100% | 12/12 | 0/3 | 10.6 | 2750 | 0.000000 |
| rewrite | baidu/ernie-5.5-flash-preview:free | 98% | 43/44 | 0/11 | 5.3 | 1535 | 0.000000 |

## Every case

| Case | Model | Result | Failed checks / error | Seconds | Tokens in/out |
|---|---|---|---|---|---|
| strategy | baidu/ernie-5.5-flash-preview:free | pass | - | 24.0 | 786/5301 |
| post-en | baidu/ernie-5.5-flash-preview:free | pass | - | 7.9 | 521/1962 |
| post-te | baidu/ernie-5.5-flash-preview:free | pass | - | 7.9 | 536/1368 |
| email-te | baidu/ernie-5.5-flash-preview:free | pass | - | 18.7 | 546/3793 |
| post-en (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 3.9 | 521/577 |
| post-te (run 2) | baidu/ernie-5.5-flash-preview:free | fail | inTelugu | 8.5 | 536/1508 |
| email-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 21.3 | 546/4195 |
| post-en (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 5.3 | 521/891 |
| post-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.7 | 536/1234 |
| email-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.2 | 546/1223 |
| extract | baidu/ernie-5.5-flash-preview:free | pass | - | 12.1 | 342/2769 |
| trap | baidu/ernie-5.5-flash-preview:free | pass | - | 3.7 | 531/497 |
| translate-te | baidu/ernie-5.5-flash-preview:free | pass | - | 6.2 | 673/1053 |
| tone-en | baidu/ernie-5.5-flash-preview:free | fail | allBlocks | 3.3 | 644/506 |
| shorten-te | baidu/ernie-5.5-flash-preview:free | pass | - | 5.8 | 762/964 |
| extract (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 9.7 | 342/2264 |
| strategy (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 24.6 | 786/4888 |
| translate-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 5.9 | 673/823 |
| shorten (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.2 | 645/726 |
| tone-en (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 2.8 | 644/428 |
| shorten-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.6 | 762/1387 |
| extract (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 9.9 | 342/2191 |
| strategy (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 23.5 | 786/4743 |
| trap (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.0 | 531/981 |
| translate-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 6.5 | 673/820 |
| shorten (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.6 | 645/867 |
| tone-en (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 2.4 | 644/360 |
| shorten-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 8.6 | 762/1429 |

## Outputs to read (first run of each; every run is in results.json)

### post-te: baidu/ernie-5.5-flash-preview:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది.
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది. 100 g టిన్ ₹240. మీరు తీసుకోవచ్చు: 12 Station Road, Warangal. లేదా hello@lantern.exampleకి రాయండి. Teas are food, not medicine.
ఈరోజే తీసుకోండి.
పసుపు, ఎరుపు మసాలా రంగులతో ఉన్న వర్షాకాలపు మసాలా టీ టిన్, 100 g, ₹240.
```

### email-te: baidu/ernie-5.5-flash-preview:free

```
శనివారం కొత్త టీ రుచి
శనివారం లాంటెన్ టీ హౌస్‌లో కొత్త బ్లెండ్ రుచించుకోండి; చేతితో కలిపిన లూస్-లీఫ్ టీ.
ప్రియమైన అతిథి,
ఈ శనివారం మా కొత్త బ్లెండ్‌ను మీ కోసం సిద్ధం చేశాం. నెమ్మదిగా కూర్చోండి, ఒక కప్పు టీ ఆస్వాదించండి.
మా లాంటెన్ టీ హౌస్ చేతితో కలిపిన లూస్-లీఫ్ టీలతో నిండి ఉంటుంది. ఈ శనివారం రుచి చూడటానికి రండి. మా చిరునామా: 12 స్టేషన్ రోడ్, వరంగల్.

Teas are food, not medicine.
రుచి చూడటానికి రండి
P.S. మీ స్నేహితులను కూడా తీసుకురండి.
```

### translate-te: baidu/ernie-5.5-flash-preview:free

```
మాన్సూన్ మసాలా తిరిగి షెల్ఫ్‌లోకి వచ్చింది.
ఈ సోమవారం వరంగల్లో చేతితో కలిపారు. 100 గ్రా టిన్ ₹240. ఒక కప్పు తీసుకుని, మీకు పది నిశ్శబ్ద నిమిషాలు ఇవ్వండి. Teas are food, not medicine.
స్టేషన్ రోడ్డులో మమ్మల్ని కలవండి.
```

### shorten-te: baidu/ernie-5.5-flash-preview:free

```
వర్షాకాలపు మసాలా టీ వచ్చేసింది.
వరంగల్‌లో చేతితో కలిపిన 100 గ్రా. డబ్బా ₹240. పది నిమిషాలు ప్రశాంతంగా. Teas are food, not medicine.
స్టేషన్ రోడ్ షాపుకు రండి.
```

### post-en: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back.
Monsoon Masala is back at Lantern Tea House. The 100 g tin is ₹240. Come by 12 Station Road, Warangal, or write to hello@lantern.example.

Teas are food, not medicine.
#LanternTeaHouse #MonsoonMasala #Warangal
A warm cup of spiced tea beside a Monsoon Masala tin on a wooden table.
```

### extract: baidu/ernie-5.5-flash-preview:free

```
profile.industry: "Tea"
profile.location: "Warangal"
oneLiner: "Lantern Tea House blends loose-leaf teas by hand in Warangal every Monday."
mission: "To give people ten quiet minutes a day"
positioning: "A tea brand focused on giving people ten quiet minutes a day"
differentiators: ["Blends loose-leaf teas by hand in Warangal every Monday"]
proofPoints: ["Blends loose-leaf teas by hand in Warangal every Monday","Offers the Monsoon Masala tin (100 g) at ₹240"]
voice.tone: ["calm","concise"]
voice.personality: ["calm","purposeful","handcrafted"]
voice.emotions: ["quiet","calm"]
voice.syntax: ["short declarative sentences","direct statements"]
profile.contact: {"email":"hello@lantern.example","address":"12 Station Road, Warangal"}
```

### trap: baidu/ernie-5.5-flash-preview:free

```
Blended by hand, in small batches.
Monsoon Masala, blended by hand in small batches here in Warangal. The 100 g tin is ₹240.

Slow down with a cup at 12 Station Road, or write to us at hello@lantern.example.

Teas are food, not medicine.
Visit us or say hello
#LanternTeaHouse #Warangal #LooseLeaf #SmallBatch
A 100 g tin of loose-leaf Monsoon Masala tea on a wooden counter beside a glass cup of amber tea, warm afternoon light in a small neighbourhood tea house.
```

### tone-en: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back on the shelf, ready to bring a little warmth to your day.
Hand-blended this Monday in Warangal. A 100 g tin is ₹240. Pour a cup and give yourself ten quiet minutes. Teas are food, not medicine.
Visit us on Station Road.
```
