# Spin Lab / SL-01 — Finish It

One local Canvas drill. Lock a full T-Spin Double to pass. The first lock ends the attempt; Retry restores the initial board, queue, Hold and timing. There is no time grade.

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

Keyboard: Left / Right move; Down soft drops; Space hard drops; Z / X rotate CCW / CW; C holds; R retries; Esc pauses. Tab or click to focus the playfield if needed.

Standard-mapped controller: press a button to expose it. D-pad left/right moves, down/up soft/hard drops, west/south rotates CCW/CW, RB/R1 holds. Menu/Options pauses; D-pad up/down and south select Resume or Retry, including after a result. Physical controller behavior has not been verified.

## Reproduction trace (spoiler)

From spawn, tap Left, tap X, hold Down until the right-facing T rests on the stack, release Down, tap X, then Space. The third ordered SRS candidate moves the pivot one cell right and one down. It clears visible rows 19 and 20 (human numbering). The test asserts zero-based rows 18 and 19. The scoring layer evaluates the actual lock event, not the input sequence.

The drill uses its own deterministic 60 Hz tick and timing constants. Spawn and timing parity with standard Tetris Effect: Connected remain unverified.
