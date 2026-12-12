# Call Sheet

A small call sheet app for a film shoot. Plain HTML, CSS and JavaScript. No build step, no sign-in.

## What it does
- Shoot date, location and general call time, plus optional title, contact and notes
- Scenes and cast: add, edit, remove, always shown in time order
- Paste a plain-text scene list (rule-based parser, not an AI model)
- Share link that carries the whole sheet, copy as text for WhatsApp, and print / save as PDF
- Open the location in Google Maps, tap the contact number to call
- Sample data button to try it quickly
- Saves in the browser (localStorage)

## Run
Open `index.html`. Run tests with `npm test` (Node 18 or newer).

## Files
- `logic.js` - time formatting, sorting, parsing, share links (tested)
- `app.js` - forms, storage, drawing the page
- `tests/logic.test.js` - unit tests

## Limits and next steps
- A share link is a snapshot. Changes need a new link. Next: a small backend so one link stays current.
- One shoot day at a time. Next: multiple days.
- Cast are not linked to scenes. Next: show who is in each scene.
- Times do not handle shoots that run past midnight.
