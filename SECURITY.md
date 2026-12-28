# Security

## Reporting a problem

Please do not open a public issue. Use [private vulnerability reporting](https://github.com/Jonas480185/atlas/security/advisories/new) and say which file or page is affected, how to reproduce it and what it allows. If that form is not available, open an issue without details and ask for a private channel. Fixes go to `main`.

## What there is to attack

Atlas is a static page. It has no server of its own, no accounts, no forms that send anything, no API keys and no analytics. It sets no cookies and stores nothing in the browser. Everything it loads comes from the address it was opened from.

- **Content Security Policy.** The build adds a policy that allows only the page's own scripts, styles, fonts and data, blocks inline scripts and `eval`, and blocks form targets. A test guards the policy.
- **Typed commands** are matched against a fixed grammar and never run as code. React escapes all text, and the source uses no raw HTML.
- **Dependencies.** Five runtime packages, locked with checksums. Every pull request runs `npm audit` and fails on high findings. Dependabot proposes updates monthly.
- **Automation.** Workflow actions are pinned to commits, tokens are read-only, and install scripts are off. Only the publishing job may write, and only to GitHub Pages.

## Limits

GitHub Pages does not allow custom response headers, and a policy in the page cannot stop other sites from framing it. Atlas has no login or action worth hijacking this way. If you host it elsewhere, also send `Content-Security-Policy: frame-ancestors 'none'` and `X-Content-Type-Options: nosniff`.

The Python scripts in `pipeline/` download files from public sources and are only needed to rebuild the data. Run them in an environment you do not mind losing.
