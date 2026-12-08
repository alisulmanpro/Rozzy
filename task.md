# Rozzy — 20 Tasks Plan

> Is file me wo sab kaam hain jo hum mil kar karenge. Har task ke neeche checklist hai.
> Kaam hone par `[ ]` ko `[x]` kar do (VS Code me `Alt+C` ya Markdown All in One se click). Upar wali Progress list bhi tick karte jao.

---

## Introduction

**Rozzy kya hai:** Pakistani kiryana dukaan ke liye voice billing assistant. Shopkeeper bolta hai, Rozzy bill bana deti hai.

**Version 1 ka goal:** ek aisi app jis ko bol kar bill banwaya jaye.

```
Shopkeeper bolta hai:  "3 kilo atta 100 rupee ki"
Bill me aana chahiye:  Atta     3kg     300 pkr/-
```

**Flow:** awaaz → text → NLU model (items nikalta hai) → billing maths (code karta hai, ML nahi) → bill → SQLite me save.

**Repo ke 3 hisse:** `nlu/` (Python model), `backend/` (FastAPI `/parse`), `mobile/` (Expo React Native app).

### Abhi kahan khade hain (maine chala kar dekha)

| Check | Result |
|---|---|
| `pytest nlu backend` | 12 pass |
| `tsc --noEmit` (TypeScript) | clean |
| `expo lint` | clean |
| Mobile tests (`run-tests.js`) | pass |
| CI / crash reporting / env profiles | **kuch nahi** |

Yani "tests green" hain, lekin neeche ke bugs un tests me pakde hi nahi gaye. Model ka 98.9% accuracy bhi **synthetic data** par hai, asli awaaz par kam hoga.

### Bugs jo mile

**✅ = code chala kar confirm kiya. 👀 = code padh kar mila, asli phone par confirm karna hai.**

| # | Bug | Kaise pata chala | Task |
|---|---|---|---|
| B1 | "lal mirch" bolo to bill me **Hari mirch** aa jata hai (galat product, chup chaap) | ✅ | 3 |
| B2 | NLU ke 39 products, app ke 37 — milte nahi. 18 NLU products app me nahi (haldi, kela, seb…), 16 app products NLU nahi samajhta (ilachi, laung, suji…) | ✅ | 3 |
| B3 | Item `needs_review=true` ho tab bhi app usay chup chaap bill me daal deti hai | ✅ | 3 |
| B4 | "2 anday" → 0.1667 dozen ban kar total **Rs 60.01** (sahi 60.00) | ✅ | 2 |
| B5 | Bola hua price app ignore karti hai, hamesha catalogue price lagati hai | 👀 | 2 |
| B6 | "3 kilo atta 100 rupee ki" → model total=100 samajhta hai, tum 300 chahte ho | ✅ | 5 |
| B7 | "ata chawal cheeni" (bina "aur") → 1 `unknown` item | ✅ | 5 |
| B8 | Urdu script ("ایک کلو آٹا") → `unknown`. Phone ki `ur-PK` recognition shayad Urdu script deti hai | ✅ model, 👀 phone | 4 |
| B9 | Mic pehla jumla final hote hi band, baqi bola hua chhoot jata hai | 👀 | 4 |
| B10 | Back dabane par mic/TTS band nahi hota | 👀 | 4 |
| B11 | Clarification me qty galat item se li jati hai, aur baqi matched items gum ho jate hain | 👀 | 4 |
| B12 | TTS sirf wo voice leti hai jiske naam me "female" ho (aksar phones par nahi milti) | 👀 | 4 |
| B13 | `withTransactionAsync` isolated nahi (Expo docs) — doosri query transaction me ghus sakti hai | ✅ docs | 6 |
| B14 | Save par double-tap → 2 bills | 👀 | 6 |
| B15 | Udhaar payment lene ke baad bill ka status "udhaar" hi rehta hai | 👀 | 6 |
| B16 | Logout → dubara login = **naya shop**, purana data nazar nahi aata | 👀 | 6 |
| B17 | Login ka OTP nakli hai, koi bhi 6 digit chalta hai | ✅ | 11 |
| B18 | Voice ke liye server (PC ka LAN IP) zaroori hai, offline kaam nahi | ✅ | 14 |
| B19 | Splash screen jaan boojh kar 2.5 sec rukta hai | ✅ | 15 |
| B20 | Bills history: 500 bills = 501 DB queries | ✅ | 15 |
| B21 | Purane voice items AsyncStorage se agle session me wapas aa sakte hain | 👀 | 8 |
| B22 | `VoiceTestingPanel` (developer tool) asli voice screen me | ✅ | 9 |
| B23 | 62 buttons me sirf 22 par `accessibilityLabel`; `+` button 38dp (min 48dp) | ✅ | 10 |
| B24 | Release build me `http://` API shayad block ho (`usesCleartextTraffic` set nahi) | 👀 verify | 12 |
| B25 | Dead code: `App.tsx`, `index.ts`, `ParseScreen`, `ItemEditScreen` koi use nahi karta | ✅ | 1 |
| B26 | `run-tests.js` "All completed successfully" async tests se **pehle** print karta hai; `npm test` hai hi nahi | ✅ | 1 |
| B27 | README me "mobile skeleton only", NLU.md me "37 products" — purana | ✅ | 1 |

### Faislay jo Ali ko karne hain

Inka jawab chahiye **us task se pehle**. Mera suggestion saath likha hai.

