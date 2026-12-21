# Local review and test drafting

Run from the Nupitals repository with Node 22 or newer, Git, LM Studio and the downloaded google/gemma-4-e4b model. If Terminal cannot find Node, replace `node` in the examples with `/Applications/ChatGPT.app/Contents/Resources/node` on this Mac.

```sh
node scripts/local-ai.mjs review "Check the audience filter for edge cases" src/lib/wedding-rules.ts:260-338
node scripts/local-ai.mjs review "Review just the CSV grouping rules" src/lib/wedding-rules.ts:175-245
node scripts/local-ai.mjs tests "Draft tests for importing guests" src/lib/wedding-rules.ts:175-245
node scripts/local-ai.mjs qa "Check mobile invitation printing" src/components/InvitationCard.tsx
node scripts/local-ai.mjs docs "Explain guest RSVP choices" src/components/site/RsvpForm.tsx:75-200
```

The helper calls LM Studio on 127.0.0.1 port 1234 with no cloud fallback. When needed, it starts the loopback server and loads an instance called nupitals-local with 8,192 tokens of context, one concurrent prediction and a 30-minute idle timeout. Run one job at a time and keep each input under 14 KB. The server may stay open after the model unloads. To release the model immediately, run `lms unload nupitals-local`. To stop the shared local API when no other clients are using it, run `lms server stop`.

Only supply tracked project source paths and non-sensitive task instructions. Never pass secrets, production records, environment files or personal data. Commands may appear in local shell history. LM Studio may retain local logs. The helper has a basic credential check, which cannot identify every secret.

The command prints a short summary, a local token count and the path to a private Markdown report in the ignored .local-ai directory. Reports are untrusted drafts. Inspect specific findings, check code against the repository and run tests before accepting changes. The helper gives the model no execution, commit or deployment tools.

Local inference does not raise ChatGPT usage limits. Coordination, supplied context and reports read back into a hosted chat still consume that chat's budget.
