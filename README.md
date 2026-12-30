# LinkedIn Wrapped

Your year on LinkedIn as story cards, like Spotify Wrapped or GitHub Wrapped.

## Use it

**[Open LinkedIn Wrapped](https://linkedin-wrapped-div.vercel.app/)**

There is nothing to install. You can also download this repository and open `index.html` in a browser.

1. Add your name, pick a year and add your LinkedIn files. The page explains how to get them. You can
   type the numbers in yourself instead.
2. Press **Next** and choose a theme: Classic, Movie, Newspaper, Night Sky, Y2K Desktop, Sunset City, or
   your own. Start from a finished look, then change
   the colours, fonts, layout, motion, background (even your own photo), shapes, icons and card titles. Every theme shows the same numbers.
3. Press **Next** to see your cards. They move as they come in. Swipe, or press **Play** to watch them all. Press
   **Caption** to reword any card. The numbers always come from your data and can't be edited on a card. You can change the theme or go back to your details at any time.
4. Download any card, or press **Share on LinkedIn**. All your
   cards are downloaded as one picture and LinkedIn opens with a caption about your year, which you can edit.
   Add the picture from your downloads. You can also share a swipeable PDF or just one card. LinkedIn doesn't let websites attach pictures, so adding them
   is the one step you do yourself.

The analytics export also adds cards for the people you reached, a post that stood out, engagement with
your best day, and who follows you.

It reads the analytics export (`.xlsx`) and the data archive, as the ZIP or its unzipped folder. LinkedIn
sends the archive in two parts. The first has invitations, courses and followed companies. The second
adds connections, posts, comments and reactions.

> **Early version.** The file readers are tested with made-up files that follow LinkedIn's layout as we
> understand it. If yours doesn't load, please open an issue, without attaching the file.

## Privacy

- Everything runs in your browser. Your data isn't sent anywhere unless you share a card yourself.
- The website counts visits, and how many people make or share cards, with Vercel Web Analytics. It sees things
  like the page, country and browser. It never gets your name, numbers or files. Opening `index.html` yourself counts nothing.
- Themes other than Classic download their fonts from Google Fonts when you open the theme choice. Google
  sees a normal page request, never your data. Without a connection, the cards use your device's fonts.
- A theme you make is remembered in your browser. So is its background photo, which never leaves your device
  unless you share a card.
- It never asks for your LinkedIn login.
- It never opens your messages.
- It does not scrape LinkedIn. It reads only the files you choose to add.

## Plan

- [x] Basic web page
- [x] Publish it online
- [ ] Chrome extension that opens the same app

The longer plan is in [LINKEDIN_WRAPPED.md](LINKEDIN_WRAPPED.md).

## Tests

With Node.js installed, run `node --test`.

## Contributing

Issues and pull requests are welcome. Never commit real LinkedIn export files; use made-up data in
tests and examples.

## License

[MIT](LICENSE)

Not affiliated with, endorsed by or sponsored by LinkedIn.
