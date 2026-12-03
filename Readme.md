# Campus Cart

Aimsigh, the startup I am building with Jack O'Connell, is building the observability layer for agentic commerce. Personal agents such as Muse and Instinct are starting to make purchases on their own, and as founders we need visibility into what those agents are buying so we know which retailers to target. Campus Cart is the experiment for that. It is a mobile-first web prototype where Notre Dame students and staff tell an agent, by voice or text, what they would want it to buy. We record the items, categories and merchants people ask for, and whether they would connect a card to let it happen, so we can see which retailers to target first. It is a research prototype: no order is ever placed and no one is charged.

## What it does now (revised)

A signed-in participant taps "Tap to order by voice" (or types) and has a short conversation with an assistant. The assistant asks only for what is missing: a specific item, a maximum total budget including taxes and fees, and an optional store. It works out the category itself. It then reads the order back, and the participant says yes (or taps Review and send) to record it. The app records the request as "Request only" and confirms that no order was placed and no payment was taken. After the checkpoint I also smoothed the voice flow and added a founder view to the researcher dashboard (see "After the checkpoint" below). Details of the revision, the peer feedback, the five tests and the risk response are in [revision.md](revision.md).

## What the first working slice did

A user signs in with their Google account (an nd.edu email), then fills in a short form with the item they need, a category, an optional preferred merchant and a maximum total budget including taxes and fees. The user taps Review request to check the details, then Submit request. The app records the request as "Request only" and confirms that no order was placed and no payment was taken. If the merchant is not on the support list, it says "We can't purchase from this merchant yet. Your request has been recorded." After the request is recorded, the user can optionally connect a card through Stripe in test mode, and can disconnect it again. The card step is separate from the request, and no purchase or charge is ever made in this version.

## Try it

- Prototype: https://campus-cart-pilot.replit.app
- Access is limited to Notre Dame. Sign in with Google using an nd.edu email. There is no invite code any more (removed after the checkpoint).
- To test the card step, use Stripe's test card 4242 4242 4242 4242 with any future expiry and any 3-digit CVC. Do not enter a real card.

## How to log in (for reviewers)

Sign-in uses Google, so there is no password to remember and no invite code. Anyone with an nd.edu email address can get in by following these steps.

1. Open the prototype link above. It works best on a phone-sized screen but runs in any browser.
2. Tap "Continue with Google" and choose the Google account that uses your nd.edu email. Clerk, the sign-in service, handles the sign-in. (An email-code option is also shown as a fallback.)
3. On the "About you" screen, choose the role that fits you (for example student or staff). The app will not save your role without a verified nd.edu email.
4. You land on the request conversation. Tap "Tap to order by voice" and say what you want, or type it in the box. Answer the budget and store questions, then say yes or tap Review and send. The confirmation screen then offers the optional card step. The "About you" step only appears the first time you sign in.

Only nd.edu addresses are accepted, so a personal Gmail account will sign in but will be stopped at the role step. If you do not have an nd.edu address, the test results below show what each screen does.

The researcher dashboard at `/research` is not open to every tester. It shows only for email addresses listed in the app's researcher settings (`CAMPUS_CART_RESEARCHER_EMAILS`). If a reviewer needs to see the dashboard, send me their nd.edu email and I will add it.

## Sample inputs to try

All of these are made-up requests. Do not enter personal information.

| Say or type | What to expect |
| --- | --- |
| "A pair of running socks under $20" | Item and budget fill in with no retyping. It asks only for a store, and you can say "no preference". |
| "Running socks from Under Armour, twenty dollars" | Item, store and budget all captured with no follow-up questions. |
| "Something for a cold" | It asks what specifically you want, may choose something like cold medicine, then asks for budget and store. |
| "Tennis racket, Dick's Sporting Goods, $100" | Recorded, with the message that the store is not supported yet (checked in the first version of the app, not retested since). |
| Send with nothing typed | A message asks you to describe what you need, and nothing is recorded. |

No order is placed and no one is charged for any of these.

## AI role and what is working

The future AI system is a purchasing agent that discovers a merchant, uses its website and pays for what the user asked. That part is not built, and real purchasing is switched off on purpose.

