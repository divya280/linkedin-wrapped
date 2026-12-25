# LinkedIn Wrapped: build instructions

Build a "Wrapped" for LinkedIn, like Spotify Wrapped or GitHub Wrapped. The user picks a year, adds
their own LinkedIn export files, and gets animated story cards they can download and share.

You can follow this yourself or paste it into an AI coding assistant.

## 1. Rules

- **Do not scrape LinkedIn.** No content scripts on linkedin.com, no reading its pages, no calls to
  its internal APIs. LinkedIn's terms prohibit this and users' accounts could be restricted.
- **Everything runs in the browser.** No server, login, tracking or uploads.
- **Never open `messages.csv`.** Read only the files listed in section 3.
- **Never show another person's name on a card.** Use counts, companies and job titles only.
- **Never invent a number.** If the data for a card is missing, skip the card.
- Do not use LinkedIn's logo. Say "Not affiliated with LinkedIn" in the footer and README.

## 2. What to build

One web app, used in two ways:

1. **Website** (build first): works on phones and needs no install.
2. **Chrome extension** (build second): clicking its icon opens the same app in a new tab.

Stack: TypeScript, Vite, plain HTML and CSS, Canvas for the cards, Vitest for tests. Use small,
maintained libraries for reading ZIP, XLSX and CSV files.

```
linkedin-wrapped/
  index.html
  src/
    main.ts            screens and navigation
    import/            zip.ts, analytics.ts, archive.ts, dates.ts
    stats/             year-stats.ts, personality.ts
    cards/             one file per card, plus draw helpers
    sample-data.ts     made-up data for the demo
  extension/
    manifest.json
    background.js
  tests/
  README.md
```

## 3. Where the data comes from

| Source | How the user gets it | Used for |
|---|---|---|
| Analytics export (`.xlsx`) | LinkedIn > Analytics > Content > choose the longest period > Export | Impressions, engagements, top posts, new followers |
| Data archive (`.zip`) | LinkedIn > Settings > Data privacy > Get a copy of your data | Connections, posts, comments, reactions |
| Typed in by the user | LinkedIn > Analytics | Profile views, search appearances |

- The analytics export goes back about 365 days. For a full calendar year, export it in the first
  few days of January.
- The full archive can take about a day to arrive. The app must work with either file alone.
- The profile views period depends on the account (about 90 days on free accounts, up to a year on
  Premium). Ask which period the number covers and print that period on the card.

### Expected file contents

**Check these against a real export before writing the readers.** LinkedIn changes them, and they may
vary by language. Find sheets and columns by header name, never by position.

| File | Expected columns |
|---|---|
| Analytics: engagement sheet | Date, Impressions, Engagements |
| Analytics: top posts sheet | Post URL, publish date, Engagements, and a second table beside it with Impressions |
| Analytics: followers sheet | Date, New followers |
| `Connections.csv` | First Name, Last Name, URL, Email Address, Company, Position, Connected On |
| `Shares.csv` | Date, ShareLink, ShareCommentary |
| `Comments.csv` | Date, Link, Message |
| `Reactions.csv` | Date, Type, Link |

### Reading problems to handle

- `Connections.csv` can start with a few lines of notes. Skip ahead to the real header row.
- CSV text can contain commas, quotes and line breaks. Use a real CSV parser.
- Dates come in several formats. For `1/2/2026`, look at the whole column to work out whether day or
  month comes first. If it is still unclear, ask the user.
- Treat dates as plain calendar dates, so time zones cannot move them to another day.
- In the ZIP, match files by name in any folder and ignore the rest.
- If a file is not recognised, say which file and what was expected.

## 4. Yearly calculations

Keep only rows from January 1 to December 31 of the chosen year. Default to the current year. If the
year is not over, or the files cover only part of it, show the dates covered ("Jan 1 to Dec 25").

| Figure | How to work it out |
|---|---|
| Total impressions and engagements | Sum of the daily rows |
| Best month | Month with the most impressions |
| Best weekday | Weekday with the highest **average** impressions |
| Top post | Most engagements among posts published that year |
| New followers | Sum of the daily rows |
| New connections | Count of `Connected On` dates in the year |
| Networking peak | Month with the most new connections |
| Top companies and job titles | Most common among that year's new connections, ignoring blanks |
| Posts, comments, reactions | Count of rows in the year |