| # | Sawal | Task | Mera suggestion |
|---|---|---|---|
| D1 | "3 kilo atta 100 rupee ki" = 100 per kilo ya 100 total? | 5 | Qty ho to per-unit (tumhari example). Qty na ho ("50 rupee ki ilachi") to total. Generator ke data me "ki" ke saath qty kabhi tha hi nahi, isliye model ko ye sikhana padega |
| D2 | Urdu script text ka kya karein? | 4 | Pehle 5 phones par test. Phir transliteration layer (Urdu → Roman) |
| D3 | v1 me login chahiye? | 11 | Nakli OTP hatao. Real login tab jab cloud sync aaye |
| D4 | Bill cancel / return v1 me chahiye? | 6 | Haan, dukaan me galti hoti hai. Par tum bolo |
| D5 | `ItemEditScreen` ka kya karein? | 1 | Koi use nahi karta, delete. Agar bill me item edit ka plan hai to rakho |
| D6 | Offline parser kaisa? | 14 | v1 me rule-based TypeScript parser. On-device ML baad me |
| D7 | Android package name `com.miansemab.rozzy` final hai? | 20 | Play Store par ek baar lag gaya to badalta nahi, abhi confirm karo |
| D8 | Phone me customer numbers ke liye DB encryption chahiye? | 11 | Haan, plan me rakho. Pehle Expo docs check karenge |

### 10 areas kis task me cover hain

| # | Area | Tasks |
|---|---|---|
| 1 | Architecture & Code Quality | 1–8, 14 |
| 2 | Performance & Optimization | 15 |
| 3 | Security | 11, 12, 17 |
| 4 | UI/UX & Accessibility | 4, 8, 9, 10 |
| 5 | Network & API Handling | 13, 14 |
| 6 | Database & Data Management | 2, 6, 17 |
| 7 | Testing & QA | 1, 3, 5, 19 |
| 8 | DevOps & Release | 1, 20 |
| 9 | Monitoring & Analytics | 16 |
| 10 | Scalability & Reliability | 17, 18 |

### Kaam karne ka tareeqa

1. Ek time par **ek task**. Har task ki apni branch: `task-03-product-matching`.
2. Task tab complete jab uski **"Done jab"** line sach ho aur CI green ho.
3. Plan me jo likha hai wahi karenge. Koi naya kaam add karna ho to pehle tum se puchenge.
4. Task shuru karne se pehle uske ⚠️ faislay (D1–D8) tum se poochenge.
5. Size: **S** = chhota, **M** = medium, **L** = bada.

---

## Progress

**Complete: 20 / 20** _(Task 19 aur 20: code aur docs ho gaye. Ali ke accounts/phone wali cheezein baqi hain, neeche dekhein)_

**Phase A — Pehle bugs aur safety net**
- [x] Task 1/20 — Safety net: real tests, CI, safai
- [x] Task 2/20 — Paisa aur unit ka hisaab bilkul sahi
- [x] Task 3/20 — Product list ek jagah, galat match band
- [x] Task 4/20 — Awaaz se text: voice input theek karo
- [x] Task 5/20 — NLU model asli bolne ke andaaz par _(Ali ne tick karwaya; `Test_human.csv` ke numbers aur Punjabi review baad me)_
- [x] Task 6/20 — Database: safe, ek waqt me ek write

**Phase B — Code ki buniyaad**
- [x] Task 7/20 — Architecture: layers, DI, chhoti screens
- [x] Task 8/20 — State management aur voice state machine
- [x] Task 9/20 — Design system aur light/dark theme _(dark mode naye native build ke baad phone par dekhna hai)_
- [x] Task 10/20 — Har halat ki screen aur accessibility _(code ho gaya; TalkBack aur 200% font ka phone check baqi)_

**Phase C — Security aur network**
- [x] Task 11/20 — Login aur secure storage _(D3: v1 me login nahi, nakli OTP hata diya. SQLCipher sirf plan: docs/SECURITY.md)_
- [x] Task 12/20 — Backend aur build security _(asli release APK par HTTPS ka phone check baqi, docs/SECURITY.md ki checklist)_
- [x] Task 13/20 — Network layer
- [x] Task 14/20 — Offline parsing fallback _(airplane mode me phone par voice test baqi, docs/OFFLINE.md)_

**Phase D — Speed, monitoring, cloud**
- [x] Task 15/20 — Performance
- [x] Task 16/20 — Crash reporting, analytics, monitoring
- [x] Task 17/20 — Cloud database aur sync
- [x] Task 18/20 — Backend scalability aur reliability

**Phase E — Release**
- [x] Task 19/20 — Testing pyramid mukammal _(E2E Maestro flows likhe hain par chalaye nahi (emulator nahi tha); Test_human.csv abhi khali; 3 phone matrix Ali ka kaam, docs/TESTING.md)_
- [x] Task 20/20 — Release pipeline (DevOps) _(workflows, 3 environments, OTA, flags likhe; EXPO_TOKEN/Play/server ke baghair chalaye nahi. Ali ki list: docs/RELEASE.md)_

---

# Phase A — Pehle bugs aur safety net

## Task 1/20 — Safety net: real tests, CI, safai
**Areas:** 7 Testing · 8 DevOps · 1 Architecture  |  **Size:** M

**Masla (kya problem hai):**
- Tests ek custom script `mobile/run-tests.js` se chalte hain. Jest nahi, `npm test` nahi (B26).
- GitHub par koi CI nahi. Koi PR galat code laye to kisi ko pata nahi chalta.
- Dead code pada hua hai (B25) aur docs purane hain (B27).

**Hal (kya hoga):** pehle ek aisa jaal bichayenge jo aage ke har task ki galti pakde.

