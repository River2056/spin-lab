# Spin Lab — Practice Drills

Four local Canvas drills and an open-ended practice board. The game opens in Finish It; use Modes beside the field or in the pause menu to switch.

- Finish It: Spin into a prepared pocket. The first lock ends the attempt; only a full T-Spin Double passes.
- Build It: Place the O to complete the pocket setup, then use the queued T. A full T-Spin Double passes; using both pieces without one fails. Hold is disabled for this fixed queue. Next pocket switches between the original and mirror. Show hint pauses play and reveals the area, then the suggested O placement, then a step-through rotation demo on a separate board. Retry restores the same pocket, pieces and timing and clears hints.
- Find It: Read one of two busier stacks with no solution cues. Finish with a full T-Spin Double or exhaust the queue. After the attempt, the first placement's landed coordinates are shown separately from the spin result (one-based column and row from the top-left). Retry keeps the stack; Next stack changes it.
- Keep the Well Open: Use all three pieces. The rightmost column must still be open to the floor after the last lock, and no placement may bury a new cell, even if a clear later removes the covering row. The result names the earliest offending placement; no feedback is shown mid-attempt.
- Empty Board: Play a seeded 7-bag with Hold and a next-piece preview. A full T-Spin Double adds one to the counter and leaves the rest of your stack intact. The other counters are cells newly buried over the run and peak occupied stack height measured before line clears. A blocked spawn ends the run. Retry Queue starts empty with the same seed; New Queue starts empty with a different order. Both clear active metrics and keep the previous run's summary on screen.

Reduced motion follows your OS preference by default. Use the Reduced motion button below Controls to override it for the current page. It freezes the aurora and removes the Double ripple while keeping the result text, ghost and board.

## Run (Node 22.12+)

    cd /home/river2056/projects/spin-lab
    npm ci
    npm run dev -- --port 5173 --strictPort

Open http://127.0.0.1:5173. For the production build and its local preview:

    npm test
    npm run build
    npm run preview -- --port 4173 --strictPort

While the preview runs, use `npm run test:browser` in another terminal. It requires Playwright Chromium; `CHROMIUM_PATH` can point to an existing Chromium executable, and `SPIN_LAB_URL` can override the preview URL. If an install is needed, use `PLAYWRIGHT_BROWSERS_PATH="$PWD/.playwright" npx playwright install chromium` and set the same environment variable for the browser check.

## Controls

Keyboard: Left / Right move; Down soft drops; Space hard drops; Z / Up rotate CCW / CW; C holds in Finish It and Empty Board; R retries; Esc pauses/resumes. In menus, Up / Down moves selection and Enter activates. Tab or click to focus the playfield if needed.

Standard-mapped controller: press a button to expose it. D-pad left/right moves, down/up soft/hard drops, west/south rotates CCW/CW, RB/R1 holds in Finish It and Empty Board. Menu/Options pauses; D-pad up/down and south navigate the pause menu, mode chooser and hints. The pause menu also offers retry, next fixture, or a new queue where applicable. Physical controller behavior has not been verified.

## Finish It reproduction trace (spoiler)

From spawn, tap Left, tap Up, hold Down until the right-facing T rests on the stack, release Down, tap Up, then Space. The third ordered SRS candidate moves the pivot one cell right and one down. It clears visible rows 19 and 20 (human numbering). The test asserts zero-based rows 18 and 19. The scoring layer evaluates the actual lock event, not the input sequence.

The drill uses its own deterministic 60 Hz tick and timing constants. Spawn and timing parity with standard Tetris Effect: Connected remain unverified.
