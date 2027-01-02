# Handoff

## 1.45.0: Litmus archive and status
- Advisor: Archive and Restore on shared calls. It is an attribute (`archived`); only active calls are shared.
- Investor: My status on each call (New, Watching, Testing, Skipped, Archived), kept in their own file. Another person's marks are never taken from a shared file.
- Proposed, not built: Act by date, Buy up to price, Conviction.

## 1.44.1: short links switched on
- `SHARE_URL` points to https://litmus-share.deshvenkatesh.workers.dev. Not yet verified against the live worker: Copy message on the advisor page, then open the link.

## 1.44.0: Litmus short links and instructions
- Copy message and Send file now carry instructions. Opening a Litmus link shows Add and Skip.
- Short links need the `litmus-share` worker: deploy it (`cloudflare-worker/README.md`), then set `SHARE_URL` in `js/kyf-litmus-share.js`. Until then the message still carries the long code.
- To test on iPhone after that: Copy message, tap the link, Paste calls in the home screen app, and Send file (does WhatsApp keep the text?).

## 1.43.0: Litmus copy and paste
- The advisor page has Copy message; the Litmus page has Paste calls (with a box to paste into if the phone does not allow reading the clipboard). File route unchanged.
- The message carries all calls on the advisor page, so it grows over time. Copying fixes those calls, as saving does.
- To test on iPhone: WhatsApp copy, then Paste calls, in Safari and the home screen app.

## 1.42.2: no registration number in Litmus
- The SEBI number field is gone, because it cannot be verified. Numbers in older files are dropped. Every advisor's calls carry the education-only disclaimer.

## 1.42.1: Litmus disclaimer
- An advisor with no SEBI registration number gets an education-only disclaimer, on the advisor page and above their calls on the Litmus page. The number is not verified.

## 1.42.0: Litmus, first round trip
- New, not linked from the menu yet: `litmus-advisor.html` (make calls, save or send a `.litmus` call file) and `litmus.html` (Add calls, list by advisor, Save and Open your own file).
- Separate from the rest of KYF: own files (`litmus-calls`, `litmus-book`), own `litmus_` browser keys, its own Start over. KYF's Start over leaves it alone.
- A saved call can be revised or withdrawn, not edited. On iPhone Safari a call is treated as saved even if the download prompt is declined.
- Left to do: test on iPhone (save, send on WhatsApp, Save to Files, Add calls; Safari and home screen app). Then committing units, dashboard and benchmarks. Plan is in the claude.ai project.

## 1.41.2: shared vault 2.4.1
- The name box position now comes from the shared vault; KYF's own override is gone.

## 1.41.1: large text on iPhone
- Home page no longer runs off the side on narrow layouts. The menu scrolls and lists Start over.
- The name box sits at the top of the screen (moved into the shared vault in 1.41.2).
- Left to do: check on the iPhone with large text.

## 1.41.0: Save and Open on the shared vault (2.4.0)
- `js/vivid-vault.js` is now a copy from `common` (`common.lock.json` records it).
- First Save asks for a name. It is forgotten when nothing of the person's is left in the browser.
- Open asks before replacing data, and refuses files from other apps.
- "Start over" in the footer clears KYF's own browser data and nothing else.
- Phones now show Open in the top bar.
- The portfolio page's own spare Save and Open code is gone.

## Left to do
- Test Save then Open on iPhone Safari, the iPhone home screen app, Android Chrome and a computer.
- `vault.md` and `docs/vault.md` still describe the older engine.