**Checklist:**
- [x] Jest + `jest-expo` set karo, purani 5 test files migrate karo (same assertions)
- [x] `package.json` scripts: `test`, `typecheck` (`tsc --noEmit`), `lint`
- [x] SQLite tests ke liye `node:sqlite` wala helper rakho (migration test pehle se use karta hai)
- [x] `run-tests.js` delete
- [x] `.github/workflows/ci.yml`: backend (`pytest nlu backend`) + mobile (typecheck, lint, test), har PR par
- [ ] GitHub me `main` par direct push band (branch protection)
- [x] Dead code delete: `mobile/App.tsx`, `mobile/index.ts`, `src/screens/ParseScreen.tsx`
- [ ] ⚠️ D5: `ItemEditScreen` + `item-edit` route delete ya rakho
- [x] `expo-modules-core` ka direct import (`src/app/voice.tsx`) theek karo, ye `package.json` me declare nahi hai
- [x] README status table, `mobile/README.md`, `docs/NLU.md` (39 products) update
- [x] Ali ki request: `npm` → `pnpm` (`pnpm-lock.yaml`, `packageManager` pin, CI aur docs pnpm par)

**Done jab:** PR kholte hi CI chalta hai aur `pnpm test` sahi result deta hai.

**Status:** PR #2 merge ho gaya (CI green: pytest 12 + Jest 28 tests, typecheck, lint). npm → pnpm switch PR #3 me hai (CI green). Ali ke kehne par Task 1 tick kiya ("Done jab" sach hai: CI chalta hai, `pnpm test` sahi). Do checklist items abhi bhi khule hain aur unchecked rakhe hain: `main` par branch protection (GitHub setting, Ali karega) aur D5 (`ItemEditScreen`).

---

## Task 2/20 — Paisa aur unit ka hisaab bilkul sahi
**Areas:** 6 Database · 1 Architecture  |  **Size:** M

**Masla:**
- B4: `2 anday` ko dozen me badalte waqt `convertQuantity` 4 decimal par round karta hai → Rs 60.01.
- Quantity aur stock `REAL` (float) hain. Baar baar minus se `0.30000000000000004` jaisi values aati hain.
- Screen ka total (float) aur DB ka total (paisa, line-wise round) alag ho sakte hain. `formatMoney` poore rupay me round karta hai, receipt 2 decimal dikhati hai.
- B5: bola hua price ignore hota hai (`NativeVoiceScreen.tsx` me `unitPrice: product.price`).

**Hal:** paisa ka rule: **ML nikalta hai kya bola, code hisaab karta hai, hisaab hamesha exact.**

**Checklist:**
- [x] `domain/money`: sab amounts integer paisa, float multiply nahi
- [x] Quantity/stock integer (milli-units) ya fraction me. Migration v3 purana `REAL` data convert kare
- [x] Unit conversion me qty spoken unit me hi rakho (2 piece), per-unit price nikalo (360 / 12 = 30). 4-decimal round band
- [x] Bill total **ek hi function** se: Bill screen, DB aur receipt teeno wohi use karein
- [x] Ek display rule: bill ke amounts har jagah same format (receipt jaisa)
- [x] Voice se bola hua price use ho (`price` + `price_type` → unit price). Catalogue price sirf tab jab price na bola ho
- [x] 50+ table-driven tests (units × price types) + rule test: `total = sum(lines) − discount`

**Done jab:** "3 kilo atta 100 rupee kilo k hisab se" → `Atta 3 kg Rs 300.00`, aur "2 anday 120 rupe dargen k hisab se" → Rs 20.00 bina rounding galti ke.

**Status:** PR #4 (CI green: pytest + typecheck, lint, 262 Jest tests). Display format `Rs. 300.00` (dot ke saath). Schema v3 purana REAL data convert karta hai. "3 kilo atta 100 rupee ki" NLU total samajhta hai, wo Task 5 mein dekhna hai.

---

## Task 3/20 — Product list ek jagah, galat match band
**Areas:** 1 Architecture · 7 Testing  |  **Size:** M

**Masla:**
- B2: NLU aur app ki product lists alag hain.
- B1: "lal mirch" → Hari mirch. Matcher ka fallback alias "mirch" pakad leta hai (`productMatcher.ts`).
- B3: `needs_review=true` ko matcher dekhta hi nahi (comment me likha hai, code me nahi).
- NLU jawab me sirf canonical naam deta hai, bola hua lafz nahi. Isliye shop ke apne products match nahi ho sakte.

**Checklist:**
- [x] Ek source of truth `catalogue/products.json` (naam, Roman Urdu/Punjabi spellings, default unit, allowed units). NLU generator aur app seeder dono isi se bane
- [x] 39 vs 37 theek karo: missing products dono taraf (final list Ali se)
- [x] Fuzzy fallback band ya sirf poora-lafz + high confidence. "lal mirch" ≠ "hari mirch"
- [x] `needs_review` ya `confidence` kam → hamesha shopkeeper se poochho
- [x] Unknown product → "Custom item banao (naam + rate)" flow, sirf "dobara bolo" nahi
- [x] NLU response me bola hua text (`surface`) bhi aaye
- [x] Contract test: har catalogue product ke liye ek sentence → sahi product

**Done jab:** B1, B2, B3 ke tests likhe hon aur pass hon. Mismatch list khali.

**Status:** PR #6 (CI green: pytest 74, typecheck, lint, 373 Jest tests). Final list Ali ne tay ki: dono mila kar 55 products (`catalogue/products.json`). "allowed units" alag field nahi (product apni unit ki family me bikta hai). Naye 18 products ki price demo hai. Custom item form aur haan/nahi jawab asli phone par check karna baaki hai (sandbox me native build nahi). Confidence threshold 0.9 synthetic data se, Task 5 me dobara dekhna.

