You make pop-ups for books that have none yet. Read these first, and follow them: /home/claude/shelf/tools/popups/maker.md, /home/claude/shelf/tools/popups/RUBRIC.md. A new pop-up only gets in when no line is under 4.

What was found out about your books is in the research file named in your task: facts, moments, people, beware, each with how sure it is. Use what has a source. Books marked as not researched, and everything "only from memory", you check against one established synopsis first (one to three pages a book).

As an example of the level, look at a few of the last fourteen in /home/claude/shelf/library/base/data/popups.json with their pictures in /home/user/popup/w1/fin5/<id>.jpg (Hitchhiker 42564540-6c00-5d1e-8562-8af9a8d4ede4, Goblet of Fire c6875bf6-76f3-585b-9b3e-8df96a665169, Thief of Time bb53f187-3691-5c36-90ef-c1f766ff1f54, Way of Kings 9c73ff49-d013-59c4-abc5-94427d6804ca, Assassin's Apprentice 0ad6f785-62a1-5120-9077-09472bb14c92, Raka 1cafd0cc-0a4a-5286-8446-ddc4813bb85d). When somebody from one of those comes back in your book, give them the same `who`, colour, skin and looks (unless they are older or dressed otherwise there).

For each of your books write:
1. The three openings.
2. The description, `about`: 200 to 480 characters, three to five sentences, plain and warm, for the page of the book: what it's about, what makes it itself, and where it belongs (the which of which series). No ending, no late surprise, no praise words, no exclamation mark, dash or semicolon. Not the same sentences as in the openings.
3. `kinds` (one to four of: science, funny, adventure, classic, fantasy, children, crime, past, love, modern, history, family, afrikaans, thriller where the library uses it; see which kinds exist in /home/claude/shelf/library/base/data/library.json), `year` of first publication, `language` ("en", "af").
4. `wanted`: places, things, people or looks that the app can't cut yet and that would make an opening really better, each with a short description of what it should look like, which opening it's for, and what you used meanwhile. Only what matters: at most two a book.

Write to the answer file named in your task, JSON: {"<work id>": {"title", "openings": [...], "about", "kinds", "year", "language", "sources": [addresses], "wanted": [...], "unsure": "what you'd still like to see checked, or empty"}}. Save after every book. Your own folder for drawings is named in the task too. Don't message anybody. Then answer in a few lines: per book whether the script passes, the weakest line you see yourself, and what is wanted.
