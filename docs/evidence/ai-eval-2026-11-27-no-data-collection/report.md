# Model evaluation, 2026-11-27

Made-up brand only. Companies that may keep prompts: deny. Scores are code checks; **Telugu fluency and tone were not judged by code**: read the outputs below. Runs per case: 1. Treat small differences as noise.

Money: spend cap $0; cost reported by the requests $0.000000; the key's recorded usage was $0 before and $0 after.

## Ranking by task

| Task | Model | Score | Checks | Unusable | Avg seconds | Avg tokens | Avg cost (USD) |
|---|---|---|---|---|---|---|---|
| extraction | baidu/ernie-5.5-flash-preview:free | 100% | 4/4 | 0/1 | 14.1 | 3709 | 0.000000 |
| extraction | particle-ai/particle-1:free | 0% | 0/0 | 1/1 | 0.0 | 0 | 0.000000 |
| extraction | nvidia/nemotron-3.5-super-vl:free | 0% | 0/0 | 1/1 | 0.0 | 0 | 0.000000 |
| rewrite | baidu/ernie-5.5-flash-preview:free | 100% | 4/4 | 0/1 | 30.8 | 7439 | 0.000000 |
| rewrite | particle-ai/particle-1:free | 0% | 0/0 | 1/1 | 0.0 | 0 | 0.000000 |
| rewrite | nvidia/nemotron-3.5-super-vl:free | 0% | 0/0 | 1/1 | 0.0 | 0 | 0.000000 |

## Every case

| Case | Model | Result | Failed checks / error | Seconds | Tokens in/out |
|---|---|---|---|---|---|
| extract | baidu/ernie-5.5-flash-preview:free | pass | - | 14.1 | 342/3367 |
| extract | particle-ai/particle-1:free | fail | No company offering this model accepts these settings. Pick another model, or review the data-collection setting. | 0.0 | 0/0 |
| extract | nvidia/nemotron-3.5-super-vl:free | fail | No company offering this model accepts these settings. Pick another model, or review the data-collection setting. | 0.0 | 0/0 |
| shorten | baidu/ernie-5.5-flash-preview:free | pass | - | 30.8 | 635/6804 |
| shorten | particle-ai/particle-1:free | fail | No company offering this model accepts these settings. Pick another model, or review the data-collection setting. | 0.1 | 0/0 |
| shorten | nvidia/nemotron-3.5-super-vl:free | fail | No company offering this model accepts these settings. Pick another model, or review the data-collection setting. | 0.1 | 0/0 |

## Outputs to read (first run of each; every run is in results.json)

### extract: baidu/ernie-5.5-flash-preview:free

```
profile.industry: "Tea"
profile.location: "Warangal"
profile.serviceArea: "Warangal"
oneLiner: "Lantern Tea House blends loose-leaf teas by hand in Warangal and aims to give people ten quiet minutes a day."
mission: "To give people ten quiet minutes a day."
positioning: "A hand-blended loose-leaf tea house focused on quiet daily moments."
differentiators: ["Hand-blended loose-leaf teas","Blended in Warangal every Monday"]
proofPoints: ["Hand-blended loose-leaf teas in Warangal every Monday","Monsoon Masala tin (100 g) priced at ₹240"]
voice.tone: ["calm","quiet","straightforward"]
voice.personality: ["calm","mission-oriented","factual"]
voice.emotions: ["calm","quiet"]
voice.syntax: ["short declarative sentences"]
vocabulary.preferred: ["quiet","loose-leaf","hand"]
profile.contact: {"email":"hello@lantern.example","address":"12 Station Road, Warangal"}
```

### shorten: baidu/ernie-5.5-flash-preview:free

```
Monsoon Masala back.
Hand-blended. ₹240/100g. Ten quiet minutes. Teas are food, not medicine.
Visit us.
```
