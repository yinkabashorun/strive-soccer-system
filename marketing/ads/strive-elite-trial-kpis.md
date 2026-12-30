# Strive Elite trial ads: the numbers (Dec 30 2026)

The offer: 3 days free with a card, then $29 a month, at thestriveapp.com/pro.
The test: $1,500, 10 creatives. Coach Yinka's rule: break even in the first
month, or lose $500 at most. The live version is /coach/ads; the numbers live
in lib/elite/ad-kpis.ts and a test keeps this page the same.

**65% of trials paying is Coach Yinka's estimate, not a measured number.** The
ad, page, day 1 and month 2 rows are starting targets, not our history.

| KPI | Break even | Lose $500 max |
|---|---|---|
| Cost per 1,000 views | $15 or less | $15 or less |
| Watch 3 seconds | 30% or more | 25% or more |
| Link click rate | 1.8% or more | 1.8% or more |
| Cost per link click | $0.85 or less | $0.85 or less |
| Cost per page visit | $1 or less | $1 or less |
| Visitors who start sign-up | 14% or more | 11% or more |
| Of those, finish sign-up | 60% or more | 55% or more |
| Of those, enter a card | 66% or more | 62% or more |
| Visitors who start a trial | 5.5% or more | 3.7% or more |
| Cost per trial | $18 or less | $27 or less |
| Finish session 1 on day 1 | 60% or more | 60% or more |
| Trials that pay | 65% or more | 65% or more |
| Ad cost per paying member | $27 or less | $41 or less |
| Cash back per $1 spent | $1 or more | $0.67 or more |
| Still paying in month 2 | 70% or more | 70% or more |

On $1,500: 83 trials and 54 paying members break even; 56 trials and 36
paying members lose $500. (Each $29 leaves $27.86 after card fees. Dollar
limits are rounded down, so staying on them is always safe.)

## Rules

- Kill an ad at $20 spent with a click rate under 1%, or $40 spent and no trials.
- Keep an ad at $27 a trial or less. Scale it at $18 or less. Kill it over $27.
- Pause at $500 spent and wait for the trials to end and the cards to charge.
- Never more than $500 down: ad spend minus cash collected.

## Setting up each ad in Meta

1. Put "Strive Elite Trial" in the campaign name. Only those campaigns count.
2. Website address: https://thestriveapp.com/pro
3. URL parameters: `utm_source=meta&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&ad_id={{ad.id}}`
4. Give every ad its own name.
5. Events Meta hears: PageView, InitiateCheckout (the button), StartTrial (the trial went through).

## Switching on the spend on /coach/ads

Two values in Vercel, Production: META_ADS_TOKEN (a system user token with
ads_read) and META_AD_ACCOUNT_ID. Until then the page counts everything but spend.