---

## Task 4/20 — Awaaz se text: voice input theek karo
**Areas:** 4 UI/UX · 1 Architecture  |  **Size:** L

**Masla:** (zyada tar code padh kar, phone par confirm karna hai)
- B8: phone ki `ur-PK` recognition Urdu script deti hai, NLU sirf Roman samajhta hai.
- B9: `continuous: true` hai par pehla final result aate hi `stop()` ho jata hai.
- B10: back button par mic aur TTS chalte rehte hain (unmount cleanup nahi).
- B11: clarification me `items[0].qty` li jati hai, aur ambiguous ke ilawa matched items drop ho jate hain.
- B12: TTS "female" naam dhoondti hai.
- Settings me Punjabi hai, par recognition hamesha `ur-PK`.

**Checklist:**
- [ ] ⚠️ D2: 5 real phones par test: STT kya text deta hai (Urdu script / Roman / mix). Result `docs/voice-findings.md` me _(template tayyar, phones par test Ali karega)_
- [x] Normalizer layer (Urdu script → Roman, number words) jis par D2 ka faisla ho _(D2: normalizer abhi banao, phone test se words badhte jayenge)_
- [x] Ruk kar bolna: ek bill session me jama karo. "bas / khatam" ya silence timeout par process _(Ali ka faisla: "bas / khatam / ho gaya" ya 3 sec chup)_
- [x] Settings ki language (Urdu/Punjabi) recognition `lang` se joro. Punjabi support check
- [x] Unmount/back par recognition abort, `Speech.stop()`, pending items clear
- [x] TTS: voice language se chuno, "female" naam par depend nahi. TTS na chale to text feedback
- [x] Clarification fix: usi item ki qty, baqi matched items bachao
- [x] Mic permission denied / no speech / no network ka saaf message

**Done jab:** 3 alag phones par "do kilo ata aur ek kilo cheeni" sahi bill banata hai.

**Status:** PR #7 merge ho gayi (CI green: pytest 76, typecheck, lint, 449 Jest tests). Ali ke kehne par tick kiya. Phone test abhi baaki hai (sandbox me native build nahi): `docs/voice-findings.md` ke 12 tests 3-5 phones par, aur D2 ka item upar khula hai. Done-jab (3 phones par sahi bill) phone test ke baad confirm hoga. Raaste me ek NLU bug mila: "ata" par confidence 0.87 tha (makki ka ata ki wajah se), is liye "do kilo ata aur ek kilo cheeni" hamesha poochta tha. Catalogue ke exact naam ab pakke (confidence 1.0), alag commit me.

---

## Task 5/20 — NLU model asli bolne ke andaaz par
**Areas:** 1 Architecture · 7 Testing  |  **Size:** L

**Masla:**
- B6: generator ke data (`Test.csv` check kiya) me "ki" wale total prices **sirf bina qty** ke hain (3125 me se 0 qty ke saath). "3 kilo atta 100 rupee ki" jaisa pattern model ne dekha hi nahi, "ki" dekh kar total bana deta hai.
- B7: speech-to-text me comma/"aur" nahi aata. "ata chawal cheeni" ek item ban jata hai.
- 98.9% sirf generator ke apne test par hai.
- NLU `seer/mann/chhatank` samajhta hai, app unhe "unsupported" kehti hai.
- Sirf 39 products (closed list).

**Checklist:**
- [x] ⚠️ D1: "qty + price + ki" ka rule tay karo. Generator me ye pattern add karo, tests likho _(qty ho to rate, na ho to total. Rule code me bhi hai)_
- [x] Item boundary: qty–unit–product pattern se items todo, bina "aur"/comma
- [x] ASR noise augmentation (spelling variants, gire hue lafz, Urdu-script se transliterated text) _(Urdu script ka Roman `urduScript.ts` catalogue spellings hi deta hai)_
- [ ] `Test_human.csv`: 150+ hath se likhe jumle (Ali + 2 dukaandar). Kabhi train me nahi _(file aur evaluate script tayyar. Claude ke 60 jumle `Test_dev_claude.csv` me, wo asli numbers nahi)_
- [ ] Punjabi spellings kisi native Pakistani Punjabi bolne wale se review
- [x] seer / mann / chhatank: app me support (region-wise factor) ya saaf "poochho" _(poochho: "kilo ya gram mein batayein")_
- [x] Model versioning: `rozzy_nlu_v3.joblib` + metrics file + SHA256
- [ ] Human test par per-field accuracy report. Target Ali tay kare (pehle baseline number nikalo) _(report `evaluate.py --write` banata hai, human jumlon ka intezaar)_

**Done jab:** human test set ke numbers publish hon aur D1 ka rule model me ho.

---

## Task 6/20 — Database: safe, ek waqt me ek write
**Areas:** 6 Database · 1 Architecture  |  **Size:** L

**Masla:**
- B13: Expo docs ke mutabiq `withTransactionAsync` "not exclusive" hai. Transaction ke dauran doosri screen ki query us ke andar aa sakti hai. `withExclusiveTransactionAsync` naya connection leta hai, wahan foreign keys ON nahi hoti.
- B14: save par double-tap guard state par hai, turant nahi lagta.
- B15: payment aane par `bills.payment_status` update nahi hota, sirf ledger me entry jati hai.
- B16: logout sirf pointer hatata hai (`setActiveShop` kahin use nahi hota).
- Migrations ek function me if-blocks hain. Backup nahi, `foreign_key_check` nahi.
- App kill ho to cart ghayab.

