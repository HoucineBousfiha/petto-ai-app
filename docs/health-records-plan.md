# Health Records & vet documents: implementation plan

Scope change (owner, 2026-10-08): health-record uploads were out of scope for v1. They are now
in, for the **first-time add-pet flow** (`src/app/pet/new.tsx`, both tabs) and a real
**Health Records** screen. `AddPetSheet` (second and later pets), Home, History, Assistant and
Profile are untouched.

## What the code says (differences from the brief)

- "Health Records / coming soon" is not a screen: it is a disabled row in `MenuSheet`. The new
  screen is `src/app/health-records.tsx`, opened from that row (no new tab).
- Two add-pet flows exist: `/pet/new` (first pet; Home redirects there) and `AddPetSheet`
  (later pets). Only `/pet/new` gets documents. `PetProfileReview` is shared, so changes to it
  are opt-in props.
- The suggestions endpoint is **not** the only way plans go live today: a described pet (and a
  form pet with routine answers) gets its AI routine written straight into `care_plans` by
  `generate-routine`; form pets without routine answers get rule-based `default` plans in
  `POST /api/pets`. That routine behaviour is kept as is. Everything **new** (document
  reminders) goes only through `care_suggestions` → `POST /api/care/suggestions`.
- Form pets already get an AI routine (Haiku), with the rules as a fallback, so the
  routine split is narrower than the brief says. The split that does exist is in the
  **profile**: form answers never went near the AI. The shared intake job closes that.
- The assistant chat is built and runs on Sonnet 5.5. It is not touched.
- `POST /api/care/suggestions` starts every accepted plan **today** and dismisses all other
  pending suggestions. That is wrong for a vaccine due in March. Fix: suggestions gain an
  optional `start_date`, and accepting no longer dismisses `document` suggestions.
- There is no server-side Sentry. A tiny fetch-based reporter is added (no dependency); it sends
  ids, statuses and error codes only.
- There is no shared ownership helper; ownership is checked inline in each route. A shared
  helper is added and used by every new route.
- Deleting a pet or an account never deletes the pet's photo in ImageKit (an existing gap, not
  fixed here). Document files are deleted.
- `parse-pet-description` logs the owner's description and the AI result. New code logs ids and
  statuses only.

## Model

`DOCUMENT_MODEL_ID = "claude-sonnet-5-5"` in `src/server/ai/client.ts`, effort `high`
(adaptive thinking is on by default on Sonnet 5.5; `disabled` is a 400). The JSON shape is in
the prompt and the answer is validated by our own Zod schema (`documentReadingSchema`); invalid
output marks the document unreadable. API structured outputs were tried first and refused
("compiled grammar is too large") for this schema.
No server-side fallback to another model: a declined document is "couldn't read this one". The
description parser stays on Haiku 4.5 (`MODEL_ID`) unchanged.

## Flow

```
/pet/new  ── pick files ──▶ POST /api/pet-documents (intent) ─▶ ImageKit (private, signed upload)
                           POST /api/pet-documents/:id/complete (server checks the file)
Continue  ──▶ POST /api/pets/intake ─▶ event pet/intake.submitted
                 pet-intake ─ invoke ─▶ read-pet-documents (one step per document)
                            ─ parse description (Haiku) or take typed form fields
                            ─ merge (pure code, conflict rules)
                            ─ invoke ─▶ propose-document-reminders (pure code)
                            ─ save proposal (status ready)
/pet/review polls GET /api/pets/intake/:id → Profile / Health record / Reminders
Confirm ──▶ POST /api/pets {intake: {id, healthItems, reminderKeys}} ─▶ pet/created
                 pet-created ─ send ─▶ pet/intake.confirmed ─▶ apply-pet-intake
                    (links documents, writes confirmed health entries,
                     writes reminder proposals as pending care_suggestions)
review accepts the chosen ones through POST /api/care/suggestions, then /pet/done as today
```

## New tables (migration 0016)

- `pet_intakes`: one per Continue: user, source, input, status, proposal, confirmation,
  usage (tokens + cost), pet once confirmed.
- `pet_documents`: file reference, kind, size, status, extraction (validated JSON), user, pet,
  intake.
- `pet_health_entries`: kind, data, source document, origin (document/owner), confidence,
  needs-review, confirmed-at, linked care plan; unique `(intake_id, item_key)`.
- `document_reading_usage`: documents read per user per day (the daily cap).
- `care_suggestions` + `start_date`, `source_key` (unique), `health_entry_id`.

## New events / functions

| Event | Function |
|---|---|
| `pet/intake.submitted` | `pet-intake` |
| `pet/documents.uploaded` | `read-pet-documents` (also invoked by `pet-intake`) |
| `pet/reminders.propose` | `propose-document-reminders` (also invoked by `pet-intake`) |
| `pet/intake.confirmed` | `apply-pet-intake` (sent by `pet-created`) |
| `pet/document.removed` | `remove-pet-document` |
| `pet/documents.cleanup` | `cleanup-pet-documents` (invoked by `pet-deleted`, `pets-bulk-deleted`, `delete-clerk-user`) |
| cron `0 3 * * *` | `cleanup-orphan-documents` |

## Files

Server: `src/server/health/{types,dates,merge,reminders,files,caps,ownership…}.ts`,
`src/server/ai/read-document.ts`, `src/server/inngest/health-functions.ts`,
`src/server/imagekit.ts` (signed URLs, file details), `src/server/report-error.ts`.
Routes: `api/pet-documents(+/[id], /[id]/complete, /[id]/url)`, `api/pets/intake(+/[id])`,
`api/pets/[id]/health(+/[entryId], /[entryId]/reminder)`; `api/pets` and
`api/care/suggestions` extended.
App: `components/health/*` (upload area, document tile, viewer, intake review sections,
entry sheet), `hooks/use-pet-documents.ts`, `hooks/use-pet-intake.ts`,
`hooks/use-health-records.ts`, `app/health-records.tsx`; `pet/new.tsx`, `pet/review.tsx`,
`pet/routine-setup.tsx`, `pet/done.tsx`, `PetProfileReview.tsx`, `MenuSheet.tsx`, i18n ×3.
New Expo modules: `expo-document-picker` (PDFs), `expo-image-manipulator` (shrink photos on
the device). Development build needed.
Tests: `node:test` through `tsx` (`npm test`), pure logic only.

## Limits (defaults)

5 documents per pet · 10 MB per file · JPEG/PNG/HEIC/WebP/PDF · PDFs up to 20 pages ·
20 documents read per owner per day.
