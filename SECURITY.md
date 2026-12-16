# Security Policy

## Supported Versions

Security fixes are shipped on the latest released minor version line. Older minor lines do not receive backports.

| Version | Supported |
| --- | --- |
| Latest minor release (see [Releases](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)) | Yes |
| Earlier releases | No |

## Reporting a Vulnerability

**Do not open a public GitHub Issue for security vulnerabilities.**

Use GitHub Private Vulnerability Reporting to contact the maintainers directly:

- https://github.com/GD4AI/obsidian-llm-wiki/security/advisories/new

If you cannot access Private Vulnerability Reporting, reach the GD4AI organization maintainers (`@green-dalii` or `@DocTpoint`) through the private contact channels listed on their profiles.

Please include:

- A description of the vulnerability and its impact (for example, credential exposure, arbitrary file write, SSRF, archive traversal, or unsafe HTML/DOM handling).
- Clear reproduction steps or a minimal proof of concept.
- Plugin version, Obsidian version, operating system, and relevant provider/backend settings (with all API keys and tokens redacted).

## Response Timeline

- **Initial acknowledgement:** within 3 business days.
- **Triage and severity assessment:** within 7 business days.
- **Fix and coordinated disclosure:** depends on severity and complexity; we will keep you updated in the private advisory thread before publishing any details.

## Scope Notes

- API keys, OAuth tokens, and AWS/MinerU credentials belong in Obsidian SecretStorage or local `data.json` only and must never be logged or committed.
- Reports affecting third-party LLM providers or Obsidian core itself should be directed to the respective upstream vendor, though we welcome reports on how this plugin interacts with them safely.