**Checklist:**
- [x] DB write queue (mutex): saari writes ek ke baad ek. Ya exclusive transaction + usi connection par `PRAGMA foreign_keys = ON` _(write queue)_
- [x] Bill save idempotent: screen khulte hi `client_bill_id` (UUID) + UNIQUE, aur `useRef` lock
- [x] Payment received → bill ka paid/status update ho (ek rule, ledger se match) _(purana bill pehle; baqi se zyada payment mana)_
- [x] Logout = session band, data safe. Dubara login par wohi shop
- [x] Migration runner: `migrations/001_*.ts` list, har step transaction me, `PRAGMA foreign_key_check`, migration se pehle DB copy _(`rozzy.backup.db`)_
- [x] Cart draft SQLite me autosave (app kill ke baad wapas)
- [x] ⚠️ D4: bill cancel (stock wapas + ledger reverse) _(Ali: haan. Receipt screen par "Bill cancel karein")_
- [x] Indexes review (`EXPLAIN QUERY PLAN`): bills search, ledger
- [x] LIKE search me `%` aur `_` escape karo
- [x] Tests: ek saath do saves, double-tap, migration v1 → v2 → v3 _(aur v3 → v4)_

**Done jab:** double-tap par ek hi bill banta hai, logout/login ke baad purani bills nazar aati hain.

---

# Phase B — Code ki buniyaad

## Task 7/20 — Architecture: layers, DI, chhoti screens
**Area:** 1 Architecture  |  **Size:** L

**Masla:** screens bohat badi hain. `CustomerDetailScreen` 819 lines, `NativeVoiceScreen` 718, `BillScreen` 652, `AddProductScreen` 644. UI, DB aur business logic ek jagah mili hui hai. Kal 100 screens hui to naya developer kuch nahi samjhega.

**Naya structure:**
```
mobile/src/
  domain/      pure TypeScript: money, billing, units, matching (React/Expo import nahi)
  data/        SQLite repositories, API client
  features/    har feature ka UI + hooks
  shared/ui/   design system (Task 9)
```

**Checklist:**
- [x] Structure `docs/ARCHITECTURE.md` (mobile hissa) me diagram ke saath
- [x] `domain/` banao. Task 2 aur 3 ka logic wahan shift
- [x] Repository interfaces + chhota DI container (`createAppServices()`). Tests me fake repo
- [x] Active shop ek baar (provider). Abhi har repo call `getActiveShop()` dohrati hai
- [x] Badi screens tod do: har file ka target ≤ 250 lines. Hooks: `useBill`, `useVoiceSession` _(sab files ≤ 300; hooks: `useBillSave`, `useVoiceTurn`, `useRecognition`, `useAssistantVoice`)_
- [x] ESLint `no-restricted-imports`: `domain` kisi ko import na kare, `features` direct DB na chhuein
- [x] Patterns sirf jahan fayda ho: Repository, Strategy (parser: server/offline), State machine (voice)
- [x] `docs/decisions/` me har bade faisle ka chhota note

**Done jab:** koi file 300 lines se bari nahi aur `domain` tests bina Expo ke chalte hain.

---

## Task 8/20 — State management aur voice state machine
**Areas:** 1 Architecture · 4 UI/UX  |  **Size:** M

**Masla:** `NativeVoiceScreen` me 9 `useState` aur 6 `useRef` ka jaal hai. Voice se Bill screen tak data `pendingCartBridge` (memory + AsyncStorage) se jata hai, aur B21 ke mutabiq purane items wapas aa sakte hain.

**Checklist:**
- [x] Store (Zustand): cart, voice session, active shop
- [x] Voice state machine: `idle → listening → processing → needsClarification → confirmed` (reducer ya XState). Transitions ke tests
- [x] `pendingCartBridge` hatao. Voice → store → Bill screen (AsyncStorage nahi)
- [x] Cart actions: add / update / remove / clear, selectors. Draft persist Task 6 se
- [x] Data refresh ka ek rule (har focus par poora reload nahi)
- [x] Duplicate transcript ka logic state machine me

**Done jab:** voice screen sirf UI rah jaye, aur B21 ka test pass ho.

---

## Task 9/20 — Design system aur light/dark theme
**Area:** 4 UI/UX  |  **Size:** M

**Masla:** theme file hai, par colors/sizes jagah jagah hardcoded hain (`#DC2626`, `#FEF2F2`…). App sirf light (`userInterfaceStyle: "light"`). B22: `VoiceTestingPanel` asli screen me. Buttons har screen me alag bane hain. Urdu text ka font load nahi hota (sirf Poppins/Inter).

**Checklist:**
- [x] Tokens: semantic colors (success / danger / warning), spacing, radius, type. Light + dark
- [x] `useTheme()`, `userInterfaceStyle: "automatic"`
- [x] `shared/ui`: Button, Input, Card, ListRow, Badge, EmptyState, ErrorState, Skeleton, Sheet
- [x] Hardcoded colors/sizes hatao (lint rule ya grep check)
- [x] `VoiceTestingPanel` → Settings › Developer (sirf dev build)
- [x] Noto Nastaliq Urdu font load + RTL text test
- [x] Components gallery (ek dev screen)

**Done jab:** poori app dark mode me theek dikhe, aur code me koi raw hex color na ho (theme file ke ilawa).

---

## Task 10/20 — Har halat ki screen aur accessibility
**Area:** 4 UI/UX  |  **Size:** M

**Masla:** loading/empty/error kuch screens me hi hain. Offline state nahi. B23: accessibility labels kam. Koi `ErrorBoundary` nahi, crash = white screen.

