# IdenReel

Swap your reels for IdenReel.

IdenReel is a phone-first website you can install on your home screen. The first screen is a full-screen swipe of short ideas from real books, talks and podcasts: psychology, habits, emotions, and why people act against their own interests. It is part of Idengap.

You do not need an account. There is no quiz before the first card, no ads, and no tracker. Ten new ideas a day are free. IdenReel Plus, when payments are switched on, is **A$7.99 a month** or **A$59 a year**, GST included. The renewal price is that same price.

Live site, once GitHub Pages is publishing: https://captainwild88.github.io/IdenReel/

## Open it

The home screen is the feed. Swipe up for the next idea. On a computer, use the down arrow, the mouse wheel, or drag. **Go deeper** opens the longer note: what the idea is, one way to try it today, where the evidence stops, and an Idengap take. The author and the work are named, with a link so you can find the book, talk, or paper. These are our words. We do not paste the book, and we do not use cover images.

Save, like, share, and listen (the phone or computer reads the card aloud) are on every card. Topic chips and search are on the feed. **For you** leans toward topics you like, save, or stay with, and away from ones you skip quickly. That memory stays on the device.

Streaks and the optional reflection are **off** until you turn them on in Settings. IdenReel does not send notifications.

## Add an idea

Ideas live in [`data/ideas.json`](data/ideas.json). Open that file, copy an existing idea, and edit the copy. Keep the commas valid. The shape is also described in [`data/ideas.schema.json`](data/ideas.schema.json).

```json
{
  "id": "a-short-unique-name",
  "slug": "a-short-unique-name",
  "topic": "habits",
  "title": "A short title",
  "hook": "The card people see in the feed. About 50 to 80 words. This is the 15 to 30 second read.",
  "readSeconds": 22,
  "source": {
    "type": "book",
    "title": "Atomic Habits",
    "author": "James Clear",
    "year": 2018,
    "url": "https://openlibrary.org/search?q=Atomic%20Habits%20James%20Clear"
  },
  "explanation": "A few paragraphs in our own words. What the idea actually is.",
  "apply": [
    "A concrete step for today.",
    "Another concrete step.",
    "A third, still concrete."
  ],
  "caveats": "Where this stops. What the author would not want flattened. What the evidence does not show.",
  "idengap": "The Idengap take: why this matters for the gap between the person you mean to be and what you actually do.",
  "reflect": "An optional question. Hidden unless quizzes are turned on. It is not a test."
}
```

Rules that keep the library honest:

- `id` and `slug` are the same, lowercase, with hyphens. The share link is `#/idea/that-slug`.
- `topic` is one of: `habits`, `mindset`, `emotions`, `relationships`, `focus`, `money`, `persuasion`, `self-control`.
- `source.type` is `book`, `talk`, `podcast`, or `paper`.
- Write an original paraphrase. Do not copy sentences from the book. Do not invent a study, a statistic, or a quotation. If a famous claim has been walked back, say so in `caveats`.
- The hook should land around 50 to 80 words so it reads in about 15 to 30 seconds.
- A link can point at Open Library search, the official talk, or the show. We do not earn a commission in this version.

`node scripts/build.mjs` checks the file. It will refuse the build if there are fewer than 80 ideas, a duplicate name, a missing caveat, or a percentage that looks like a made-up statistic.

## Change the price

There is one monthly price and one yearly price. Change them in both of these places, to the same numbers:

1. `js/config.js`: `PRICE_MONTHLY` and `PRICE_YEARLY`.
2. The about page and the pricing page in `index.html`, including the lines that say `Renews at …`.

The build fails if those strings drift apart. Do not add a higher "was" price, a countdown, or an introductory discount that renews at something else. GST stays inside the number.

## Turn on payments later

Payments are **not** connected. The buttons join an early-access list stored only in the browser, or they open a mail draft. They do not charge a card and they do not start a trial.

When you are ready to take money, do not put a secret key in this repository. A secret usually starts with `sk_` or the dashboard calls it a secret, restricted, or private key. If a page asks for that, it does not belong in the code people can see. You only paste **public checkout links**.

### Lemon Squeezy

This is often the simpler path for a one-person business in Australia, because they can act as the seller of record and handle tax.

