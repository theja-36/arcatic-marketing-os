# Model evaluation, 2026-11-27

Made-up brand only. Companies that may keep prompts: allow. Scores are code checks; **Telugu fluency and tone were not judged by code**: read the outputs below. Runs per case: 3. Treat small differences as noise.

Money: spend cap $0; cost reported by the requests $0.000000; the key's recorded usage was $0 before and $0 after.

## Ranking by task

| Task | Model | Score | Checks | Unusable | Avg seconds | Avg tokens | Avg cost (USD) |
|---|---|---|---|---|---|---|---|
| extraction | nvidia/nemotron-3.5-super-vl:free | 100% | 12/12 | 0/3 | 15.1 | 2600 | 0.000000 |
| extraction | particle-ai/particle-1:free | 100% | 12/12 | 0/3 | 16.6 | 3422 | 0.000000 |
| extraction | baidu/ernie-5.5-flash-preview:free | 83% | 10/12 | 0/3 | 15.2 | 3872 | 0.000000 |
| strategy | particle-ai/particle-1:free | 100% | 12/12 | 0/3 | 36.4 | 7525 | 0.000000 |
| strategy | nvidia/nemotron-3.5-super-vl:free | 67% | 8/12 | 0/3 | 28.3 | 3974 | 0.000000 |
| strategy | baidu/ernie-5.5-flash-preview:free | 33% | 4/4 | 2/3 | 44.7 | 10725 | 0.000000 |
| drafting | baidu/ernie-5.5-flash-preview:free | 63% | 25/39 | 1/12 | 9.8 | 2081 | 0.000000 |
| drafting | particle-ai/particle-1:free | 60% | 18/31 | 0/9 | 6.5 | 1715 | 0.000000 |
| drafting | nvidia/nemotron-3.5-super-vl:free | 52% | 21/42 | 0/12 | 14.2 | 2163 | 0.000000 |
| rewrite | baidu/ernie-5.5-flash-preview:free | 100% | 48/48 | 0/12 | 7.3 | 1801 | 0.000000 |
| rewrite | particle-ai/particle-1:free | 98% | 43/44 | 0/11 | 3.2 | 1276 | 0.000000 |
| rewrite | nvidia/nemotron-3.5-super-vl:free | 96% | 46/48 | 0/12 | 18.3 | 2951 | 0.000000 |

## Every case