Removed connections are not in the file, so label that figure "connections made this year that you
still have" in the help text.

### Personality

Divide each count by its yearly baseline and pick the highest result. These baselines are starting
points to adjust:

| Personality | Based on | Baseline |
|---|---|---|
| The Storyteller | Posts | 24 |
| The Connector | New connections | 150 |
| The Conversationalist | Comments | 100 |
| The Cheerleader | Reactions | 300 |
| The Silent Scroller | All of the above are below 25% of baseline | n/a |

Show this card only when the data archive was added.

## 5. Screens

1. **Start:** a one-line explanation, a **Build my Wrapped** button and a **See an example** button.
2. **Add your data:** year picker, the steps for each file with links to LinkedIn, one drop area for
   both files, optional boxes for profile views and search appearances, and a tick for each file read.
3. **Wrapped:** full-screen cards.
4. **End:** download the summary, download all cards, start again.

## 6. Cards

Draw each card at 1080 x 1920 on a canvas, so the downloaded image matches the screen.

1. Your year on LinkedIn
2. Total impressions, with a bar for each month
3. Best month and best weekday
4. Top post
5. New followers
6. New connections and networking peak
7. Top companies and job titles you connected with
8. Posts, comments and reactions
9. Profile views and search appearances
10. Your LinkedIn personality
11. Summary with the best 4 to 6 figures, made for sharing

Behaviour:

- One idea per card, with one very large number or phrase.
- A strong flat background colour per card, with easily readable text.
- Numbers count up when a card opens. Respect the "reduce motion" setting.
- Move with tap, swipe, arrow keys or buttons. Show progress bars at the top.
- Give each canvas a text description for screen readers.
- Shrink or wrap long company names and job titles so they never overflow.
- Mark every example card "Sample data".

## 7. Chrome extension

`extension/manifest.json`:

```json
{
  "manifest_version": 3,
  "name": "Year Wrapped for LinkedIn",
  "version": "1.0.0",
  "description": "Turn your own LinkedIn export files into a yearly Wrapped. Not affiliated with LinkedIn.",
  "action": { "default_title": "Build my Wrapped" },
  "background": { "service_worker": "background.js" }
}
```

`extension/background.js`:

```js
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
});
```

It needs no permissions. Add icons before publishing. Bundle all code and fonts, because extensions
cannot load code from other sites. The build copies the web app and these two files into
`dist-extension/`.

To try it: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select
`dist-extension/`.

## 8. Build order

1. Get your own two export files and check them against section 3.
2. Write the file readers, with tests that use made-up data in the same layout.
3. Write the yearly calculations, with tests.
4. Build the cards using sample data.
5. Connect the real files to the cards.
6. Add image download and phone layout.
7. Publish the website, for example on GitHub Pages.
8. Package the extension and submit it to the Chrome Web Store (one-time developer fee, $5 when last
   checked).

Never commit real export files. Add `*.xlsx`, `*.csv` and `*.zip` to `.gitignore`.

## 9. Done when

- [ ] It works with both files, with only the analytics file, and with only the archive.
- [ ] Rows from other years are not counted, including December 31 and January 1 edge cases.
- [ ] Both day-first and month-first dates are read correctly.
- [ ] Totals match what LinkedIn shows for the same dates.
- [ ] A wrong or damaged file gives a clear message.
- [ ] The browser's network panel shows no user data leaving the page.
- [ ] Downloaded images match the cards on screen.
- [ ] It works on a phone and with only a keyboard.

## 10. Later: automatic login

LinkedIn's basic sign-in gives only name, photo and email. Post analytics need access that LinkedIn
must approve. Apply through the LinkedIn Developer portal, and check the current products and rules
there. If approved, the login can replace the analytics file. It also needs a small server to keep
the app's secret safe. The calculations and cards stay the same.

## Prompt to start with

> Read LINKEDIN_WRAPPED.md and build the website version first. Follow the rules in section 1. Start
> with the file readers and their tests, then the yearly calculations, then the cards using sample
> data. Stop and show me the cards before you build the Chrome extension.
