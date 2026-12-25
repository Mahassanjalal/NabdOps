# Brand naming: from NabdOps to Signeva

## Why the name changed

"NabdOps" (نبض = pulse) sits in a crowded name family and clashes with an existing product:

- **nábd Ops** by Raptors Technology (Cairo and Riyadh) is an operations suite for professional-services firms with staffing, approvals, projects and reporting. Its site lists the product as in development.
- **Nabd** alone is used by several software products, including Nabd Arabic news, Nabd CX, Nabd Business, Nabd Analytics and NABD System (help desk).

That collision is too close for a delivery-intelligence product. Other Arabic names that fit the product idea are also taken by software firms. Examples checked: Wazn (procurement, logistics), Nahj (project tracking, AI agents), Tibyan (law practice), Marqab (business software), Watham/Wuduh, Thabat (project portfolio), Jalwa (ERP), Majra (SAP and clinic AI), Mishkat (IT), Raseen (AI, GRC), Raqm (HR, ERP), Rasm (compliance), Khatt (email), Nabaha (voice AI), Lamha (finance), Ishraff (project monitoring), Burhan (legal AI), Mirzam (Arabic data AI).

## Competitive landscape

Direct competitors are engineering and delivery intelligence platforms. Indirect competitors are work-management suites and resource-planning tools.

| Competitor | Country | Focus | Overlap |
| --- | --- | --- | --- |
| Jellyfish | US | Engineering intelligence, investment allocation, delivery forecasts, assistant | High |
| Allstacks | US | Software engineering intelligence, delivery forecasting, initiative risk | High |
| LinearB | US / Israel | Engineering metrics, workflow automation, delivery and capacity planning | High |
| DX (Atlassian) | US | Developer experience and engineering intelligence | Medium |
| Swarmia | Sweden / US | Engineering intelligence, surveys, AI cost | Medium |
| Waydev, Plandek, Faros AI, Sleuth, Typo, Zest | Global | Engineering analytics, DORA, data platforms | Medium |
| Tempo / Tempo Loop | US | Jira portfolio, capacity and cross-tool planning | High |
| Jira Align (Atlassian) | Global | Enterprise portfolio and scaled agile planning | Medium |
| NUSK | Gulf | Arabic/English PMO, status reports, Jira and Primavera imports | High (regional) |
| monday.com, Asana, ClickUp, Wrike, Smartsheet | US / Israel | Work and portfolio management, resource planning, reporting | Medium |
| Linear, Shortcut, GitHub / GitLab | US | Issue tracking and development platforms | Integration sources |
| Planview | US | Enterprise portfolio and resource management | Medium |
| Float, Runn, Paroo (niche tools) | US / New Zealand | Resource and capacity planning, leave, holidays | Medium |

What is still open: a light, bilingual English/Arabic delivery-intelligence layer that combines multi-source portfolio risk, capacity that respects local leave and holidays, evidence-cited AI, executive reports and governed actions at a mid-market price. Jellyfish and Allstacks do parts of this; NUSK is close in the Gulf; Float and Runn cover capacity only.

## The chosen name: Signeva

**Signeva** comes from **signal** and **evidence**. It names the two things the product gives a leader:

1. An early signal before a delivery slips.
2. Evidence behind every score, cited answer and report.

Why it fits:

- Short and easy to say in English and Arabic (سيجنيفا).
- No existing delivery, project, or engineering-intelligence provider uses it. A web search found only a small Austrian fragrance sole trader named Signeva and companies with similar but distinct names (Signova for legal documents, Esigniva for e-signatures, Signova AI).
- Works as a standalone brand, with a sidebar wordmark and Latin lettering like Jellyfish, Swarmia, LinearB and Faros.
- Can grow beyond "Ops": the brand does not lock the product to a single module.

## What was renamed

- UI brand, page titles, i18n strings (English and Arabic), PDF and CSV file names, email sender and subjects, API title, assistant prompt text, web component selectors and browser storage keys.
- Packages: `signeva` (root), `@signeva/api`, `@signeva/web`, `@signeva/shared`. Angular project name: `signeva-web`.
- Documentation, README, `.env.example` (database user/name examples, email sender).
- GitHub repository name and local remote URL.

## Open checks before launch

- Register the trademark in the target markets (for example Saudi Arabia, UAE, and other Gulf states) and check WIPO and national registries.
- Check domain availability for `signeva.com`, `signeva.ai`, `signeva.sa` and close variants. Search results show no active Signeva product in this space, but domain ownership was not checked.
- Existing screenshots in `screenshots/` show the old NabdOps name. New captures are needed.
