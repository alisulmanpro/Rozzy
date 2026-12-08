# Screen states (Task 10)

Every screen and what it shows in each state. ✓ = built. "—" = the state cannot happen on that screen.
Offline = the Rozzy server cannot be reached; a banner shows on every screen (`OfflineBanner`). Billing works
offline; only voice needs the server. A crash anywhere shows "App mein masla aa gaya" with "Dobara try karein"
(`ErrorBoundary`), never a white screen.

| Screen | Loading | Empty | Error (+ retry) | Offline | Success |
|---|---|---|---|---|---|
| Splash / start | ✓ logo | — | ✓ goes to login | ✓ banner | ✓ home or login |
| Login | ✓ | — | ✓ message | ✓ banner | ✓ |
| Shop setup | ✓ saving | — | ✓ message | ✓ banner | ✓ home |
| Home | ✓ skeleton | ✓ "Abhi koi bill nahi" | ✓ ErrorState | ✓ banner | ✓ |
| Naya Bill | ✓ skeleton (products) | ✓ no products → add; empty bill → hint | ✓ ErrorState per list | ✓ banner, bill still saves | ✓ receipt |
| Voice | ✓ "Microphone tayyar…" | ✓ "Koi cheez samajh nahi aayi" | ✓ text + "likh kar bill banayein" | ✓ banner + server error text | ✓ items in bill |
| Receipt (bill done) | ✓ | — | ✓ "Receipt nahi mili" → home | ✓ banner | ✓ |
| Bills history | ✓ skeleton | ✓ none / no match | ✓ ErrorState | ✓ banner | ✓ |
| Products | ✓ skeleton | ✓ none / no match → add | ✓ ErrorState | ✓ banner | ✓ |
| Add / edit product | ✓ | — | ✓ field error, load error | ✓ banner | ✓ back |
| Customers | ✓ skeleton | ✓ none / no match → add | ✓ ErrorState | ✓ banner | ✓ |
| Customer detail | ✓ skeleton | ✓ no entries; customer not found | ✓ ErrorState | ✓ banner | ✓ |
| Add customer | ✓ saving | — | ✓ message | ✓ banner | ✓ back |
| Settings | ✓ | — | ✓ server test result | ✓ banner | ✓ |

## Accessibility checklist
- Icon buttons use `IconButton`, which needs a `label` and is at least 48 × 48 dp.
- Buttons, chips and rows set `accessibilityRole`, and `accessibilityState` (disabled, selected, busy).
- Voice status is text (`voiceStatusText`) with `accessibilityLiveRegion`, not only the animation.
- Errors use `accessibilityRole="alert"`.
- Contrast: `tests/theme.test.ts` checks every text/background pair in both themes (WCAG AA, 4.5:1).

## To check on a phone (cannot be done in CI)
- TalkBack: make one full bill (manual + voice) with the screen reader on.
- Font size 200% (Settings › Display › Font size): no text cut off on Bill, Receipt, Customer detail.
- Dark mode: walk every screen. Needs a new native build (`userInterfaceStyle: "automatic"`).