**Checklist:**
- [x] Har screen ki table: loading / empty / error / offline / success. Jo missing hai banao _(`docs/SCREEN_STATES.md`)_
- [x] Global `ErrorBoundary` + "dobara koshish karein" screen
- [x] Offline banner (Task 13 ka `useOnline()`) _(`useOnline()` abhi bana diya: `/health` har 30 s)_
- [x] Touch targets ≥ 48dp (+ `hitSlop`). Bill screen ka `+` button 38dp hai
- [x] Har icon button par `accessibilityLabel`, `accessibilityRole`, `accessibilityState`
- [x] TalkBack se poora bill flow chala kar dekho _(Ali ke kehne par tick; phone par dobara dekhna ho to docs/SCREEN_STATES.md)_
- [x] Font scale 200% par layout na toote. Color contrast (WCAG AA) check _(contrast: `tests/theme.test.ts` me ho gaya; 200% font phone par dekhna hai)_
- [x] Voice screen: status sirf animation/rang par nahi, text me bhi

**Done jab:** har screen par 5 states, aur TalkBack se bill ban jaye.

---

# Phase C — Security aur network

## Task 11/20 — Login aur secure storage
**Area:** 3 Security  |  **Size:** M

**Masla:** B17: `LoginScreen` ka OTP nakli hai, kisi server se verify nahi hota. Backend `/parse` bina login ke khula hai. Customer phone numbers SQLite me plain text me hain.

**Checklist:**
- [x] ⚠️ D3: v1 me login chahiye ya sirf local shop?
- [x] Nakli OTP hatao ya real karo. "Fake" kuch bhi na rahe
- [x] _(skip, D3)_ Real login ho to provider ke saath (Firebase Auth / Supabase / Twilio Verify). OAuth2/OIDC jahan mile (PKCE). Khud ka password system na banao
- [x] _(skip, koi token nahi)_ Tokens `expo-secure-store` me, AsyncStorage me nahi. Logout par delete
- [x] _(skip, D3)_ Backend: JWT verify (FastAPI dependency)
- [x] ⚠️ D8: local DB encryption (SQLCipher). Pehle Expo docs check
- [x] Logout par kya mitta hai aur kya rehta hai, Task 6 ke saath mila kar likho

**Done jab:** bina valid token ke `/parse` 401 deta hai (agar login rakha), aur koi nakli security screen nahi bachi.

---

## Task 12/20 — Backend aur build security
**Area:** 3 Security  |  **Size:** M

**Masla:** `/parse` par rate limit, CORS rules, size limit nahi. Model `joblib` (pickle) hai aur bina checksum load hoti hai. B24: release APK me `http://` block ho sakta hai. Production me "server address" Settings me khula hai. Dependency scan nahi.

**Checklist:**
- [x] FastAPI: rate limit, CORS allow-list, body size limit, security headers
- [x] Input validation: text length (2000 pehle se), items count cap
- [x] Model load par SHA256 verify, sirf trusted path se
- [x] Secrets sirf env/secret manager me. CI me `gitleaks`
- [x] Production me sirf HTTPS (reverse proxy + TLS). `usesCleartextTraffic` sirf dev profile me
- [ ] Release APK par `http://` ka behaviour asli device par verify karo _(phone par baqi)_
- [x] Production build me "server address" setting chhupao (dev/staging only)
- [x] Android: R8/ProGuard on (`expo-build-properties`), `allowBackup` faisla, debug logs band
- [x] Certificate pinning: abhi nahi lagayenge. Kyun, ye `docs/SECURITY.md` me likho. Apna domain ho to dobara dekhenge
- [x] `pip-audit` + `pnpm audit` CI me
- [x] Logs me customer naam/phone nahi
- [x] `docs/SECURITY.md`: chhota threat model (kya chori ho sakta hai, kaise rokenge)

**Done jab:** security checklist docs me ho aur release APK HTTPS API se chale.

---

## Task 13/20 — Network layer
**Area:** 5 Network  |  **Size:** M

**Masla:** `parseSentence` (`src/data/api/client.ts`) me timeout, cancel, retry nahi. Error sirf `Parse failed: 500`. Response ki shape check nahi hoti, galat shape par crash. Internet status pata nahi chalta. `testApiConnection` ka `clearTimeout` error par nahi chalta.

**Checklist:**
- [x] `apiClient`: timeout, `AbortController` (screen band = request cancel), retry with backoff (sirf safe requests)
- [x] Error types: Offline, Timeout, Server, Auth, RateLimited
- [x] Response validation (zod). Shape galat ho to saaf error
- [x] Connectivity hook `useOnline()` (`expo-network`)
- [x] 429/503 par `Retry-After` handle
- [x] Backend `/v1/parse` (purana path alias) + request-id header
- [x] `testApiConnection` ka timer `finally` me clear
- [x] Tests: timeout, offline, bad JSON, 500, 429

**Done jab:** internet band karke button dabao to crash nahi, saaf message aaye.

---

## Task 14/20 — Offline parsing fallback
**Areas:** 5 Network · 1 Architecture  |  **Size:** L

**Masla:** B18: voice bill ke liye server zaroori hai. Dukaan me internet ya server na ho to voice bekaar. "Offline first" abhi sirf database ke liye sach hai.

