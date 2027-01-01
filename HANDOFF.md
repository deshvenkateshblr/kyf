# Handoff

## 1.41.0: Save and Open on the shared vault (2.4.0)
- `js/vivid-vault.js` is now a copy from `common` (`common.lock.json` records it).
- First Save asks for a name. It is forgotten when nothing of the person's is left in the browser.
- Open asks before replacing data, and refuses files from other apps.
- The portfolio page's own spare Save and Open code is gone.

## Left to do
- Test Save then Open on iPhone Safari, the iPhone home screen app, Android Chrome and a computer.
- KYF has no "Start over" button, though a lesson in `data/kyf-curriculum.js` mentions "Wipe My Vault".
- `vault.md` and `docs/vault.md` still describe the older engine.
