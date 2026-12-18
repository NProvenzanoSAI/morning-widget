# Morning brief job (runs weekdays, ready by 6:00 AM ET)

Build `brief.json` for Nicholas's iPhone widget and save it to the private repo
`NProvenzanoSAI/morning-widget`. Read-only on Gmail, Calendar and Slack: never send,
reply, label, react or mark anything read.

## 1. Calendar (Google Calendar, primary)
- `list_events` for today 00:00–23:59, `timeZone: America/New_York`, `orderBy: startTime`.
- Keep confirmed events the user hasn't declined. Drop working-location events.
- Each item: `start`, `end` as "9:00 AM" in ET, `title` (drop leading emoji).
- All-day events: `start: "All day"`.

## 2. Emails that need a reply (Gmail)
- `search_threads`: `in:inbox newer_than:3d -from:me -category:promotions -category:social (is:important OR is:starred OR is:unread)`, `view: THREAD_VIEW_SUMMARY`, up to 30.
- Keep a thread only when its newest message is NOT from the user, is from a person
  (not a no-reply, newsletter, notification or marketing sender), and asks the user
  something, needs a decision/signature/approval, or has a deadline. Open threads with
  `get_thread` when the preview isn't enough.
- Skip plain "thanks"/FYI replies and threads where someone else already handled it.
- Rank: deadlines today first, then direct questions, then the rest. Max 6.
- Each item: `from` (name, plus org if external), `subject` (short), `why` (≤ 8 words: what
  is needed), `url` (the thread's viewUrl).

## 3. Slack messages waiting on the user (user id U07RPJR763D)
- `slack_search_public_and_private` with `filters: to:<@U07RPJR763D> after:<3 days ago>`,
  `sort: timestamp`, and a second search for `<@U07RPJR763D>` mentions in channels.
- Keep a message only if it's from a person (no bots/apps) and the user has not replied in
  that DM/thread since (check with a `from:<@U07RPJR763D>` search in the same conversation
  or `slack_read_thread`). Skip "thanks", "ok", emoji-only and FYI messages.
- Max 6. Each item: `from`, `where` ("DM", "group DM" or "#channel"), `text` (≤ 10 words,
  paraphrased), `url` (permalink if available).

## 4. Write the file
JSON shape (see brief.json for an example):
```json
{"generated_at": "<ISO time, ET offset>", "date_label": "Monday, Dec 21",
 "calendar": [...], "emails": [...], "slack": [...]}
```
Save it with the GitHub contents API (get the current file's `sha` first; omit it if the
file doesn't exist yet):
```
gh api -X PUT repos/NProvenzanoSAI/morning-widget/contents/brief.json \
  -f message="Morning brief <date>" -f content="$(base64 -w0 brief.json)" -f sha=<sha>
```
If a source fails, still write the file with what worked, and add
`"errors": ["Slack unavailable"]`. Reply with one line: counts per section, or the error.
