# SEO Phase 2 report

Date: 17 December 2026. Scope is technical SEO and national GLP-1 wording. The LegitScript seal, pharmacy license, Westland address, partner-pharmacy disclosures, intake, login, payment, and prescription code were not changed.

This pass does not claim Clear Choice Pharmacy is licensed to dispense outside Michigan.

## Files modified

- `app/robots.ts` — one crawler rule for every bot
- `app/sitemap.ts` — public URLs only, fixed `lastModified`
- `lib/crawler-metadata.ts` — shared noindex settings
- `lib/clinical-seo.ts` — homepage title and description, service schema, FAQ price
- `lib/weight-loss-catalog.ts` — vial image paths and alt text
- `lib/weight-loss-product-content.ts` — semaglutide and tirzepatide titles and H1s
- `lib/cash-pay-ed-tablets.ts` — removed a doubled brand from titles
- `app/layout.tsx` — removed sitewide Westland geo tags and the homepage canonical inherited by other pages
- `app/(home)/page.tsx` — homepage H1 and illustration caption
- `app/weight-loss/page.tsx`, `glp-1/page.tsx`, `medications/page.tsx`, `faq/page.tsx`, `[program]/page.tsx`, `start/page.tsx`
- `components/weight-loss-product-detail.tsx` — cluster links
- `app/mens-health/page.tsx`, `start/page.tsx`, `trt/start/page.tsx`
- `app/privacy/page.tsx`, `terms-and-conditions/page.tsx`, `refund-policy/page.tsx`, `telehealth-consent/page.tsx`
- `app/medications/layout.tsx`, `app/medications/[id]/layout.tsx`
- `app/admin/layout.tsx`, `app/staff/layout.tsx`, `app/doctor/layout.tsx`, `app/dashboard/layout.tsx`, `app/account/layout.tsx`
- `app/cart/layout.tsx`, `app/checkout/layout.tsx`, `app/confirmation/layout.tsx`
- `app/prescriptions/telemedicine-intake/layout.tsx`
- `app/pay/balance/cancel/page.tsx`, `app/pay/balance/success/page.tsx`
- `app/learn/[slug]/page.tsx`, `app/prescriptions/[drug]/page.tsx`, `app/mens-health/ed/[product]/page.tsx`, `app/mens-health/trt/[program]/page.tsx`
- `public/images/semaglutide-vial.jpg`, `public/images/tirzepatide-vial.jpg` (replacements)
- Removed `public/images/semaglutide-vial.png` and `public/images/tirzepatide-vial.png`

Not modified: `components/legitscript-seal.tsx`, intake submission routes, Stripe, Ola, and authentication.

## Before and after metadata

| Page | Before title | After title |
|---|---|---|
| `/` | Semaglutide & Tirzepatide Weight Loss \| Clear Choice Pharmacy | Online GLP-1 Weight Loss \| Clear Choice Pharmacy |
| `/weight-loss` | Same title as the homepage | Online Medical Weight Loss Program \| Clear Choice Pharmacy |
| `/weight-loss/glp-1` | GLP-1 Weight Management \| Clear Choice Pharmacy | GLP-1 Medications for Weight Loss \| Clear Choice Pharmacy |
| `/weight-loss/semaglutide` | Semaglutide from $134/mo \| Weight Loss Kits \| Clear Choice Pharmacy | Semaglutide Online — Pricing and Treatment Options \| Clear Choice Pharmacy |
| `/weight-loss/tirzepatide` | Tirzepatide from $149/mo \| Weight Loss Kits \| Clear Choice Pharmacy | Tirzepatide Online — Pricing and Treatment Options \| Clear Choice Pharmacy |
| `/weight-loss/medications` | Weight Loss Medications \| Clear Choice Pharmacy | Weight Loss Medication Options \| Clear Choice Pharmacy |
| `/weight-loss/faq` | Medical Weight Loss FAQ \| Clear Choice Pharmacy | GLP-1 Weight Loss Frequently Asked Questions \| Clear Choice Pharmacy |

