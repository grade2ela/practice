# Grade 2 spelling words

Pick a list, then Study, Listen, Practice, or Test. For Yuteh Grade 2 English.

## Put it online (GitHub Pages)
Upload everything in this folder to a public repository and keep the folders as they are.
Settings > Pages > Deploy from a branch > main / (root).
A link to one list: add `#list-7` to the end of the address. Straight to one part: `#list-7-listen` (or `-study`, `-practice`, `-test`).

## Use it without the internet
Copy the whole folder to the computer or a USB drive and open `index.html`.

## What is in the folder
- `index.html` the page, `style.css` how it looks, `app.js` how it works
- `words.js` the words, `focus.js` the ? explanations (English and Chinese with zhuyin)
- `sw.js` saves the page on the phone, so lists that were opened before still work with no signal
- `audio/` one sound file for each list, plus the letter names and the short voice prompts
- `fonts/`
- `print/` one A4 worksheet for each list (made by `tools/build_sheets.py`)
- `tools/` the recordings and the script that cuts them. It comes in its own zip, because the page does not need it.

## Change or add a recording
First put the `tools` folder back beside `index.html`.
1. Put it in `tools/recordings/` as `list-01.mp3`, `list-02.mp3`, and so on. For each word: word, meaning, sentence.
2. Run `python tools/build_audio.py` (needs Python, numpy, and ffmpeg). Claude Code can do this.
   It skips a list if the number of clips is wrong.
3. Upload the changed files.

To change a meaning or sentence, edit `tools/words.csv`, record that list again, and run step 2.
To change a ? explanation, edit `focus.js`. New Chinese characters need a new font file, so ask Claude to update `fonts/lxgw-wenkai-tc-subset.woff2`.

Fonts: Lexend and LXGW WenKai TC (both SIL Open Font License, see `fonts/`).
