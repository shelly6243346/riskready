# RiskReady

RiskReady is a HIPAA security risk desk for small healthcare practices. An office manager walks through a plain-English interview, keeps a living inventory of where electronic patient information sits, scores threats by likelihood and impact, and holds the fix plan, training record, vendor agreements, and a printable evidence binder in one place. Suggestions stay drafts until a person approves them.

This repository is a static demo. It does not send data anywhere. It is not legal advice.

## Pain point

The HIPAA Security Rule requires a covered entity to conduct an accurate and thorough assessment of the potential risks and vulnerabilities to the confidentiality, integrity, and availability of electronic protected health information it holds. HHS Office for Civil Rights guidance says that analysis has to cover all ePHI the organization creates, receives, maintains, or transmits, has to consider likelihood and impact, has to be documented, and should be updated as the practice changes. The guidance does not prescribe a single method, and it points smaller organizations to a lighter process than a hospital would use. The page was last reviewed on August 12, 2026.

[HHS guidance on risk analysis](https://www.hhs.gov/hipaa/for-professionals/security/guidance/guidance-risk-analysis/index.html)

ONC, with OCR, publishes a free Security Risk Assessment Tool aimed at small and medium practices. The ONC page describes it as a downloadable tool to help providers from small practices navigate the security risk analysis process, and it says the material is not legal advice. That page was last updated on October 24, 2025.

[ONC Security Risk Assessment (SRA) Tool](https://healthit.gov/resources/security-risk-assessment-sra-tool/)

The practical gap is what happens after the questionnaire. A small office often finishes once — a spreadsheet, a consultant’s PDF, or a pass through the free federal tool — and then the practice changes. A texting vendor is added, a laptop goes home, someone leaves, and the file in the drawer cannot show the inventory, the owners, the due dates, the training, or the agreements. When a payer, a partner, or a regulator asks, the office manager is hunting through email.

## Target users

Independent practices with about 2 to 50 staff and no IT department:

- Dental offices
- Therapy and behavioral health practices
- Chiropractic clinics
- Physical therapy clinics
- Small primary-care clinics

The person who fills it out is usually the office manager. The owner or lead clinician reviews the scores and signs the packet. A hospital with a security team and a GRC platform is a different product.

## Why it's fundable now

Only points checked against a public page are included. Nothing below is a market-size estimate.

The duty is current, not waiting on a proposed rule. A December 2, 2026 article from Kaivo Health, reviewed by its author on November 23, 2026, reports that the HIPAA Security Rule update HHS proposed on January 6, 2025 (90 FR 898) is still a proposal, not law. The article says the Unified Agenda lists that rulemaking as a long-term action with final action projected for July 2027, and that the date is a projection, not a deadline. It also says the Security Rule in force today still requires an accurate and thorough risk analysis. RiskReady is built for the rule practices have to follow now.

[Kaivo Health: HIPAA Security Rule update 2026 status](https://kaivohealth.com/blog/hipaa-security-rule-update-2026-status-risk-analysis/)

Investors have already funded AI compliance products in adjacent regulated work:

- Delve announced a $32 million Series A on July 22, 2025, led by Insight Partners, and stated a $300 million valuation. The post describes Delve as AI agents for compliance work. A Y Combinator company page for Delve was not available when this was checked (HTTP 404), so this README does not describe Delve as a YC company. [Delve Series A post](https://delve.co/blog/series-a)
- AlleyWatch’s December 2026 interview with Narrative cofounder and COO Jeff Silver reports a Series A of approximately $25 million, led by Threshold Ventures with Slow Ventures, Blank Ventures, and others, and total funding of $30 million. Narrative’s product, as described there, captures how a bank or fintech applies its own compliance judgment. The same article says insurers and healthcare are later markets, not the current one. [AlleyWatch on Narrative](https://www.alleywatch.com/2026/12/narrative-ai-risk-bank-compliance-automaton-fintech-platform-jeff-silver/)
- REMATIQ announced a $23 million Series A on December 10, 2026, co-led by Acton Capital and Karma Ventures, with Project A, Amino Collective, and HelloWorld. The company describes itself as an AI-native product compliance platform for life sciences. [REMATIQ Series A](https://rematiq.com/articles/rematiq-raises-23m-series-a)

Developer attention on security tools was visible on GitHub the day this was written, December 17, 2026:

- [BitterSecurity/Decepticon](https://github.com/BitterSecurity/Decepticon), described on GitHub as an autonomous red-team agent, appeared on [GitHub’s trending list for the week](https://github.com/trending?since=weekly). That page showed 19,079 stars and 7,756 stars that week.
- [aquasecurity/trivy](https://github.com/aquasecurity/trivy), a scanner for vulnerabilities, misconfigurations, secrets, and SBOMs, appeared on [GitHub’s trending list for that day](https://github.com/trending). That page showed 40,788 stars and 366 stars that day. It was not in the weekly top list retrieved the same day.

Those repositories are not HIPAA products, and star counts are not a market size. They are evidence that security tooling is drawing attention while funded companies are applying AI to compliance workflows in finance and life sciences. A desk for the risk-analysis duty at a small practice is a narrower buyer — an office manager, not a bank compliance team — in a category where both the obligation and the capital are already visible.

## How to run

No install and no build. Open `index.html` in a browser, or serve the folder and open the same file.

The sample desk is `app/index.html`. From the site, use **Open the sample practice**.

If GitHub Pages is enabled for this repository from the `main` branch root, the same files are at:

- https://shelly6243346.github.io/riskready/
- https://shelly6243346.github.io/riskready/app/

Paths are relative, so the site works from a subpath and from the file system. Waitlist entries are stored in this browser under `riskready.waitlist.v1`. The desk is stored under `riskready.app.v1`. **Restore sample data** in the app puts the fictional Willow Creek office back. Nothing is uploaded.

The practice, staff, and vendors in the sample (including LumenChart, RecallPath, Northline Claims, Lockbox Backup, SiteNest, Nightbell, Cascade Shred, and BrightSensor) are fictional. “Simulated” suggestions are fixed templates, not a live model.

Fraunces (Copyright 2018 The Fraunces Project Authors) and Source Sans 3 (Copyright 2010–2024 Adobe) are bundled under the SIL Open Font License. See `fonts/OFL-Fraunces.txt` and `fonts/OFL-SourceSans3.txt`.

## Next steps

- Keep a person in the loop if a live model ever replaces the templates. That needs a decision about what text may leave the browser, and a business associate agreement before any patient-adjacent text is sent. This demo sends nothing.
- Put accounts and retention on a real host. HHS guidance requires the analysis to be documented and kept current as the practice changes. It does not set a single calendar. Counsel should confirm how this practice stores the packet.
- Have healthcare counsel review the interview against the practice’s systems and state law before anyone treats the scores as their analysis.
- Do not describe the priority score as a compliance grade. It is a way to order open work.

## Screenshots

Landing page:

![RiskReady landing page](docs/landing.png)

Sample practice dashboard (fictional Willow Creek Family Dental):

![RiskReady sample dashboard](docs/dashboard.png)

## Disclaimer

RiskReady is not legal advice and is not a law firm. It does not determine whether a practice meets HIPAA, the Security Rule, state law, or a payer’s contract. Using this demo, the ONC SRA Tool, or both does not by itself prove compliance. The sample practice is fictional. Do not enter patient names, dates of birth, clinical notes, images, or record numbers.