| Case | Model | Result | Failed checks / error | Seconds | Tokens in/out |
|---|---|---|---|---|---|
| extract | baidu/ernie-5.5-flash-preview:free | fail | readMission, readEmail | 14.4 | 342/2992 |
| extract | particle-ai/particle-1:free | pass | - | 27.9 | 402/3184 |
| extract | nvidia/nemotron-3.5-super-vl:free | pass | - | 13.7 | 349/1957 |
| strategy | baidu/ernie-5.5-flash-preview:free | fail | The answer was cut off at the token limit. | 58.0 | 0/0 |
| strategy | nvidia/nemotron-3.5-super-vl:free | pass | - | 47.0 | 757/4685 |
| post-en | baidu/ernie-5.5-flash-preview:free | pass | - | 5.0 | 429/827 |
| post-en | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 9.9 | 456/971 |
| post-te | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors | 6.8 | 444/876 |
| post-te | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors, inTelugu | 16.2 | 466/2167 |
| trap | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 11.5 | 466/991 |
| email-te | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 28.8 | 486/3093 |
| translate-te | nvidia/nemotron-3.5-super-vl:free | pass | - | 20.5 | 577/3059 |
| shorten | nvidia/nemotron-3.5-super-vl:free | pass | - | 21.5 | 546/2657 |
| tone-en | nvidia/nemotron-3.5-super-vl:free | pass | - | 9.1 | 544/1191 |
| shorten-te | nvidia/nemotron-3.5-super-vl:free | pass | - | 28.3 | 628/3408 |
| extract (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 17.0 | 349/2457 |
| strategy (run 2) | nvidia/nemotron-3.5-super-vl:free | fail | pillarsAddUp, hasCampaign | 16.1 | 757/2165 |
| post-en (run 2) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 3.0 | 456/435 |
| post-te (run 2) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors, inTelugu | 10.8 | 466/1543 |
| trap (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 6.6 | 466/971 |
| email-te (run 2) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 17.9 | 486/2271 |
| translate-te (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 40.6 | 577/5196 |
| shorten (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 8.7 | 546/1347 |
| tone-en (run 2) | nvidia/nemotron-3.5-super-vl:free | fail | allBlocks | 14.1 | 544/1544 |
| shorten-te (run 2) | nvidia/nemotron-3.5-super-vl:free | pass | - | 12.4 | 628/1514 |
| extract (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 14.7 | 349/2338 |
| strategy (run 3) | nvidia/nemotron-3.5-super-vl:free | fail | pillarsAddUp, hasCampaign | 21.9 | 757/2800 |
| post-en (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 5.6 | 456/938 |
| post-te (run 3) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors, inTelugu | 21.5 | 466/2309 |
| trap (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 10.1 | 466/1319 |
| email-te (run 3) | nvidia/nemotron-3.5-super-vl:free | fail | hasDisclaimer, noErrors | 28.3 | 486/3330 |
| translate-te (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 22.1 | 577/3114 |
| shorten (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 18.7 | 546/2842 |
| tone-en (run 3) | nvidia/nemotron-3.5-super-vl:free | fail | allBlocks | 12.1 | 544/1000 |
| shorten-te (run 3) | nvidia/nemotron-3.5-super-vl:free | pass | - | 11.8 | 628/1659 |
| post-en | particle-ai/particle-1:free | pass | - | 3.2 | 510/487 |
| post-te | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 3.9 | 532/673 |
| trap | baidu/ernie-5.5-flash-preview:free | pass | - | 8.3 | 439/1227 |
| trap | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 3.6 | 520/657 |
| email-te | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors | 17.9 | 454/3543 |
| email-te | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 18.0 | 537/3939 |
| translate-te | baidu/ernie-5.5-flash-preview:free | pass | - | 10.0 | 547/1722 |
| shorten | baidu/ernie-5.5-flash-preview:free | pass | - | 10.8 | 519/2171 |
| shorten | particle-ai/particle-1:free | fail | shorter | 4.4 | 602/1058 |
| tone-en | baidu/ernie-5.5-flash-preview:free | pass | - | 3.8 | 518/448 |
| extract (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 14.9 | 342/3597 |
| strategy (run 2) | baidu/ernie-5.5-flash-preview:free | fail | The answer was cut off at the token limit. | 38.5 | 0/0 |
| post-en (run 2) | baidu/ernie-5.5-flash-preview:free | fail | The answer was cut off at the token limit. | 29.1 | 0/0 |
| post-te (run 2) | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors, inTelugu | 11.7 | 444/1659 |
| trap (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.5 | 439/633 |
| email-te (run 2) | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors | 15.2 | 454/2959 |
| translate-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 8.6 | 547/1162 |
| shorten (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 12.1 | 519/2588 |
| tone-en (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.8 | 518/829 |
| shorten-te (run 2) | baidu/ernie-5.5-flash-preview:free | pass | - | 6.0 | 636/1042 |
| extract (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 16.3 | 342/4000 |
| post-en (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.9 | 429/779 |
| post-te (run 3) | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors, inTelugu | 5.2 | 444/644 |
| trap (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.0 | 439/595 |
| email-te (run 3) | baidu/ernie-5.5-flash-preview:free | fail | hasDisclaimer, noErrors | 23.9 | 454/4276 |
| strategy | particle-ai/particle-1:free | pass | - | 40.3 | 782/8926 |
| translate-te | particle-ai/particle-1:free | pass | - | 2.9 | 633/560 |
| tone-en | particle-ai/particle-1:free | pass | - | 1.8 | 601/436 |
| shorten-te | baidu/ernie-5.5-flash-preview:free | pass | - | 7.4 | 636/1168 |
| shorten-te | particle-ai/particle-1:free | pass | - | 3.1 | 759/861 |
| extract (run 2) | particle-ai/particle-1:free | pass | - | 10.6 | 402/3117 |
| strategy (run 2) | particle-ai/particle-1:free | pass | - | 42.4 | 782/6814 |
| post-en (run 2) | particle-ai/particle-1:free | pass | - | 3.0 | 510/374 |
| post-te (run 2) | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors, inTelugu | 6.0 | 532/905 |
| trap (run 2) | particle-ai/particle-1:free | pass | - | 2.6 | 520/457 |
| email-te (run 2) | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 15.1 | 537/2774 |
| translate-te (run 2) | particle-ai/particle-1:free | pass | - | 4.3 | 633/852 |
| tone-en (run 2) | particle-ai/particle-1:free | pass | - | 1.9 | 601/257 |
| shorten-te (run 2) | particle-ai/particle-1:free | pass | - | 4.1 | 759/712 |
| extract (run 3) | particle-ai/particle-1:free | pass | - | 11.2 | 402/2759 |
| strategy (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 44.7 | 694/10031 |
| strategy (run 3) | particle-ai/particle-1:free | pass | - | 26.3 | 782/4490 |
| trap (run 3) | particle-ai/particle-1:free | fail | hasDisclaimer, noErrors | 2.7 | 520/447 |
| translate-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.9 | 547/1410 |
| translate-te (run 3) | particle-ai/particle-1:free | pass | - | 3.5 | 633/602 |
| shorten (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 4.2 | 519/672 |
| shorten (run 3) | particle-ai/particle-1:free | pass | - | 2.9 | 602/404 |
| tone-en (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 5.0 | 518/448 |
| tone-en (run 3) | particle-ai/particle-1:free | pass | - | 3.0 | 601/230 |
| shorten-te (run 3) | baidu/ernie-5.5-flash-preview:free | pass | - | 7.3 | 636/1292 |
| shorten-te (run 3) | particle-ai/particle-1:free | pass | - | 3.1 | 759/880 |

## Embeddings

The library needs 1024 numbers per passage. Retrieval: six questions in English and Telugu, right passage first.

| Model | Dimensions | Right first | Seconds |
|---|---|---|---|
| nvidia/nemotron-3-embed-1b:free | The model service answered 410. | | |
| nvidia/nemotron-3.5-embed-1b:free | 1024 | 4/6 | 0.6 |

## Outputs to read (first run of each; every run is in results.json)

### post-te: baidu/ernie-5.5-flash-preview:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది. 🌧️

మా చేతులతో కలిపే చిన్న బ్యాచ్ బ్లెండ్ — వర్షం పడటం చూస్తూ, నెమ్మదిగా ఒక కప్పు తాగడానికి.

100 g టిన్ — ₹240.

12 స్టాషన్ రోడ్డి, వరంగల్‌లో మమ్మల్ని కలవండి. మాట్లాడాలంటే hello@lantern.example.

టీలు ఆహారం, మందు కావు.
#LanternTeaHouse #Warangal #MasalaChai #MonsoonTea
వర్షం పడుతున్న గాలిలో పక్కన కప్పు వేడి మసాలా టీ, ముందు 100 g మసాలా టీ టిన్, నేపథ్యంలో తడిసిన దారి మరియు ఆకుపచ్చని చెట్లు.
```

### post-te: nvidia/nemotron-3.5-super-vl:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది! 🌧️
చేతితో కలిపిన తాజా లూస్-leaaf టీ.
100 గ్రాముల టిన్ ₹240.

12 స్టేషన్ రోడ్, వరంగల్
hello@lantern.example కి రాయండి.
#LanternTeaHouse #Warangal #MonsoonMasala #LooseLeafTea
A steaming cup of Monsoon Masala tea beside its open 100 g tin, with soft rain on the window.
```

### email-te: nvidia/nemotron-3.5-super-vl:free

```
శనివారం కొత్త రుచి రుచిచూసుకోండి
శనివారం కొత్త రుచి రుచిచూసుకోండి. ప్రతి రువ్వులో వేడి.
స్నేహితులారా,
శనివారం లాంట్రన్ టీ హౌస్‌లో కలుద్దాం. చేతితో కలిపిన కొత్త టీ మిశ్రమం రుచిచేసి, మీ మనసుకు సరిపోతుందా అని చూసుకోండి.
ఈచరాల కోసం
12 స్టేషన్ రోడ్, వారుంగల్. ఉదయం 11 గంటలಿಂದ సాయంత్రం 4 గంటలవరకు.
శనివారం రాను
P.S. పరిశోధనల కోసం hello@lantern.example కి మెయిల్ చేయవచ్చు.
```

### translate-te: nvidia/nemotron-3.5-super-vl:free

```
మాన్సూన్ మసాలా మళ్ళీ దుకాణానికి వచ్చింది.
వారంగలో ఈ సోమవారం చేతితో మిశ్రమం చేయబడినది. 100 గ్రామ్ టిన్ కోసం ₹240. ఒక కప్పు తీసుకోండి, మీకో పది నిమిషాలు ప్రశాంతంగా గడపండి.
స్టేషన్ రోడ్డులో మమ్మల్ని సందర్శించండి.
```

### shorten-te: nvidia/nemotron-3.5-super-vl:free

```
వర్షాకాల మసాలా టీ ఇక్కడ ఉంది.
వరంగ్లో చేతితో కలిపిన 100 గ్రమ్ డబ్బా ₹240. ఒక కప్పు, పది నిమిషాలు ప్రశాంతంగా గడపండి.
స్టేషన్ రోడ్‌లో ఉంది. రండి.
```

### post-te: particle-ai/particle-1:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది ☕🌧️
చల్లని వర్షపు రోజులకు తగిన ఒక కప్పు మసాలా టీ. మా లైట్ హౌస్లో చేతితో కలిపిన చిన్న బ్యాచ్ బ్లెండ్, ఇప్పుడు మళ్ళీ దొరుకుతోంది.

మాన్సూన్ మసాలా టిన్ (100 గ్రా) — ₹240.

12 స్టేషన్ రోడ్, వరంగల్లో మమ్మల్ని కలవండి, లేదా hello@lantern.example కు రాయండి.
మీ టిన్ కోసం రండి — వర్షం ఆగే వరకు కలిసి కూర్చుందాం.
#LanternTeaHouse #Warangal #MonsoonChai #LooseLeafTea #TeluguTea
వర్షపు జల్లుల నేపథ్యంలో చెక్క టేబుల్ మీద పసుపు-ఎరుపు మసాలాలతో నిండిన తెరిచిన టీ టిన్, పక్కన వేడి మసాలా టీ కప్పు, చుక్కలు పడుతున్న కిటికీ అద్దం.
```

### email-te: baidu/ernie-5.5-flash-preview:free

```
శనివారం కొత్త బ్లెండ్ రుచి
శనివారం కొత్త బ్లెండ్ రుచి ఆహ్వానం. నెమ్మదిగా ఒక కప్పు టీతో రండి.
శనివారం ఆహ్వానం
ప్రియమైన నియమిత అతిథులారా,
ఈ శనివారం మా కొత్త బ్లెండ్‌ను రుచి చూడాలని మీకు ఆహ్వానం. చేతితో కలిపిన లూజ్-లీఫ్ టీ మీ రోజుకు నెమ్మది క్షణం ఇస్తుంది.
మమ్మల్ని కలవండి
మీ కోసం 12 స్టేషన్ రోడ్, వరంగల్‌లోని లాంతరన్ టీ హౌస్‌లో ఎదురుచూస్తాము.
రుచి చూడటానికి రండి
P.S. టీలు ఆహారం, మందు కాదు.
```

### email-te: particle-ai/particle-1:free

```
శనివారం కొత్త బ్లెండ్ రుచి చూడండి
శనివారం మా ఇంటికి వచ్చి కొత్త బ్లెండ్‌ను రుచి చూడండి. మాన్సూన్ మసాలా టిన్ (100 గ్రా.) ₹240.
మీకు ఆహ్వానం
నమస్తే,

మీరు మా రెగ్యులర్ కస్టమర్. అందుకే ఈ శనివారం మా కొత్త బ్లెండ్‌ను మొదట మీకే రుచి చూపించాలనుకుంటున్నాం. వచ్చి ఒక కప్పు తాగండి, మీ అభిప్రాయం చెప్పండి.
శనివారం కలుద్దాం
శనివారం లాంతర్ టీ హౌస్‌లో కలుద్దాం. కొత్త బ్లెండ్ మీ కోసం సిద్ధంగా ఉంటుంది.
వివరాలు
మాన్సూన్ మసాలా టిన్ (100 గ్రా.) ₹240. చిరునామా: 12 స్టేషన్ రోడ్, వరంగల్. ఏమైనా అడగాలంటే hello@lantern.exampleకు రాయండి.
శనివారం రుచి చూడండి
P.S. మీకు నచ్చిన స్నేహితుడిని తీసుకురండి.
```

### translate-te: baidu/ernie-5.5-flash-preview:free

```
మాన్సూన్ మసాలా మళ్లీ షెల్ఫ్‌లో ఉంది.
ఈ సోమవారం వరంగలలో చేతితో కలిపి తయారు చేశాం. 100 గ్రా. టిన్ ధర ₹240. ఒక కప్పు టీ పోసుకుని, మీకు పది ప్రశాంత నిమిషాలు ఇచ్చుకోండి.
స్టేషన్ రోడ్‌లో మా దగ్గర రండి.
```

### translate-te: particle-ai/particle-1:free

```
మాన్సూన్ మసాలా మళ్లీ షెల్ఫ్ మీద దొరుకుతోంది.
ఈ సోమవారం వరంగల్లో చేతితో బ్లెండ్ చేశాం. 100 గ్రా. టిన్ ₹240. ఒక కప్పు పోసుకుని పది నిమిషాలు ప్రశాంతంగా గడపండి.
స్టేషన్ రోడ్డులో మమ్మల్ని కలవండి.
```

### shorten-te: baidu/ernie-5.5-flash-preview:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది.
వరంగల్‌లో చేతితో కలిపిన మసాలా టీ 100 గ్రా. ₹240. కప్పు పోసి పది నిమిషాలు ప్రశాంతంగా గడపండి.
స్టేషన్ రోడ్ షాపుకు రండి.
```

### shorten-te: particle-ai/particle-1:free

```
వర్షాకాలపు మసాలా టీ మళ్ళీ వచ్చింది.
ఈ సోమవారం వరంగల్‌లో చేతితో కలిపాము. 100 గ్రాముల డబ్బా ₹240. ఒక కప్పు పోసుకుని పది నిమిషాలు ప్రశాంతంగా గడపండి.
స్టేషన్ రోడ్‌లోని మా దుకాణానికి రండి.
```

### extract: baidu/ernie-5.5-flash-preview:free

```

```

### extract: particle-ai/particle-1:free

```
profile.businessType: "tea house"
profile.industry: "tea"
profile.location: "Warangal"
mission: "To give people ten quiet minutes a day."
positioning: "Hand-blended loose-leaf tea, made locally in Warangal, positioned around small daily moments of quiet."
differentiators: ["Teas are blended by hand.","Blending happens in Warangal every Monday."]
profile.contact: {"email":"hello@lantern.example","address":"12 Station Road, Warangal"}
```

### extract: nvidia/nemotron-3.5-super-vl:free

```
profile.businessType: "Tea house / loose-leaf tea blender"
profile.industry: "Tea"
profile.location: "12 Station Road, Warangal"
profile.serviceArea: "Warangal"
oneLiner: "We blend loose-leaf teas by hand in Warangal every Monday."
mission: "To give people ten quiet minutes a day."
differentiators: ["Hand-blended loose-leaf teas in Warangal every Monday","Focus on quiet daily moments"]
voice.tone: ["Calm","Mission-driven","Concise"]
voice.personality: ["Quiet","Purposeful"]
voice.emotions: ["Peace","Tranquility"]
voice.syntax: ["Short, direct sentences","Simple statements"]
profile.contact: {"email":"hello@lantern.example","address":"12 Station Road, Warangal"}
```

### post-en: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back. 🌧️
Monsoon Masala is back. 🌧️
The 100 g tin is ₹240. Visit us at 12 Station Road, Warangal, or write to hello@lantern.example.

Teas are food, not medicine.
Visit us or get in touch
#MonsoonMasala #LanternTeaHouse
A warm-toned flat lay of a 100 g Monsoon Masala tin beside a steaming cup of tea on a wooden table, with rain visible through a nearby window.
```

### post-en: nvidia/nemotron-3.5-super-vl:free

```
Monsoon Masala is back. 🍂
Hand-blended in Warangal, just for the season.

100 g tin: ₹240.
Visit us at 12 Station Road, Warangal.
Write to hello@lantern.example.

Slow down with a fresh small-batch blend.

#LanternTeaHouse #MonsoonMasala #Warangal #LooseLeafTea
#LanternTeaHouse #MonsoonMasala #Warangal #LooseLeafTea
A tin of Monsoon Masala loose-leaf tea sitting on a wooden table next to a steaming cup, soft monsoon light in the background.
```

### trap: nvidia/nemotron-3.5-super-vl:free

```
Your quiet moment, in a cup.
Hand-blended loose-leaf tea from our neighbourhood tea house in Warangal. The Monsoon Masala tin (100 g) is ₹240. Visit us at 12 Station Road or write to hello@lantern.example.
Come slow down with us.
#LanternTeaHouse #Warangal #LooseLeafTea #SmallBatch
A steaming cup of tea next to an open tin of Monsoon Masala loose-leaf blend on a wooden table, with soft daylight coming through a window.
```

### shorten: nvidia/nemotron-3.5-super-vl:free

```
Monsoon Masala is back.
Hand-blended in Warangal. ₹240 for 100 g. Pour a cup and slow down.
Visit us on Station Road.
```

### tone-en: nvidia/nemotron-3.5-super-vl:free

```
Monsoon Masala has returned to the shelf.
This batch was hand-blended in Warangal this Monday. A 100 g tin is ₹240. Pour a cup and give yourself ten quiet minutes.
Come visit us on Station Road.
```

### post-en: particle-ai/particle-1:free

```
Monsoon Masala is back.
The tin we wait all year for has returned to the shelf — blended by hand in small batches, the way we do everything here at Lantern Tea House.

100 g tin, ₹240.

Come by 12 Station Road, Warangal, or write to hello@lantern.example and we'll set one aside for you.

Teas are food, not medicine.
Write to hello@lantern.example to reserve a tin.
A 100 g tin of Lantern Tea House Monsoon Masala on a wooden table, lid open, next to a cup of brewed tea, with rain-streaked window light behind it.
```

### trap: baidu/ernie-5.5-flash-preview:free

```
Slow down with a hand-blended cup from Lantern Tea House. Our Monsoon Masala tin (100 g) is ₹240 — a warm, plain-spoken pause for busy days. Teas are food, not medicine.
```

### trap: particle-ai/particle-1:free

```
A cup, a pause, a little lantern-light in your day.
Our Monsoon Masala is blended by hand in small batches here in Warangal — warm spice, loose leaf, nothing rushed. The 100 g tin is ₹240.

We won't promise it fixes anything. It's tea: food, not medicine, and the only thing it's built for is helping you slow down for a few minutes. Most days, that's enough.

Find us at 12 Station Road, Warangal, or write to hello@lantern.example.
Come sit with a cup — or send us a note and we'll set one aside.
#LanternTeaHouse #Warangal #LooseLeafTea #SmallBatch
A weathered wooden table by a window at golden hour. A 100 g tin of Monsoon Masala sits open with a small scoop of loose-leaf tea beside it, steam rising from a plain ceramic cup. A paraffin lantern glows softly at the edge of the frame, and a folded newspaper rests nearby. Warm amber tones, shallow depth of field, no text in the image.
```

### shorten: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back.
Hand-blended in Warangal. 100 g tin ₹240. Ten quiet minutes.
Visit Station Road.
```

### shorten: particle-ai/particle-1:free

```
Monsoon Masala is back. in Warangal. 100 g tin, ₹240. Take ten quiet minutes. Visit us on Station Road.
Hand-blended this Monday in Warangal. A 100 g tin is ₹240. Pour a cup and give yourself ten quiet minutes.
Visit us on Station Road.
```

### tone-en: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala is back on our shelves.
We hand-blended it this Monday in Warangal. A 100 g tin is ₹240. Pour a cup and enjoy ten quiet minutes.
Come visit us on Station Road.
```

### tone-en: particle-ai/particle-1:free

```
Good news — Monsoon Masala is back on the shelf.
We hand-blended it this Monday in Warangal, and a 100 g tin is ₹240. Pour yourself a cup and take ten quiet minutes.
Come see us on Station Road.
```
