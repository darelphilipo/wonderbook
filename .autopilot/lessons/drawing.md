# Lessons: Drawing

Read this before you change the Notebook drawing page, strokes, stamps or Fill. It is part of `AGENTS.md`.

- Drawings are painted again from the saved strokes each time, Fill included. Any change to how a stroke or stamp is drawn can open a closed shape and make Fill spill over an old drawing. So old items keep their old look, a new look is marked with a new optional field on new items, and a test compares an old saved page pixel by pixel.
- Drawing with a finger: a move may only paint the small box around the newest piece, never the whole line again, so a long scribble is as quick at the end as at the start (measure 400 moves with the CPU slowed 6 times). Only the finger that started the line can add to it or end it. Test with a second finger down and with a lift that never comes. Code is in `notebookLiveInk.ts`.
- A color, paper or size button is tested by the dot inside it, not only by the button. The phone color dots were 4px wide lines for a night (T-NEW25b): the button was 56px, so every size test passed, but its `display: grid` was gone and a `span` has no width without it.
- What looks like paper is exactly what can be drawn on. The canvas keeps the shape the drawing was started in, so after a turn it can be smaller than its box: the paper color and border then belong to the canvas (`.notebook__stage--shaped`), never to the box around it. On a real tablet a strip of plain paper under a turned drawing took no ink, and lines stopped at an edge nobody could see, while the test only checked the shape.