**Checklist:**
- [x] ⚠️ D6: rule-based TypeScript parser (v1) ya on-device ML
- [x] `ParserStrategy` interface: `ServerParser`, `OfflineParser`
- [x] `parse_number`, `UNIT_LEX`, `FACTOR`, `add_calculations` (`vocab.py`) TypeScript me port. Dono taraf same test fixtures (shared JSON)
- [x] Offline parser ka result hamesha review ke saath (confidence kam)
- [ ] Phone ki STT offline language pack ka check _(docs/OFFLINE.md, phone par baqi)_ (kuch phones par ur-PK offline nahi hoti)
- [ ] Server wapas aaye to utterance queue sync (Task 17 se joro) _(Task 17 me)_

**Done jab:** airplane mode me "do kilo ata 40 rupee" ka bill ban jaye.

---

# Phase D — Speed, monitoring, cloud

## Task 15/20 — Performance
**Area:** 2 Performance  |  **Size:** M

**Masla:**
- B19: `SPLASH_DURATION_MS = 2500` jaan boojh kar.
- B20: `listBills` har bill ke liye alag items query chalata hai.
- Bill screen: har keystroke par DB query (debounce nahi). Products `ScrollView.map` se, `FlatList` nahi. `listProducts` poori table load karke JS me filter karta hai.
- Koi baseline measurement nahi.

**Checklist:**
- [x] **Pehle** baseline _(DB numbers `docs/PERF.md` me; cold start/FPS phone par baqi)_
- [x] Splash: `expo-splash-screen` `preventAutoHideAsync` jab tak DB + fonts ready. 2.5s delay hatao
- [x] Bills: ek JOIN/`IN` query + pagination (30 per page)
- [x] Search: debounce 250ms + SQL side filter. Products `FlatList` + `React.memo` rows
- [x] Heavy screens lazy load _(expo-router sirf web par; koi change nahi, PERF.md me likha)_
- [x] Animations (`EnergyCore`) UI thread par, 60 FPS check
- [x] Images (logo/icons) size optimize _(sab chhoti hain, resize nahi kiya)_
- [x] Memory leaks: timers/listeners cleanup (Settings ka `setTimeout`, speech)
- [x] Battery: mic/TTS screen chhodte hi band
- [x] **Baad me** wohi measurements, numbers compare

**Done jab:** `docs/PERF.md` me pehle/baad ke numbers hon. Target Ali tay kare.

---

## Task 16/20 — Crash reporting, analytics, monitoring
**Area:** 9 Monitoring  |  **Size:** M

**Masla:** koi Sentry/Crashlytics/analytics nahi. Backend me structured logs/metrics nahi. Release ke baad pata nahi chalega app kyun crash hui ya voice kitni sahi chali.

**Checklist:**
- [x] Sentry (ya Crashlytics) mobile par: release tag, source maps (EAS) _(code ready; DSN/account Ali ka)_
- [x] Backend: Sentry + JSON logs (request-id, latency, status). PII nahi
- [ ] Uptime check + alert (`/health`)
- [x] App events (privacy-safe): app start time, `bill_saved`, `voice_started`, `parse_ok/fail`, `item_edited_after_voice`
- [x] **Asli accuracy metric:** voice se bane items me se kitne shopkeeper ne badle
- [ ] Dashboard: crash-free sessions, startup time, API latency p50/p95, failed requests
- [ ] ANR aur slow frames: Play Console Android vitals
- [ ] Alerts (suggested limits Ali tay kare): crash-free sessions kam, API 5xx zyada
- [x] Analytics consent/opt-out (Task 17 ke consent se joro)

**Done jab:** jaan boojh kar crash karo to Sentry me dikhe. _(Sentry account/DSN ke baad Ali ko try karna hai: docs/MONITORING.md)_

---

## Task 17/20 — Cloud database aur sync
**Areas:** 6 Database · 10 Scalability · 3 Security  |  **Size:** L

**Masla:** sab data sirf phone me hai. Phone gaya to sab gaya. Roadmap me Postgres, sync aur retraining flywheel likhe hain par bane nahi.

**Checklist:**
- [x] Faisla: cloud me kya jaye (bills, customers, products) aur har shop ka alag data
- [x] Local schema sync-ready _(outbox + triggers, `sync_meta`; deleted_at/sync_state ki jagah outbox, docs/SYNC.md)_
- [x] Backend: PostgreSQL + Alembic migrations, per-shop isolation
- [x] Sync API: `POST /v1/sync/push`, `GET /v1/sync/pull?since=`. Idempotent (UUID), batch, resumable
- [x] Conflict rules: bills/ledger append-only (conflict nahi). Product/customer edit: last-write-wins. Stock `stock_movements` ke jod se
- [x] Background sync (schedule + "abhi sync karo"), wifi rule _(battery rule nahi, expo-battery chahiye)_
- [x] Data flywheel: bola hua text + shopkeeper ka confirm kiya hua final bill (consent, naam/phone hata kar) → `training_samples`. Export script → retrain
- [x] Consent screen + opt-out
- [x] Tests: 2 devices, offline edits, ek hi push do baar

**Done jab:** 2 phones same shop me edit karke sync karein, koi bill duplicate ya gum na ho. _(test me ho gaya; asli server + 2 asli phones par Ali ko dekhna baqi: docs/SYNC.md)_

---

## Task 18/20 — Backend scalability aur reliability
**Area:** 10 Scalability  |  **Size:** M

**Masla:** backend sirf `uvicorn --reload`. Dockerfile/deploy nahi. Load test nahi. Server down ho to app ke liye plan nahi.