H1 text matches those titles. Descriptions now say the medication is compounded and not FDA-approved. Canonicals use `https://www.clearchoicepharmacy.com`. Local rendering showed the brand once in each title.

The root layout no longer sends `geo.region`, `geo.placename`, coordinates, or ICBM on every page. The pharmacy address, Michigan license `5301013716`, and Pharmacy schema `areaServed` of Michigan remain.

## Problems corrected

- Googlebot and Bingbot no longer have a separate robots group that dropped the private-path rules. Every crawler now uses the same disallow list: `/api/`, `/admin/`, `/staff/`, `/dashboard/`, `/doctor/`, `/account/`.
- Intake, cart, checkout, and confirmation stay crawlable and send `noindex`, so Google can read the tag. Weight-loss, ED, and hormone-therapy start pages are `noindex, follow` and are out of the sitemap.
- `/medications/{uuid}` URLs were audited in code. The page is a client-side price calculator with no article body. There is no Search Console export in this repo, so existing rankings could not be measured. The URLs were not deleted. They are `noindex` and omitted from the sitemap. Confirmed assumption: their organic value is unknown until Search Console is checked.
- Sitemap `lastModified` for static pages is `2026-12-17T12:00:00.000Z`, not the deploy clock. Learn articles keep their own dates.
- Homepage and `/weight-loss` no longer share a title.
- Titles that already included the brand and were not marked absolute no longer render the brand twice.
- Online-service structured data uses an Organization that coordinates the intake. It says Clear Choice does not compound or dispense that medication, and that a pharmacy licensed in the patient's state fills an approved prescription. The Pharmacy entity stays Michigan-only.
- The public "HIPAA Compliant" badges on the three intake start pages were removed. Patient privacy acknowledgments inside the forms were left in place.
- The old vial images used commercial pen strengths (`2.4 mg/0.75 mL` and `5 mg/0.5 mL`) without saying the medication is compounded. They were replaced with illustrations labeled "Compounded semaglutide" or "Compounded tirzepatide" and "Not FDA-approved". Alt text and a homepage sentence say they are illustrations, not brand-name products.
- The FAQ price range for semaglutide was `$134–$289`. Catalog prices run from `$134` to `$249`. The FAQ now says `$134–$249`. Tirzepatide remains `$149–$319`.
- Geographic keywords `tadalafil Michigan` and `sildenafil Westland` were removed from the ED page. Michigan-only wording for prescriptions Clear Choice dispenses itself was kept.
- Internal links connect the homepage, program, GLP-1, semaglutide, tirzepatide, comparison, FAQ, and the compounded-versus-brand article.

## What was deliberately not changed

- No 301 from `/iv-rejuvenation`, `/specialty-pharmacy`, or `/learn/myers-cocktail-mobile-iv`. Those services are unrelated. They still return HTTP 404. No Novi path exists in the repository, so no Novi redirect was added.
- No new landing page. `/` and `/weight-loss` already cover the two intents. `/about` remains the Michigan pharmacy page.
- No pharmacist biography, review, certification, or outcome was added. Public pages still do not name an owner.
- The LegitScript seal markup is unchanged.
- Alaska, Mississippi, and New Jersey remain closed. Clear Choice's own non-compounded fills remain Michigan-only.
- Patient intake, authentication, payment, and prescription workflows were not edited.

## Test results

- `npx next build` (Next.js 16.0.10) completed. Type validation is skipped by `typescript.ignoreBuildErrors` in `next.config.mjs`.
- `npx tsc --noEmit` still reports existing errors in `app/mens-health/page.tsx` (`scrollTo`) and `components/weight-loss-intake-form.tsx`. Those lines were not part of this edit. No new errors were reported in the SEO files.
- `package.json` has no automated test script.
- Local production server on port 3025:

