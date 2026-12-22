# The Lansbury Gazette

**Live site: https://barnandbee.github.io/lansbury/**

An interactive look back at **Lansbury League MMXXVI**, a [Music League](https://musicleague.com) played through 2026 in honour of Dame Angela Lansbury.

It's a static site (Vite + plain JavaScript + a few d3 modules) that reads the league's CSV exports in the browser and draws:

- **The race**: running totals, gap to the leader, or league position, round by round, with play/step controls
- **Rounds**: every round's brief, playlist and songs, with each vote and comment
- **Who votes for whom**: a voter × submitter heatmap, as totals or per shared round, plus a "fibre optic" network view: players round a circle with a glowing cable for every voter → submitter pair
- **Players**: a profile for each player
- **Awards**: end-of-season awards worked out from the data, plus an archetype for every player ("The Line-Up"), also shown on each profile. The catalogue is in `src/data/archetypes.js`, and the Angela Lansbury character that goes with each archetype is in `src/data/lansbury.js`. The 8-bit pictures are text grids in `src/data/sprites.js`, and the award badges are in `src/data/badges.js`
- **Archive**: all submissions, searchable and sortable, with a button that copies every Spotify link (or just the ones matching a search) to paste into a playlist
- **The Statistician's Lair**: relatively useless stats: common title words, zeros handed out, first letters of songs and artists, the longest wait between wins, the table if nobody had missed a vote, the most points per vote, the languages the songs are sung in, the best Scrabble scores, and a Cluedo board of the rooms, weapons and characters named in songs and artists

Nothing is hard-coded: replace the CSVs and the site updates.

## Run it locally

You need Node 20 or later.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

Other commands:

```bash
npm test          # data validation and stats tests
```

```bash
npm run build     # production build into dist/
```

```bash
npm run preview   # serve the production build
```

## The data

All files are in `data/`, UTF-8 with a header row.

| File | Required | What it is |
|---|---|---|
| `rounds.csv` | yes | One row per round: theme, description, status, date, playlist |
| `submissions.csv` | yes | One row per song submitted |
| `votes.csv` | yes | One row per voter → song (0-point rows are comment-only) |
| `standings.csv` | yes | League table after every completed round |
| `players.csv` | no | Friendly display names (see below) |
| `round-notes.csv` | no | Extra notes shown on a round's page (`Round,Note`) |
| `round-commentary.csv` | no | A short commentary per round (`Round,Commentary`), shown above the round's songs. The current text was written by AI from `node scripts/round-facts.mjs`, which prints each round's facts |
| `quiz.csv` | no | The comment to use in each player's quiz (`Player,Round,Commenter`): the one that commenter left on the player's song in that round. Without a row, the quiz picks one itself |
| `wipeouts.csv` | no | Players wiped out in a wipeout round (`Round,Player`). Any round listed counts as a wipeout round, and a row with no player means everyone survived it; profiles show wiped out / wipeout rounds played, the songs are marked in their round, and the all-time page lists them |
| `languages.csv` | no | Songs that aren't sung wholly in English (`Language,Track,Artist`, spelled as in `submissions.csv`, or as shown on the site for a title too tangled to print). Anything not listed counts as English; a song that mixes languages has a row for each, `English` included. Instrumentals go under `No words at all`. A row with only a language counts as one unnamed title |
| `names.csv` | no | Readable names for a song whose own are not (`Spotify ID,Track,Artist,Album`). Leave a column blank to keep the original. `languages.csv` should use the name given here |
| `season.csv` | no | Season settings as `Setting,Value`. `Season playlist` takes a Spotify playlist link, shown as a player at the top of the Archive. `Headline` and `Standfirst` are the front page for that season; without them the page works out a plain one. Add `Headline after round` (such as `49`) while a season is running, and the headline is dropped once a later round is in. `Masthead` picks the logo that season's paper ran under: `Capitals`, `Shield`, `Red top` or `Blackletter`; leave it out for the usual one |

Scoring always uses the `Points` column in `submissions.csv`, which is already zero when the submitter didn't vote.

### Past seasons

`data/seasons.csv` lists the seasons (`Season,Folder,Quiz,Status`). The first row is the current one, whose files sit in `data/` itself. To add a past season, put its CSVs (same names and columns as above) in a folder such as `data/2025/` and add a row, `2025,2025`. `Quiz` set to `Open` on the first row adds the quiz's icon after the last season and a sticker beside the front page headline; until then the quiz can only be reached at `?season=quiz`. Season tabs appear at the top of the page once there's more than one, and `?season=2025` links straight to a season. Players who are also in the current season keep their colour.

### The season to come

A row in `data/seasons.csv` with `Status` set to `Preview`, such as `2027,2027,,Preview`, adds a tab and a preview page (`?season=2027`) for a season with no results yet. The site still opens on the current season. The words are in that folder:

- `preview.csv` (`Setting,Value`): `Headline`, `Standfirst`, `Starts`, `Starts note` and `Commentary` (a blank line starts a new paragraph).
- `runners.csv` (`Player,Odds,Status,Verdict`): one row per expected player. `Status` set to `Doubtful` replaces the odds and gives that player the missing person section. Finishing places, round wins and form are worked out from earlier seasons.
- `case-file.csv` (`Round,Note`): the doubtful player's songs from last season, by round, with a line about each.

When the season starts, move the CSVs in `data/` into a folder for the finished season (`data/2026/`), put the new ones in `data/`, and change the top rows to `2027,,,` and `2026,2026,,`. The preview folder can then go.

The quiz (`src/data/quiz.js`) asks each player ten questions, each answered a different way: sending a song to centre stage, hitting a snare drum, sliding along a zither and so on. `SCENES` in that file says which question gets which scene, and the scenes are in `src/quiz/scenes.js`. Each is built on ordinary buttons and sliders, so dragging is always optional. Sound effects play only when something is pressed and can be turned off.

The last tab, **All time** (`?season=all`), adds every season together: how close each one was, everyone's numbers (filterable by season), head-to-heads, best songs, lifetime awards and more. It includes the current season's finished rounds. Voters have had 10, 15 or 20 points to give over the years, so it never adds up raw points across seasons; songs are ranked by their share of the points given out in their round (`src/data/alltime.js`). `data/all-time.csv` can give it a `Headline` about a `Headline artist`, which runs for as long as that artist is the most-entered one without a win.

### Updating after round 50 (or for next year's league)

1. Export the four CSVs from Music League again, with the same file names and columns.
2. Replace the files in `data/`.
3. Run `npm test` to check the files agree with each other.
4. Commit and push to `main`. The site rebuilds and redeploys automatically.

For a **new season**, also:

- update or delete `tests/expected-totals.json`. It holds the checked round-50 totals for MMXXVI. The test skips itself when the players don't match, but it's tidier to remove it.
- clear out `data/round-notes.csv` and `data/round-commentary.csv`, and put the new season's playlist link in `data/season.csv` (or delete the file).
- edit the "Est." date and section copy in `index.html` if you like.
- draw a new share picture with `node scripts/share-image.mjs` (see the notes at the top of it), and update the `og:` lines in `index.html`. Give the picture a new file name each time it changes, because WhatsApp and others remember the old one.

The consistency checks in `src/data/validate.js` run both in the tests and every time the page loads. If the files disagree (for example, standings totals that don't match the songs' points), the page shows a "Corrections" notice listing the problems.

### Display names (`players.csv`)

Some players appear under their Music League username. To show a friendlier name, create `data/players.csv`:

```csv
Player,Display name,Colour
bewm2,Their Name,
jonnyleslie89,Another Name,
```

- `Player` must match the username in the other files exactly.
- `Display name` is shown everywhere instead of the username. Leave it blank to keep the username.
- `Joined after round` is optional: for someone who joined partway through, the last round played before they did. Rounds up to then aren't counted as missed, and their profile says when they joined. `data/2022/players.csv` has an example.
- `Colour` is optional: a hex colour such as `#1f6fd1` used in every theme. Leave it blank to keep the default palette.

Anyone not listed keeps their username.

### Player colours

Each player keeps one colour on every chart. Colours are assigned from an 11-colour palette in alphabetical order of username (`src/theme/colours.js`), so they don't change when the standings do. Light, dark and Acid Jazz each have their own step of every hue. The palette order was checked with a colour-blindness simulator: neighbouring colours stay distinct and every colour has at least 3:1 contrast on the page. No 11-colour palette can keep *every* pair distinct for colour-blind readers, so charts never rely on colour alone. Lines are labelled by name, the race has a table beside it, and tapping a name highlights that player.

## Deploying to GitHub Pages

The workflow in `.github/workflows/pages.yml` runs the tests, builds the site and publishes it on every push to `main`. To switch it on:

1. Push this repository to GitHub.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push to `main` (or run the workflow from the **Actions** tab).

The site will be at `https://<your-username>.github.io/<repo-name>/`. It uses relative paths, so it works under any repository name or a custom domain without config changes. Deep links such as `#rounds/23` and `#players/bewm2` can be shared in the group chat.

## Themes

The menu in the nav offers Auto (follows the device), Light, Dark, Acid Jazz, Nu-Metal and 80s Synth Pop, and remembers the choice. In the last three, each section gets its own ground colour:

- **Acid Jazz** (`src/theme/acid-jazz.css`): the warped record in the masthead is drawn by `src/theme/groove.js`. It spins down and stops in under five seconds.
- **Nu-Metal** (`src/theme/nu-metal.css`): barbed wire, tread plate and a backwards R.
- **80s Synth Pop** (`src/theme/synth-pop.css`): a neon masthead and keyboard dividers.

The rules the last two share are in `src/theme/loud.css`. Nothing moves for anyone who has reduced motion switched on. `tests/theme.test.js` checks that player colours and text stay readable on every section's ground.

## Project layout

```
data/                 CSVs (read at runtime, copied into the build), with a folder per past season
src/data/             parsing, model, validation, stats and awards: no DOM, tested in Node
src/charts/           race chart
src/sections/         one module per page section
src/quiz/             the quiz's scenes: the different ways to answer a question
src/theme/            player colours, the theme toggle and the Acid Jazz theme
src/styles.css        the broadsheet look
tests/                validation and stats tests (Vitest)
vite.config.js        serves/copies data/ and sets a relative base path
```
