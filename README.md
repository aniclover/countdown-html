# New Year countdown

`countdown.html` is an overlay for OBS's browser source. It counts down to midnight,
1 January 2027, one region after another from UTC+14 to UTC-12, and then shows
"Welcome to 2027!". About 65 s before a midnight it plays that region's animation,
if there is one. The clock of the computer must be right; its time zone does
not matter.

The page's folder has two folders beside it:

    countdown-html/   this repository: countdown.html
    countdown-au27-v2/   the twelve animations
    lottie/           lottie.min.js

In the browser source, tick "Local file" and choose `countdown.html`. With a `file:///`
address in the URL field the browser refuses to read the animations, and the page shows
text and digits only.

## Kept elsewhere

- The copy OBS uses. A change here reaches the show only when that copy is replaced.
- The animations and `lottie.min.js`. They are never committed.
- The page's licensed fonts (`assets/fonts/`, named in `assets/fonts.css`). Without
  them the text is drawn in a default font.

## Lists in the page

- `CITY_OFFSETS`: the regions and their city text.
- `CITY_HOSTS`: the twelve animation files, by region.

A listed file that is missing or does not load leaves that region's text and digits
running. Taking a file out of the folder is the way to switch one animation off.

## Stand-ins

Until the final files are there, last year's animations stand in under the new names.
This copies them from `lottie/` (which it does not change) and prints each md5:

    node tools/build-standins.mjs <lottie folder> [<new folder>]

Melbourne (`01_AEDT`) has no picture yet and gets a copy of the Japan and Korea one, so
on this folder the check reports one problem: 01 and 02 are the same file. To show only
text and digits for Melbourne, take `01_AEDT` out of the folder.

## Checks

Node 26 (its time zone database must be 2026e or newer) and Playwright:

    npm install
    npx playwright install chromium
    npm test

`PLAYWRIGHT=<folder of an installed playwright-core>` and `CHROMIUM=<browser program>`
use what is already on the computer instead. The tests use made-up animations and a
stand-in for lottie; `LOTTIE_LIB=<path to lottie.min.js>` runs them with the real library.

`ANIMATIONS=<countdown-au27-v2 folder> LOTTIE_LIB=<lottie.min.js>` runs the day-long test on
those files, through all twelve regions:

    node --test --test-name-pattern="left open for a day" test/page.test.mjs

The city check needs no browser: `node --test test/cities.test.mjs`.

## New animations

No code changes. `countdown-au27-v2/` here is the folder beside the page that OBS uses.
The check in step 3 is typed in a terminal opened in the `countdown-html/` folder. The first
time on a computer, install Node and run the first two commands under "Checks" there.

1. Copy `countdown-au27-v2/` to another place and keep that copy.
2. Delete the files in `countdown-au27-v2/` and put the new ones directly into it, not in a
   folder inside it. The names must be exactly the old ones. Leave out a file that has
   not arrived yet: its region shows text only. Add it before the region before it has
   ended; the page does not look for it a second time without a refresh.
3. Run the check:

        npm run check-animations -- <path to countdown-au27-v2>

   It takes the library from `lottie/` beside that folder; `--lottie <lottie.min.js>`
   names another one.
4. Read the end of what it prints. All is well when it says

        12 of 12 countdowns have an animation

   with no line starting with `problem:` after it, and no `LOOK` line above it. With fewer
   than 12, the lines marked `--` name the files that are not there. A file of the older
   format (800x800, zero at 65 s) is a `FAIL`.
5. In OBS, open the browser source's properties and press "Refresh cache of current page".

To go back, put the files of the kept copy into `countdown-au27-v2/` again and do step 5.

It prints one line for each of the twelve countdowns:

| Line | Meaning |
| --- | --- |
| `ok` | The file is there, loads, and its digits reach zero 64.2 s after its start (±0.2 s). |
| `FAIL` | Does not load, or reaches zero at the wrong time. |
| `LOOK` | The zero time cannot be read from the file. Pictures from just before and after 64.2 s are saved; a person looks at them. Before 64.2 s they must not yet show zero, after it they must. |
| `--` `no animation` | The file is not in the folder. Not a failure. |

Then it lists other files (`unused`) and the problems (`problem:`): each `FAIL`, two
countdowns with the same file, and a `.json` file under a name the page does not list,
with the closest listed name (most likely a misspelling). The exit code is 0 with no problem, 1 with
a problem and 2 when something needs a look.

The zero time is read from the digit layers: one layer per number, named
`...digit7...`, one second apart, in the main composition. Zero is one second after
the `1` appears, or where a lone `0` starts. Files built differently get `LOOK`.
The check reads only the file; it does not compare the drawn picture.

The page shows an animation until about 82 s after its start; anything later is cut off.
