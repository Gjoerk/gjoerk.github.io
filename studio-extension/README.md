# Video studio numbers (Chrome extension)

Brings the numbers from YouTube Studio to [gabrielschwarz.com/studio](https://gabrielschwarz.com/studio/):
views, stayed to watch, average watched, likes, subscribers, the retention curve and more.

## Install

1. Download [the whole repository](https://github.com/Gjoerk/gjoerk.github.io/archive/refs/heads/main.zip) and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `studio-extension` folder. Keep the folder, Chrome loads it from there.
4. Open [the video studio](https://gabrielschwarz.com/studio/). The first reading starts by itself.

You have to be signed in to [YouTube Studio](https://studio.youtube.com) in the same browser.

## Use

- While the video studio is open, numbers older than 30 minutes are read again. The round arrow does it at once.
- For that, a YouTube Studio tab opens in the background, visits the statistics of each public Short and closes itself.
- A new Short appears with the question "Which video is this?". Choose it once.
- Numbers also update when you look at a video's statistics in YouTube Studio yourself.
- Phones and other computers show the numbers that were read last.

## How it works

- `reader.js` runs inside YouTube Studio and reads the answers that Studio's own pages load. It sends no
  requests, changes nothing on YouTube and does not touch cookies or sign-in data.
- `background.js` opens the pages one after the other and keeps the numbers in this browser.
- `site.js` hands them to the video studio page, which saves them in the private data repository.
- YouTube can change its pages at any time. If numbers stay away, `read()` in `reader.js` is the place to look.
