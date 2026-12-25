# New Year countdown

`countdown.html` is an overlay for OBS's browser source. It counts down to midnight,
1 January 2027, one region after another from UTC+14 to UTC-12, and then shows
"Welcome to 2027!". About 65 s before a midnight it plays that region's animation,
if the page lists one. The clock of the computer must be right; its time zone does
not matter.

## Kept elsewhere

- The copy OBS uses. A change here reaches the show only when that copy is replaced.
- The animations and `lottie.min.js`, which the page loads from `../lottie/`.
- The page's licensed fonts (`assets/fonts/`, named in `assets/fonts.css`). Without
  them the text is drawn in a default font.

## Lists in the page

- `CITY_OFFSETS`: the regions and their city text.
- `CITY_HOSTS`: the animation file for each region that has one.
- `PLACEHOLDER_HOSTS`: stand-ins for testing, used only with `countdown.html?placeholders=1`.
  OBS must load the page without that option.

## Checks

Node 26 (its time zone database must be 2026e or newer) and Playwright:

    npm install
    npx playwright install chromium
    npm test

`PLAYWRIGHT=<folder of an installed playwright-core>` and `CHROMIUM=<browser program>`
use what is already on the computer instead. The tests use made-up animations and a
stand-in for lottie; `LOTTIE_LIB=<path to lottie.min.js>` runs them with the real library.

The city check needs no browser: `node --test test/cities.test.mjs`.

## New animations

The new files go next to the present ones, under new names. To go back, use the
earlier page.

1. **Folder:** copy the new files into the animation folder (`lottie/`, beside the
   page's folder). Keep the old files and `lottie.min.js` there.
2. **List:** in `countdown.html`, change the file names in `CITY_HOSTS`. A region that
   gets its first animation needs a new line there; remove its line, if any, from
   `PLACEHOLDER_HOSTS`.
3. **Command:**

        npm run check-animations -- <animation folder>

It prints one line for each of the twelve planned countdowns:

| Line | Meaning |
| --- | --- |
| `ok` | The file is there, loads, and its digits reach zero 65 s after its start (±0.2 s). |
| `FAIL` | Missing, does not load, zero at the wrong time, or the same file as another region's. |
| `LOOK` | The zero time cannot be read from the file. Pictures from just before and after 65 s are saved; a person looks at them. Before 65 s they must not yet show zero, after it they must. |
| `no animation` | The page lists no file for this countdown. Not a failure. |

Files in the folder that the list does not name are printed as `unused`. The exit code
is 0 when all is well, 1 after a `FAIL` and 2 when something needs a look.

The zero time is read from the digit layers: one layer per number, named
`...digit7...`, one second apart, in the main composition. Zero is one second after
the `1` appears, or where a lone `0` starts. Files built differently get `LOOK`.
The check reads only the file; it does not compare the drawn picture.

The page shows an animation until about 79 s after its start; anything later is cut off.