1. Create the account at [lemonsqueezy.com](https://www.lemonsqueezy.com).
2. Make two products, and no others: IdenReel Plus Monthly at **A$7.99 per month**, and IdenReel Plus Yearly at **A$59 per year**. Tax inclusive. No trial that turns into a different price. No coupon that expires into a higher renewal.
3. Set the refund window to 14 days, and actually refund people inside that window. Do not answer a refund request with a bundle of other apps.
4. In their email settings, turn on a customer email **3 days before renewal**. Check that it goes to the address the customer typed, not to some other address.
5. Copy the public checkout links. They look like `https://….lemonsqueezy.com/checkout/buy/…`.
6. Open `js/config.js` and paste them into `CHECKOUT.monthly` and `CHECKOUT.yearly`. Paste the customer-portal link into `CHECKOUT.portal`.
7. The pricing buttons will then open that secure checkout instead of the early-access sheet. The page must still show A$7.99 and A$59 as the renewal prices.

### Stripe

1. In the Stripe Dashboard, create two Payment Links at the same prices, GST inclusive if you use Stripe Tax. No intro coupon that renews higher.
2. Turn on the customer portal so a person can cancel without emailing you.
3. Turn on the receipt email. Stripe does not always send a "3 days before we charge you" email by itself. If you cannot find that setting, do not launch paid plans until someone adds it. This website has no server, so it cannot send that email on its own. The promise on the page is a real promise.
4. Paste the Payment Link URLs into `CHECKOUT.monthly` and `CHECKOUT.yearly` in `js/config.js`. Paste the customer-portal link into `CHECKOUT.portal`. Never paste a secret key.

### Cancel

Once `CHECKOUT.portal` is filled in, Settings shows **Manage or cancel Plus**. That opens the provider's portal. That is the one-tap cancel. The receipt email should carry the same link. There is no questionnaire in the way.

### The early-access list

Emails typed today are saved in this browser only (`localStorage`, key `idenreel.v1`). Nothing is uploaded. There is no mailing server. If you want a real list, add a form service later and say so on the page. Until then, do not tell people they have joined a list that you can email.

Optional: set `CONTACT_EMAIL` in `js/config.js` to an address you actually read. The early-access sheet can then open a draft to you as well as to the person.

## The daily limit

Free is ten **new** ideas a day, counted on the device, resetting at local midnight. Ideas you have already opened, and ideas you have saved, do not count again. A link someone sends you (`#/idea/…`) still opens, so sharing works.

This is not enforced on a server. Someone who clears the site data in their browser gets a fresh ten. That is an honest limit of a site with no accounts. When Plus has real accounts, tie the limit to the account. Do not pretend this version can stop a determined person from clearing storage.

## Offline

A service worker stores the app and every idea after the first online visit. Settings says whether that copy is on the device. Check it by opening the site once on wifi, then turning on airplane mode and reloading.

The phone asks the network first for the page, the scripts, and the ideas, and only uses the saved copy if the network fails. If loading takes more than about eight seconds, the card says so and **Retry** clears the saved copy. That is there so a phone which opened the site while it was still a 404 does not stay stuck on "Loading ideas".

## Publish

GitHub Actions builds the site and deploys it to GitHub Pages. The workflow is [`.github/workflows/pages.yml`](.github/workflows/pages.yml). The deploy job waits for the build job.

If the deploy fails with **Get Pages site failed**, GitHub Pages is not pointed at Actions yet. In the repository on GitHub, open **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**, save, and re-run the failed workflow.

The site is static. There is no database. `node scripts/build.mjs` writes a `_site` folder. That folder is what Pages publishes. Do not edit files inside `_site`. Edit the source and build again.

## Privacy

No analytics, no ads, no third-party scripts, no fonts loaded from another site. The Content-Security-Policy on the page only allows this site. Likes, saves, settings, and early-access emails stay in the browser.

IdenReel is not therapy. In Australia, if you are in crisis, Lifeline is 13 11 14.

## Fonts

Outfit and Fraunces are used under the SIL Open Font License. The license texts are in `assets/fonts/`.

## Checks

```bash
node scripts/build.mjs
node scripts/logic.test.mjs
npx playwright install chromium
node scripts/e2e.mjs
```

The browser check covers swiping, Go deeper, save, share links, the daily ten, an offline reload, and phone and desktop sizes.
