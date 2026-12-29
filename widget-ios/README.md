# iPhone widget

The Marquee word clock as a widget for the Claude app on iPhone and iPad (iOS 26.4 or later).
It is live at https://claude.ai/artifact/CoEppva3euHEFUNWYgPrmf.

- `widget.js` is the whole widget: the letters (`GRID`, `WORDS`), the colors (`THEMES`), then the layout.
- `widget.json` and `look.json` describe it for the widget checker.

`GRID`, `WORDS` and the time rules are a copy of `render-core/src/clock/core`, because a widget is one file
with no imports. Change both together. There are no minute dots, on purpose: see the comment over `board()`.

Clear and tinted Home Screens throw all colors away and keep only opacity. So the unlit letters are faint by `opacity`
(`dim` in `THEMES`), never by a gray or see-through color. The widget needs no setting for this, and all themes look the same there.

To change it, use Claude's `iphone-widget-builder` skill. Its other output (pictures, `preview.json`, `start.js`) is not kept here.
