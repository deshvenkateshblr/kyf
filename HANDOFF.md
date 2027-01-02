# Handoff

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
