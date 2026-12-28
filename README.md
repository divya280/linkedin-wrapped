# LinkedIn Wrapped

Your year on LinkedIn as story cards, like Spotify Wrapped or GitHub Wrapped.

## Use it

**[Open LinkedIn Wrapped](https://divya280.github.io/linkedin-wrapped/)**

There is nothing to install. You can also download this repository and open `index.html` in a browser.

1. Pick a year and type in the numbers you know. Your cards update as you type.
2. Optional: add your LinkedIn files to fill the numbers in and unlock your best months and top
   companies. The page explains how to get them.
3. Download any card, or press **Share on LinkedIn**. Share all your cards as
   one picture or a swipeable PDF, or just one card. LinkedIn doesn't let websites attach pictures, so the page shows
   you how to add them.

It reads the analytics export (`.xlsx`) and the data archive, as the ZIP or its unzipped folder. LinkedIn
sends the archive in two parts. The first has invitations, courses and followed companies. The second
adds connections, posts, comments and reactions.

> **Early version.** The file readers are tested with made-up files that follow LinkedIn's layout as we
> understand it. If yours doesn't load, please open an issue, without attaching the file.

## Privacy

- Everything runs in your browser. Nothing is sent anywhere unless you share a card yourself.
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
