# Voice findings (Task 4, D2)

What the phone's speech recognition (STT) really gives us, tested on real phones.
The app turns Urdu script into Roman Urdu before the NLU (`mobile/src/features/voice/urduScript.ts`),
so **both** kinds of answer work. This test tells us which words are still missing and what else breaks.

## How to test one phone (about 5 minutes)

Use a build with the voice screen (not Expo Go). Settings language = **Roman Urdu**. Internet on.
On the voice screen, a small line **"Phone ne suna: ..."** shows what the phone really returned when it was Urdu script.
If that line never shows, the phone answered in Roman letters.

| # | Do this | It should |
|---|---------|-----------|
| 1 | Tap the mic. Say **"do kilo ata aur ek kilo cheeni"**. Then tap the mic again. | Bill screen has **Ata 2 kg** and **Cheeni 1 kg**. |
| 2 | Tap the mic. Say "do kilo ata", wait 1 second, say "ek kilo cheeni", then say **"bas"**. | One bill with both items. The word "bas" is not in the text. |
| 3 | Say the sentence from 1 and then say **nothing for 3 seconds**. | The bill is made by itself. |
| 4 | Say "do kilo ata chalees rupay kilo ke hisab se". | Ata 2 kg at 40 rupees. |
| 5 | Say "dhai kilo cheeni" and "dedh sau rupay ki ilachi". | 2.5 kg Cheeni. Ilachi 150 rupees total. |
| 6 | Say "do kilo ata" and tap the mic. When Rozzy asks a question, answer "haan" or "nahi". | The question is understood. |
| 7 | While the mic is listening press the **phone's back button**. | The mic indicator (green dot) goes away, nothing speaks after it. |
| 8 | Tap the mic and say nothing. | After a few seconds: "Awaaz sunai nahi di...". |
| 9 | Turn on airplane mode, tap the mic, speak. | A message about the internet (some phones do offline recognition, then it just works: write that). |
| 10 | Phone Settings: take away the Microphone permission, open the voice screen, tap the mic. | A message that tells where to allow the Microphone. |
| 11 | Does Rozzy speak? Which voice? | A voice speaks. If not: the text is shown with "(awaaz play nahi ho saki...)" and the screen goes on. |
| 12 | Settings language = **Punjabi**. Say "do kilo ata aur ek kilo cheeni". | Works, or the message says Punjabi is not available and Urdu is used. Write what the phone returned. |

## Results

One row per phone. Fill **"STT answered"** with: `Urdu script`, `Roman`, or `mix` (Urdu script with English digits is a mix).
Write the **"Phone ne suna"** text of test 1 exactly.

| Phone (brand, model) | Android | STT answered | "Phone ne suna" text (test 1) | Test 1 bill right? | Test 2 (pieces + bas) | Test 3 (3 sec silence) |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |

| Phone | 4 price | 5 fractions | 6 haan/nahi | 7 back button | 8 no speech | 9 offline | 10 no permission | 11 Rozzy voice | 12 Punjabi |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |

## Words the normalizer did not know

When the "Phone ne suna" line has an Urdu word and the transcript above it still shows that Urdu word, the word is missing.
Write it here with the Roman word it should become. Then add it to `urduScript.ts` (`COMMON_WORDS`, or `PRODUCT_NAMES` for a product).

| Urdu word the phone returned | Roman word it should become | Phone |
|---|---|---|
| | | |

## What this decides (D2)

- If every phone answers in Urdu script: the normalizer is the main path. Keep adding the words from the table above.
- If some phones answer in Roman letters: nothing to do, both work.
- If a phone returns something else (Hindi script, English words): write it here, we handle it in a new task.

## Things to watch (not tested yet)

- Android 12 and below has no continuous mode: the app listens again after every pause by itself. If the mic "beeps" or stops between sentences on an old phone, write the phone here.
- Punjabi: the app asks for `pa-PK` (Pakistan). India's `pa-IN` answers in Gurmukhi script, which the app cannot read, so it is not used.
- The silence time (3 seconds) is `SILENCE_TIMEOUT_MS` in `voiceSession.ts`. Change it there if it feels too short or too long.