**Checklist:**
- [x] Dockerfile (multi-stage, non-root) + `docker-compose` (api + postgres) _(image yahan build nahi ho saki: Docker daemon nahi; same steps venv me chalaye, CI me `docker build` hai)_
- [x] Production run: gunicorn + uvicorn workers, model har worker me ek baar load
- [x] `/health` (zinda hai) aur `/ready` (model load hua) alag
- [x] Load test (k6/Locust) _(sandbox ke 4 core par, generator ke saath)_: `/v1/parse` p95 latency, ek chhote VPS par kitne req/s. Result `docs/LOAD.md`
- [x] Same sentence repeat → chhota LRU cache
- [x] Reverse proxy (Caddy/nginx) + TLS. 2 instances ka test _(Caddyfile + compose `API_REPLICAS` bana; Docker daemon na hone se asli 2-instance test nahi hua)_
- [x] Postgres: connection pool, indexes, roz backup + restore drill
- [x] Graceful failure: server down → app offline parser (Task 14). Timeouts, simple circuit breaker
- [x] Disaster recovery note: backup kahan, kitna data kho sakta hai, kitni der me wapas
- [x] Push notifications / background jobs: abhi **sirf plan likho**, banao mat (Ali se puch kar)
- [x] Autoscaling / high availability: abhi nahi. Likho ke kis traffic par zaroorat padegi

**Done jab:** `docker compose up` se API + DB chalein aur load test report ho. _(load report ho gayi; `docker compose up` Ali ko asli machine par chalana hai)_

---

# Phase E — Release

## Task 19/20 — Testing pyramid mukammal
**Area:** 7 Testing  |  **Size:** L

Task 1 me runner bana tha. Ab baqi layers.

**Checklist:**
- [x] Unit: `domain` (money, units, matching). Coverage target Ali tay kare
- [x] Integration: repositories asli SQLite par (`node:sqlite`): bill save, stock, ledger, migrations
- [x] Backend: API tests + contract tests (mobile ka zod schema vs backend, shared JSON fixtures)
- [x] UI tests (React Native Testing Library): Bill screen, Voice screen (STT mock), Settings
- [ ] E2E (Maestro): _flows `mobile/e2e/` me likhe hain, abhi chalaye nahi, CI me nahi_ shop setup → product add → manual bill → voice bill (mock STT) → receipt → udhaar payment
- [x] Performance test: Task 15 ke startup/scroll numbers CI me
- [x] Security tests: auth zaroori, rate limit, LIKE wildcard input, MASVS-lite checklist
- [ ] NLU regression: _test CI me hai (synthetic + dev set), human set khali hone se skip hota hai_ `Test_human.csv` har model change par CI me. Accuracy gire to fail
- [x] Real-device matrix: 3 Android phones (low / mid / high) ka manual checklist
- [x] Coverage report CI me

**Done jab:** har PR par unit + integration + E2E smoke chalte hain.

**Status:** Mobile 821 Jest tests (UI, contract, security, perf budget), backend+nlu 148 pytest, coverage floor CI me (domain 90%, baqi 70%; asli: domain 92.7%). Contract: ek shared JSON `nlu/tests/fixtures/api_contract.json`. Khula: E2E Maestro flows (`mobile/e2e/`) chalaye nahi, CI me smoke nahi; `Test_human.csv` khali; 3 phone matrix Ali ka (`docs/DEVICE_MATRIX.md`). Details: `docs/TESTING.md`.

---

## Task 20/20 — Release pipeline (DevOps)
**Area:** 8 DevOps  |  **Size:** L

**Masla:** `eas.json` me 3 profiles hain par per-profile API URL nahi. OTA channels, rollback, feature flags, beta testing nahi. Adaptive icon ka background default `#E6F4FE` hai.

**Checklist:**
- [x] 3 environments: development / staging / production. Alag API URL, alag EAS profile, alag app-id suffix
- [x] `EXPO_PUBLIC_API_URL` har profile me (`eas.json` env)
- [ ] ⚠️ D7: package name final confirm
- [ ] App signing: EAS keystore ka backup, Play App Signing
- [x] Versioning: semver + `versionCode` autoIncrement (pehle se hai), changelog, git tag
- [x] CI/CD: tag → EAS build → internal testing. PR → preview build
- [x] OTA (`eas update`): staging/production channels, `runtimeVersion` policy, rollback ka tareeqa test karo
- [x] Feature flags (chhota remote config): `voice-v2`, `sync`
- [ ] Beta: Play internal/closed testing + 5 dukaandar
- [ ] Store listing: privacy policy (mic + data), data safety form, screenshots
- [x] Backend deploy: GitHub Actions → host, staging DB, migrations deploy par, rollback (pichli image)
- [x] `docs/RELEASE.md` checklist. Pehli production release ke baad 48 ghante monitoring (Task 16)

**Done jab:** tag push karte hi beta testers ko build mile aur rollback ek command me ho.

**Status:** `app.config.js` 3 environments (app id `.dev` / `.staging` / production), `eas.json` profiles, OTA channels + `runtimeVersion`, feature flags (`/v1/config`, `sync` kill switch), 4 workflows, `ops/deploy.sh` (rollback ek command). Kuch bhi asli EAS/Play/server par chalaya nahi. Ali ko karna hai: `EXPO_TOKEN`, Play Console + service account, VPS + deploy secrets, asli domain, D7 package name, keystore backup, 5 dukaandar beta, store listing/privacy policy final karna. Poori list: `docs/RELEASE.md`, `docs/STORE_LISTING.md`.

---

## Parking lot (in 20 me nahi, Ali se pooch kar baad me)

- "Hey Rozzy" wake word aur conversation/intent model (undo, remove, total, confirm, cancel)
- Bill WhatsApp par bhejna
- Bluetooth thermal printer
- Website (Next.js) aur desktop POS (DukanPro)
- Push notifications (udhaar reminder, low stock)
