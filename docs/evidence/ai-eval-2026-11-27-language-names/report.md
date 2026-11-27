# Model evaluation, 2026-11-27

Made-up brand only. Companies that may keep prompts: allow. Scores are code checks; **Telugu fluency and tone were not judged by code**: read the outputs below. Runs per case: 3. Treat small differences as noise.

Money: spend cap $0; cost reported by the requests $0.000000; the key's recorded usage was $0 before and $0 after.

## Ranking by task

| Task | Model | Score | Checks | Unusable | Avg seconds | Avg tokens | Avg cost (USD) |
|---|---|---|---|---|---|---|---|
| drafting | nvidia/nemotron-3.5-super-vl:free | 94% | 31/33 | 0/9 | 19.8 | 2728 | 0.000000 |
| drafting | particle-ai/particle-1:free | 90% | 17/19 | 0/5 | 8.3 | 2215 | 0.000000 |
| drafting | baidu/ernie-5.5-flash-preview:free | 79% | 21/23 | 1/7 | 11.7 | 2792 | 0.000000 |

## Every case

| Case | Model | Result | Failed checks / error | Seconds | Tokens in/out |
|---|---|---|---|---|---|
| post-en | baidu/ernie-5.5-flash-preview:free | pass | - | 2.7 | 521/329 |
| post-en | nvidia/nemotron-3.5-super-vl:free | pass | - | 8.5 | 548/1219 |
| post-te | nvidia/nemotron-3.5-super-vl:free | pass | - | 18.1 | 558/1580 |
| email-te | baidu/ernie-5.5-flash-preview:free | pass | - | 26.2 | 546/5473 |
| email-te | particle-ai/particle-1:free | pass | - | 17.7 | 629/3278 |
| email-te | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 33.3 | 578/3423 |
| post-en (run 2) | particle-ai/particle-1:free | pass | - | 2.6 | 602/556 |
| post-en (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 6.8 | 548/718 |
| post-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 6.7 | 536/1243 |
| post-te (run 2) | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 6.9 | 624/1186 |
| post-te (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 18.9 | 558/1858 |
| email-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 13.1 | 546/2454 |
| email-te (run 2) | particle-ai/particle-1:free | pass | - | 11.1 | 629/2311 |
| email-te (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 35.3 | 578/3870 |
| post-en (run 3) | baidu/ernie-5.5-flash-preview:free | fail | The answer was cut off at the token limit. | 27.6 | 0/0 |
| post-en (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 7.4 | 548/715 |
| post-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.4 | 536/1095 |
| post-te (run 3) | particle-ai/particle-1:free | pass | - | 3.2 | 624/635 |
| post-te (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 24.4 | 558/2865 |
| email-te (run 3) | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors | 14.3 | 546/2925 |
| email-te (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 25.5 | 578/3249 |

## Outputs to read (first run of each; every run is in results.json)

### post-te: nvidia/nemotron-3.5-super-vl:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది!
చేతిగా బ్లెండ్ చేసిన తాజా టీతో నెమ్మదిగా గడపండి. 100 గ్రాంమ్ టిన్ ₹240.

సందర్శించండి: 12 స్టేషన్ రోడ్డు, వరంగల్లు
ఇమెయిల్: hello@lantern.example

Teas are food, not medicine.
వరంగలుగు మసాలా టీ
వర్షాకాలపు మసాలా టీ టిన్ మరియు తాజా టీ ఆకుల చిత్రం.
```

### email-te: baidu/ernie-5.5-flash-preview:free

```
శనివారం కొత్త టీ బ్లెండ్ రుచికి
శనివారం మా కొత్త టీ బ్లెండ్‌ను రుచి చూడటానికి మీ ఆహ్వానం. నెమ్మదిగా ఆస్వాదించండి.
ఆహ్వానం
ప్రియమైన మా తరచుగా వచ్చే అతిథులకు, ఈ శనివారం మా కొత్త టీ బ్లెండ్‌ను రుచి చూడటానికి ప్రత్యేక ఆహ్వానం.
కలుద్దాం
12 స్టేషన్ రోడ్, వరంగల్‌లో మమ్మల్ని కలవండి. నెమ్మదిగా ఆస్వాదించడానికి ఇది మంచి సమయం.
గమనిక
గమనిక: Teas are food, not medicine.
రుచి చూడటానికి రండి
P.S. పీ.ఎస్. మీ స్నేహితులను కూడా తీసుకురండి.
```

### email-te: particle-ai/particle-1:free

```
శనివారం కొత్త బ్లెండ్ రుచి చూడండి
శనివారం లాంటెర్న్ టీ హౌస్లో మాన్సూన్ మసాలా కొత్త బ్లెండ్ రుచి చూడండి.
శనివారం మీ కోసం
నమస్కారం,

మీరు మా రెగ్యులర్ కస్టమర్. ఈ శనివారం లాంటెర్న్ టీ హౌస్కు వచ్చి కొత్త మాన్సూన్ మసాలా బ్లెండ్ను రుచి చూడండి.
వివరాలు
మాన్సూన్ మసాలా టిన్ (100 గ్రా) ధర ₹240. చిరునామా: 12 స్టేషన్ రోడ్, వరంగల్.

మీరు వస్తున్నారా? ఈ ఇమెయిల్కు రిప్లై ఇవ్వండి లేదా hello@lantern.exampleకు రాయండి.
Teas are food, not medicine.
పి.ఎస్.
శనివారం మీ కుటుంబాన్ని, స్నేహితులను తీసుకురండి.
శనివారం రుచి చూడండి
P.S. శనివారం మీ కుటుంబాన్ని, స్నేహితులను తీసుకురండి.
```

### email-te: nvidia/nemotron-3.5-super-vl:free

```
ఈ శనివారం కొత్త టీ రుచి చూస్తారా?
శనివారం రండి, కొత్త టీ రుచి చూద్దాం. 12 స్టేషన్ రోడ్, Warangal.
నమస్కారం
లాంటర్ టీ హౌస్ లో కొత్త మిశ్రమం సిద్ధమైంది. ఈ శనివారం రండి, దానిని రుచి చూద్దాం.
చోటు మరియు సందర్శన
చోటు: 12 స్టేషన్ రోడ్, Warangal. ప్రశ్నలు ఉన్నాయా? hello@lantern.example కి రాయండి.
శనివారం రుచి చూస్తాను
P.S. కొత్త టీని రుచి చూడాలనుకున్న వారందరికీ స్వాగతం.
```

### post-en: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back
Monsoon Masala is back.

Blended by hand in small batches here at the tea house, just in time for the damp, slow afternoons. The 100 g tin is ₹240.

Come by 12 Station Road, Warangal, or write to hello@lantern.example.

Teas are food, not medicine.
Visit us
#LanternTeaHouse #Warangal #MonsoonMasala #LooseLeaf #SmallBatch
A hand-blended tin of Monsoon Masala loose-leaf tea on a wooden counter, steam rising from a filled cup beside it, warm light and rain-wet window in the background.
```

### post-en: nvidia/nemotron-3.5-super-vl:free

```
Monsoon Masala is back.
Fresh small-batch blend, mixed by hand in Warangal. Come by 12 Station Road or write to hello@lantern.example. The 100 g tin costs ₹240.

Teas are food, not medicine.
A Monsoon Masala tin on a table with loose-leaf tea nearby and a rainy window behind it.
```
