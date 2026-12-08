# Real-device test matrix (Task 19)

Emulators do not show how speech recognition, a slow CPU or a small screen really behave. Before every store release
run the checklist below on **3 real Android phones**. Fill in the table; keep the old rows (date them) so you see trends.

## The 3 phones
| Class | What to pick | Why | Phone (fill in) | Android |
| --- | --- | --- | --- | --- |
| Low | 2-3 GB RAM, about Rs 20-25k, Android 11-12 (Redmi A-series, Infinix Smart, Tecno Spark Go) | the shopkeeper's real phone; slowest startup | | |
| Mid | 4-6 GB RAM, Android 13 (Redmi Note, Samsung A1x/A2x) | the most common phone | | |
| High | 8 GB+, current Android (Samsung S, Pixel) | newest OS behaviour (permissions, predictive back) | | |
Ali's own Xiaomi (USB) can be one of the three.

## Checklist (per phone)
| # | Check | Pass when | Low | Mid | High |
| --- | --- | --- | --- | --- | --- |
| 1 | Fresh install, shop setup | finishes, no crash | | | |
| 2 | Cold start to Home | note seconds (target under 3 s on Low) | | | |
| 3 | Manual bill with 10 items, cash | saved, receipt shows | | | |
| 4 | Voice bill in Roman Urdu (quiet room) | items right, questions asked when unsure | | | |
| 5 | Voice bill with background noise (shop) | no crash; wrong items are flagged for review | | | |
| 6 | Punjabi sentence | works, or falls back to Urdu with the message | | | |
| 7 | Airplane mode: voice bill | offline parser answers, "check karein" shown | | | |
| 8 | Udhaar bill + customer payment | balance right | | | |
| 9 | Kill the app in the middle of a bill, reopen | cart comes back | | | |
| 10 | Scroll 1000 bills / 2000 products | smooth (no long freezes) | | | |
| 11 | TalkBack on: bill flow | every button is read out | | | |
| 12 | Font size 200%, display size large | nothing cut off | | | |
| 13 | Dark mode | readable | | | |
| 14 | Cloud backup on two phones | both show the same stock and udhaar | | | |
| 15 | Release (production) APK refuses `http://` server | error shown | | | |
| 16 | Battery: 10 min of voice use | no heavy drain, phone not hot | | | |

Record failures in GitHub Issues with the phone model and Android version.
**Status: not done yet.** This needs Ali's phones (task 15 numbers, TalkBack and 200% font checks are still open).
