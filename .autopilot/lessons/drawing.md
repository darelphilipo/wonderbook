# Lessons: Drawing

Read this before you change the Notebook drawing page, strokes, stamps or Fill. It is part of `AGENTS.md`.

- Drawings are painted again from the saved strokes each time, Fill included. Any change to how a stroke or stamp is drawn can open a closed shape and make Fill spill over an old drawing. So old items keep their old look, a new look is marked with a new optional field on new items, and a test compares an old saved page pixel by pixel.
- Drawing with a finger: a move may only paint the small box around the newest piece, never the whole line again, so a long scribble is as quick at the end as at the start (measure 400 moves with the CPU slowed 6 times). Only the finger that started the line can add to it or end it. Test with a second finger down and with a lift that never comes. Code is in `notebookLiveInk.ts`.
