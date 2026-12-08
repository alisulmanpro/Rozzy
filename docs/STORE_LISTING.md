# Store listing (Task 20) — drafts for Ali to review

**These are drafts, not legal advice.** Have the privacy policy read by someone who knows Pakistani and Play Store rules before the production release.
Everything in `[brackets]` must be filled in by Ali.

## Listing text (Play Console)
- **Name:** Rozzy: Dukaan ka Hisaab
- **Short description (80):** Bol kar bill banayein. Udhaar, stock aur hisaab, internet ke baghair bhi.
- **Full description (draft):** Rozzy dukaandaron ke liye hai. "Do kilo cheeni aur aik litre doodh" bolein, Rozzy bill bana deti hai. Udhaar ka hisaab, stock, customers, sab aapke phone par. Internet na ho tab bhi chalta hai. Roman Urdu aur Punjabi samajhti hai. Cloud backup optional hai.
- **Category:** Business. **Contact email:** [email]. **Website / privacy policy URL:** [url, must be public]
- **Screenshots (to make, 4-8):** Home, voice listening, bill with items, receipt, customer udhaar, products. Phone size 1080x1920 or similar.
- **Feature graphic:** 1024x500. **Icon:** 512x512 (adaptive icon background is now the brand navy `#02002F`).

## Privacy policy (draft, publish at a public URL)
**Rozzy privacy policy.** Last updated [date]. Contact: [email].

1. **What stays on your phone.** Your shop data (bills, products, customers' names and phone numbers, udhaar) is stored on your phone. By default it is not sent anywhere.
2. **Microphone and speech.** Rozzy asks for the microphone only when you press the mic button, to turn your voice into a bill. Speech is recognised by the speech service built into your Android phone (usually Google's), which may send audio to its servers under its own privacy policy. Rozzy does not record or keep audio.
3. **Our server.** The text of what you said (for example "do kilo cheeni") is sent to Rozzy's server to find the items. The server does not store it, and it does not receive your name, shop, customers or phone number.
4. **Cloud backup (optional, off by default).** If you turn it on, your shop's data is copied to Rozzy's server so you can use a second phone or restore a lost phone. It is protected by a random shop code that only you have. You can turn it off and **delete the cloud copy** in Settings at any time.
5. **Anonymous usage and crash reports (on by default, you can switch off in Settings).** We count events like "voice started" and send crash reports to Sentry. They never contain sentences, product names, customer names or phone numbers.
6. **Voice improvement samples (off by default).** Only if you agree in Settings: the sentence you said and the final items, with names and numbers removed, may be used to improve the voice model.
7. **We do not sell data or show ads.** [confirm]
8. **Children.** Rozzy is for shop owners, not for children.
9. **Your choices.** Switch off reports and samples, delete the cloud copy, or delete the app to remove local data. To ask for deletion of server data: [email].
10. **Changes.** We will update this page and the date above.

## Data safety form (Play Console) — answers matching the app
| Question | Answer |
| --- | --- |
| Does the app collect or share data? | Collects: yes (optional parts). Shares with third parties: Sentry (crash logs) as a service provider |
| Data encrypted in transit | Yes (HTTPS only in staging and production) |
| Can users request deletion | Yes (Settings > delete cloud copy; email for the rest) |
| **Personal info** (name, phone of customers) | Only if cloud backup is on; optional; not shared |
| **Financial info** (bills, udhaar) | Only if cloud backup is on; optional; not shared |
| **Audio** | Not collected by Rozzy (the Android speech service handles it) |
| **App activity** (events) | Yes, anonymous, optional (default on), analytics |
| **Crash logs / diagnostics** | Yes, optional, shared with Sentry |
| **Device or other IDs** | No |
| **Location, contacts, photos** | No |
Also: declare the permission `RECORD_AUDIO` with the reason "voice billing". Content rating questionnaire: no violence, no user-generated content shared with others.
