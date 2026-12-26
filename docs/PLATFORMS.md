# Platform rules

What each platform allowed when this was researched in **December 2026**. These rules change often, so check
the linked page before building on one.

| Platform | Can a tool post for you? | What this project does |
|---|---|---|
| Medium | No, not for new users | You copy, paste and publish |
| X | Yes, through the paid API | Planned |
| Instagram | Yes, with a professional account | Planned |
| YouTube | Yes, through the API | Planned |

## Medium

- **No new API keys.** Medium no longer issues integration tokens or allows new integrations. Old tokens still
  work. [Help page](https://help.medium.com/hc/en-us/articles/213480228)
- **No automated posting.** This is in [Medium's rules](https://policy.medium.com/medium-rules-30e5502c4eb4).
- **AI writing must be disclosed.** A story that hides it is shown only to your own followers and subscribers.
  Stories written entirely by AI can't go behind the paywall or get wider distribution.
  [AI policy](https://help.medium.com/hc/en-us/articles/22576852947223-Artificial-Intelligence-AI-content-policy)

For this project, that means real experiences, your own edits and an AI note at the top.

*Medium's help pages blocked automatic reading, so these points come from search summaries of them. Read the
pages yourself before relying on the details.*

## X

- **Price:** $0.015 for each post, or $0.20 if it contains a link, with no minimum spend.
  [Pricing](https://docs.x.com/x-api/getting-started/pricing)
- **Don't automate the website.** Controlling x.com with a script can get an account permanently suspended. Use
  the API. [Automation rules](https://help.x.com/en/rules-and-policies/x-automation)
- **AI replies need X's approval.**

*The pricing page was read directly. The automation rules page blocked automatic reading, so the last two points
come from search summaries.*

## Instagram

- **You need a professional account**, either business or creator.
- **Your own account needs only Standard Access**, so no full app review.
  [Publishing guide](https://developers.facebook.com/docs/instagram-platform/content-publishing/)
- **Daily limit:** Meta's own pages disagree, giving 50 or 100 API posts in 24 hours. Either is plenty.
  [Limit reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit)

## YouTube

- **Uploads:** 100 a day by default for each API project.
  [Quota](https://developers.google.com/youtube/v3/determine_quota_cost)
- **Public uploads:** a November 2, 2026 update says videos from unverified API projects are no longer forced to
  private. The [upload reference](https://developers.google.com/youtube/v3/docs/videos/insert) may still show the
  old rule, so test with one video first.
- **Mass-produced videos don't earn money.** Template-based or repetitive content can't be monetized, and YouTube
  looks at the channel as a whole. [Monetization policy](https://support.google.com/youtube/answer/1311392?hl=en)

That last rule is why the plan starts with one channel instead of four.
