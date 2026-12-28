# Project rules

- Language: identifiers, comments, commit messages and technical messages in English; everything the user reads (UI, docs for users) in German.
- Keep it simple: small hobby project, no enterprise structures (no extra layers, interfaces, DI, repository pattern, state or router libraries) unless there is a concrete need.
- Requirements: "Lastenheft Trainings-App (Web-App)" (claude.ai doc) and the earlier "Lastenheft Trainings-Tracker".
- Production data: Tom's real Google Sheet must never be touched during development. Develop and test only against a copy or the template.
- Public repository: never commit keys, web API URLs, CSV links or personal data.
- Only implement what is requested; propose extras and wait for approval.
- The log is append-only: neither app nor web API may delete or overwrite saved trainings. No delete function anywhere; corrections are made by hand in the sheet.

# Agents (.claude/agents)

- `coder` (Sonnet): implements agreed, clearly specified changes and runs the tests.
- `senior-developer` (Opus): hard bugs, design of larger features, data model and script changes, reviews of risky changes.
- `helper` (Haiku): simple mechanical work - searching, reading and summarizing files, bulk text replacements, running tests and summarizing.
- The main session plans with Tom, delegates, checks the results, commits and deploys. Small edits it does itself: delegating costs more than a quick direct change.