| URL | Status | Robots |
|---|---|---|
| `/`, `/weight-loss`, `/weight-loss/glp-1`, `/weight-loss/semaglutide`, `/weight-loss/tirzepatide`, `/weight-loss/medications`, `/weight-loss/faq` | 200 | index, follow |
| `/weight-loss/start`, `/mens-health/start`, `/mens-health/trt/start` | 200 | noindex, follow |
| `/cart` | 200 | noindex, follow |
| `/admin` | 200 | noindex, nofollow |
| `/iv-rejuvenation`, `/specialty-pharmacy` | 404 | |
| `/robots.txt`, `/sitemap.xml` | 200 | |

Homepage HTML contained the new H1, the Michigan pharmacy facts, the LegitScript seal, and the new vial image. It did not contain `geo.region` or "HIPAA Compliant". The sitemap had no intake-start URLs and no medication UUID URLs.

Production HTTP checks of `www.clearchoicepharmacy.com` happen after this deploy. Until that fetch, treat the table above as local evidence.

## Search Console and analytics

The site still prints a Google verification meta tag only when `GOOGLE_SITE_VERIFICATION` is set in the environment. This workspace cannot read the Vercel value, so whether the live tag is present was not confirmed. No GA4 tag was added. The only analytics component remains Vercel Analytics, which does not receive intake answers.

To compare the Novi period with now, in the `www` Search Console property open Performance, set one range to the months the Novi Business Profile was verified and a second range to the weeks after the Westland move, and compare queries and pages. Do not export patient names, intake answers, or prescription records into analytics.

After deploy, inspect these URLs in Search Console:

- `https://www.clearchoicepharmacy.com/`
- `https://www.clearchoicepharmacy.com/weight-loss`
- `https://www.clearchoicepharmacy.com/weight-loss/glp-1`
- `https://www.clearchoicepharmacy.com/weight-loss/semaglutide`
- `https://www.clearchoicepharmacy.com/weight-loss/tirzepatide`
- `https://www.clearchoicepharmacy.com/weight-loss/medications`
- `https://www.clearchoicepharmacy.com/weight-loss/faq`
- `https://www.clearchoicepharmacy.com/sitemap.xml`

## Recommended new content

Do not add another page aimed at "online GLP-1 weight loss" or "semaglutide online". Those intents now have a page.

A new page is useful only after Search Console shows a query these pages do not answer. The compounded-versus-brand article already exists at `/learn/compounded-semaglutide-vs-ozempic`. An editorial-policy or pharmacist page should wait until a real credential is supplied for publication.

## Remaining problems

- Private apps return HTTP 200 and rely on the existing session checks. This pass did not add a new server-side login wall, so a crawler that ignores robots can still receive the app shell. The shell is `noindex`.
- Product schema still marks kit offers as In Stock. A prescription is required before anything ships.
- Pharmacy schema still lists "Cash" among payment types.
- The quarterly plan badge still says "Best Value".
- Vial photos are illustrations, not photographs of the partner pharmacy's vial.
- Medication UUID pages remain on the site for patients. Remove one from the site only if Search Console shows it has no impressions and no backlinks.

## Compliance items for a person to review

- FDA policy on compounded GLP-1 products has changed as brand-name products left shortage. The site says these compounded medications are not FDA-approved and are not Ozempic, Wegovy, Mounjaro, or Zepbound. A pharmacist should confirm that what the partner pharmacies dispense still matches that statement and current 503A rules.
- Telehealth availability still depends on the reviewing clinician's license and on state rules. The public exception list remains Alaska, Mississippi, and New Jersey. Some states still require a live video visit. That sentence was not changed.
- Do not describe the Michigan pharmacy license as permission to dispense nationwide. The schema and visible copy now separate the Michigan pharmacy from the online intake and the partner pharmacy that dispenses.
- LegitScript certification is shown only through the existing seal. No additional certification was added.
