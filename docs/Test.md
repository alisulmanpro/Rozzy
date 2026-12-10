# Test guide: Ali's phone testing (start here)

Yeh ek jagah hai jahan phone par karne wale **saare** khule tests hain. Har test ke saamne likha hai kahan se aaya aur kya dekhna hai.
Result likhne ke liye is file me `[ ]` ko `[x]` karein, ya `Fail: ...` likhein. Jo cheez fail ho, GitHub Issue banayein (phone model + Android version ke saath).

## 0. Tayari (10 minute)
1. Laptop par backend chalayein (repo root se):
   ```bash
   source .venv/bin/activate && cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
2. Phone aur laptop **ek hi WiFi** par. Laptop ka IP dekhein (`hostname -I`).
3. Naya native build phone par (purani build me splash, secure-store, Sentry, dark mode, updates nahi hain):
   ```bash
   cd mobile && pnpm install && pnpm run android      # USB, "Install via USB" on
   ```
4. App me Settings ▸ Server address: `http://<laptop-ip>:8000`, connection test button dabayein. "Rabta kamiyab!" aana chahiye.
5. Test shuru karne se pehle: Settings ▸ Language = Roman Urdu. Ek test dukaan banayein, 5-6 products (Ata, Cheeni, Doodh, Chai patti, Ande, Ilachi).

## 1. Roz ka kaam (sab se pehle, 15 minute)
- [ ] Naya bill manual: 3 items, cash, save. Receipt aati hai, total sahi.
- [ ] Stock kam hua (Products me dekhein).
- [ ] Udhaar bill: customer chunein, paid 0. Customers me udhaar baqi sahi.
- [ ] Customer payment wasool karein (Payment Wasool Karein). Baqi kam hua.
- [ ] Bill cancel: stock wapas, udhaar wapas, bill "cancelled" dikhta hai.
- [ ] Bill ke beech app band (recents se swipe) karein, dobara kholein: cart wapas aata hai.
- [ ] Bills history me 1 hafta purana bill search ho jata hai.

## 2. Voice (docs/voice-findings.md ke 12 tests, har phone par)
Poori table `docs/voice-findings.md` me hai; yahan muhtasar:
- [ ] "do kilo ata aur ek kilo cheeni" bolein, mic dobara dabayein: bill me Ata 2 kg, Cheeni 1 kg.
- [ ] Do hisson me bolein, aakhir me "bas": ek bill, "bas" text me nahi.
- [ ] Bol kar 3 second chup: bill khud ban jata hai.
- [ ] "do kilo ata chalees rupay kilo ke hisab se": 2 kg, Rs 40/kg.
- [ ] "dhai kilo cheeni", "dedh sau rupay ki ilachi": 2.5 kg, Rs 150 total.
- [ ] Rozzy sawal poochay to "haan"/"nahi" samajhti hai.
- [ ] Mic sunte waqt phone ka back button: green dot chala jata hai.
- [ ] Mic dabakar chup raho: "Awaaz sunai nahi di" message.
- [ ] Mic ki ijazat hata kar mic dabayein: batata hai kahan se ijazat dein.
- [ ] Rozzy ki awaaz aati hai.
- [ ] Punjabi language me wohi sentence: kaam kare ya saaf message ke saath Urdu par aa jaye.
- [ ] Shor wali jagah (dukaan jaisa) me voice bill: ghalat item "check karein" ke saath dikhein, app crash na ho.
Natija `docs/voice-findings.md` ki result table me likhein (phone, "STT answered", "Phone ne suna" text).

## 3. Bina internet (Task 14, docs/OFFLINE.md)
- [ ] Airplane mode on. Voice bill bolein: phone ka parser jawab de, "Internet nahi hai... check karein" dikhe.
- [ ] Agar phone Urdu sunta hi nahi: Settings ▸ Google ▸ Speech ▸ Offline recognition ▸ Urdu download karein, dobara try. Likhein ke kya hua.
- [ ] Airplane mode me manual bill kaam kare.
- [ ] Server band (laptop par uvicorn Ctrl+C): voice 3 bar fail ho to agli baar jaldi offline parser par chala jaye (60 second).

## 4. Dukaandar ke liye (Task 10)
- [ ] TalkBack on: bill banane ka poora raasta, har button ka naam bolta hai.
- [ ] Font size 200% (Settings ▸ Display): kuch kata hua nahi.
- [ ] Dark mode on: sab parha jata hai.
- [ ] Choti screen/zyada bara "Display size": kuch kata hua nahi.

## 5. Raftaar (Task 15, docs/PERF.md "Still to measure")
Mid-range phone par. Stopwatch se:
- [ ] App kill karke kholna, Home aane tak: ___ second (hadaf: 3 se kam)
- [ ] 1000 bills ki list scroll: jhatka nahi (haan/nahi)
- [ ] Products search likhte waqt typing atakti nahi (haan/nahi)
Zyada bills/products ke liye: Settings ▸ Developer me demo data ho to use karein, warna `docs/PERF.md` dekhein.

## 6. Do phone sync (Task 17, docs/SYNC.md)
Backend chalta ho, dono phone same server par.
- [ ] Phone A: Settings ▸ Cloud backup chalayein, "Code dikhayein".
- [ ] Phone B (naya install): "Join" me code dalein. Products, customers, bills aa jayein.
- [ ] Dono par ek hi product bechein (offline bhi): stock dono ka milkar kam hota hai.
- [ ] A par udhaar bill, B par payment: dono par baqi sahi.
- [ ] B ka naya bill number `K3-001` jaisa (apna code), A ke number se takrata nahi.
- [ ] Cloud backup band + "cloud ki copy bhi mita dein": dobara join nahi hota.

## 7. Release build (Task 12)
Production jaisi APK (`eas build --profile preview` ya `production`):
- [ ] `http://` server address dene par app mana kare (sirf https).
- [ ] Settings me "server address" wala box nazar nahi aata.

## 8. Privacy (Task 16)
- [ ] Settings ▸ Privacy: "anonymous reports" band kar dein, phir kuch bills banayein. Server logs me koi `app_event` nahi aata (`/v1/events`).
- [ ] "Voice improve" (training samples) default band hai; on karne par sirf saaf kiya hua text jata hai (naam, phone number nahi).

## 9. Jo test nahi ho sakta jab tak aap kuch na karein
| Cheez | Kya chahiye |
| --- | --- |
| Maestro E2E (`mobile/e2e/`) | `eas build --profile e2e` + Maestro install, phir `maestro test e2e/` |
| Staging/production build, OTA | `EXPO_TOKEN`, asli API domain (`docs/RELEASE.md`) |
| Play Store beta | Play Console account |
| Test_human.csv | Aap aur dukaandar 100+ asli jumle likhein (Task 5) |

## 10. Natija
| Tareekh | Phone | Section | Pass/Fail | Notes |
| --- | --- | --- | --- | --- |
| | | | | |