| Behavior | Status |
| --- | --- |
| Sign-in with Google using an nd.edu email (invite code removed after the checkpoint) | Working once Google is enabled in the Clerk dashboard |
| Request form, review, recording and status screens | Working |
| Merchant support check ("We can't purchase from this merchant yet") | Working |
| Card setup through Stripe, test mode | Working, test mode only |
| Voice and chat ordering | Working. One tap on "Tap to order by voice" starts a spoken conversation: a voice asks each question out loud (a natural-sounding AI voice when the hosting setup offers a speech model, otherwise the device's built-in voice, which sounds more robotic; I have not tested which one the deployed app is using) and the app listens for the answer, so nobody has to read the screen. The assistant asks only for what is missing (a specific item, a maximum budget, then an optional store) and infers the category. At the end it reads the order back and the user says "yes" to send it or "no" to change something. Speech-to-text uses `gpt-4o-transcribe`, and the raw audio is deleted afterward. Typing works everywhere. |
| Collecting the request details | Working. The assistant (`gpt-4.1-mini` by default, set with `AI_CONVERSE_MODEL`) keeps a draft of item, category, merchant and budget and asks the next question. The server decides when the draft is complete and never accepts a budget the user did not say. If no model is configured or a call fails, a labeled rule-based version asks the same questions (not AI). The user can edit or reject everything. |
| Purchasing agent that discovers, checks out and pays | Not built, disabled by design |

## Test results (first working slice)

These are the original tests of the first version, which used a form. The tests of the revised conversation are in [revision.md](revision.md).

| Test | Input or action | What happened | Pass, partial, or fail |
| --- | --- | --- | --- |
| Typical case | Item: running socks, category: clothing, merchant: sports retailer, budget $30, then card setup with Stripe test card 4242 4242 4242 4242 | The request was recorded as "Request only" with no order placed. Stripe test-mode card setup completed and the app showed "Test-mode card connected" with a Disconnect option. No purchase or charge took place. | Pass |
| Challenge case | Item: something for a cold, category chosen, no merchant, budget $15 | The app accepted the vague item as typed and recorded it. It did not ask for a more specific item and did not add a merchant or product on its own. | Partial |
| Invalid or empty case | (a) Item left empty, then tapped Review request. (b) Item: tennis racket, category: sports, merchant: Dick's Sporting Goods, budget $100 | (a) The app showed "Add an item, category, and a valid maximum total budget." and did not move to the review screen, so no request was recorded. (b) After Review request and Submit request, the app showed "We can't purchase from this merchant yet. Your request has been recorded." | Pass |

## After the checkpoint

These changes were made after the checkpoint tests and demo video were recorded, so the test tables in this README and in [revision.md](revision.md) describe the earlier behavior and have **not** been rerun on them.

- **Voice capture:** the microphone stays open between turns so the start of an answer is not clipped, silence detection adapts to background noise, the pause after you stop talking is about 1.1 seconds (was 1.8), and the gap before listening starts is 0.15 seconds (was 0.45).
- **Sign-in:** the invite code is gone. People sign in with Google and an nd.edu email, and the server still refuses to save a role without a verified nd.edu email.
- **One voice:** the assistant keeps a single voice for the whole conversation. If the natural voice has spoken once, a later failure retries and then stays silent with the text on screen instead of switching to the device voice. Repeated phrases are cached on the server, so the store question plays with no wait.
- **Founder view on the dashboard (`/research`):** most requested items with typical budgets, total requested spend, the share of people who named no store, "Retailers to target first" (stores people name that the pilot cannot buy from yet), and a store table. It is computed from real pilot records. "Preview with sample data" swaps in 48 **invented** people, clearly labeled and never stored, to show what a full pilot would look like. The sample is illustrative only and is not evidence of real demand.

## Known limitations

1. Speech recognition is not always accurate (for example it once heard "amen" for "Under Armour"), and in one run the assistant lost the item halfway through a conversation. Both have fixes that are not fully retested. See [revision.md](revision.md).
2. Real purchasing is disabled in this version, so the app only records requests and places no orders. The purchasing agent itself is a future step, and the dashboard labels its rankings "Requested purchases", not items bought.
3. Card setup works only in Stripe test mode and only when a test key is configured. Without a key, the card step is disabled with an explanation, so the card step cannot be shown on a deployment that lacks one.

## Final submission documents

- [Final PRD](prd-final.md): problem, user journey, feature status, AI role, implementation, evidence and limitations.
- [Implementation and ethics write-up](implementation-ethics.md)
- Submitted prototype: the checkpoint version, unchanged, at https://campus-cart-pilot.replit.app (see "Try it" and "How to log in" above). Code is in `artifacts/` and `lib/`.
- [Revision documentation](revision.md): priority improvements, response to peer feedback, test table, before and after, risk response and next priorities.
- [AI-use disclosure](ai-use-disclosure.md), with a short update for the final write-up.

## Final submission documents at a glance

| Component | Where |
| --- | --- |
| Final PRD | [prd-final.md](prd-final.md) |
| Implementation and ethics write-up | [implementation-ethics.md](implementation-ethics.md) |
| Prototype, code and assets | Live at https://campus-cart-pilot.replit.app. Code in `artifacts/` and `lib/` in this repository |
| Tests, feedback response, before and after, risk response | [revision.md](revision.md) and the tables above |
| AI-use disclosure | [ai-use-disclosure.md](ai-use-disclosure.md) |
| Demo video | Below, on Google Drive |

## Demo Video

[Watch the demo on Google Drive](https://drive.google.com/file/d/1pcAK1I85Vy_KT-uC1hneM97KNGueZ71A/view?usp=sharing). Viewing access is shared with Emelia Hughes and Samuel Huang.

## Secrets

No passwords, API keys or tokens are stored in this repository. Credentials live in environment secrets, and card setup runs only through Stripe-hosted Checkout in test mode. Access is limited by a verified nd.edu email, and the app runs in test mode only.
