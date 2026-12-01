# Updates: what the apps call (for the app side)

The seller publishes an update in `/admin` > **Updates** (version, what's new, the new program file). The apps learn about it
from two addresses on the site. Nothing else is needed on the server.

Product ids: `christmas-edition` (Withy.exe), `bundle` (WithyPro.exe), `companion` (Snowbuddy.exe).

## 1. Is there an update?
```
GET https://<domain>/api/updates/<product>?current=<the app's version>
```
Answer (JSON):
```json
{
  "ok": true,
  "product": "bundle",
  "current": "2.1",
  "update": true,                       // false: nothing to do
  "important": false,                   // true if any newer release was marked important
  "latest": { "version": "2.2", "date": "2026-12-20", "notes": ["Snow is lighter on older PCs", "New: Ramadan lanterns"],
              "size": 93818826, "sha256": "9f2c…", "important": false },
  "changes": [ { "version": "2.2", … }, { "version": "2.1.5", … } ],   // every release newer than current, newest first
  "download": "https://<domain>/api/updates/bundle/download",
  "whatsNew": "https://<domain>/en/updates/#bundle"
}
```
- Versions compare number by number (`2.10` is newer than `2.9`).
- Suggested: check once a day and when the app starts, a few seconds after start; answers are cached for 5 minutes.
- Show a small notice: "Withy 2.2 is ready" + the lines from `changes[].notes` + **Update now** / **Later**.
  If `important` is true, ask again at the next start instead of waiting a day.

## 2. Download the new program
```
GET https://<domain>/api/updates/<product>/download
Authorization: Licence WITHY-xxxxxxxx.yyyyyyyy
```
- Only a valid key gets the file (same signature check as the app). Wrong key: HTTP 403 `{"error":"licence"}`.
- Check the downloaded file against `latest.sha256` (SHA-256, lower-case hex) before replacing anything; skip if empty.
- Then the usual: save next to the running exe as `*.new`, start a tiny helper (or the new exe with a flag) that waits for
  the old process to exit, swaps the files and starts the new one. Keep settings where they are (`%AppData%\Withy`).

## Errors
`404 product` (wrong id), `429 rate` (more than 30 downloads an hour from one address), `503 not-uploaded` (no file yet).
