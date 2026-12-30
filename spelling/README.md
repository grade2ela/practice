# Grade 2 spelling words

Tap a word to hear it, its meaning, a sentence, and its spelling.

## Put it online (GitHub Pages)
Upload everything in this folder to a public repository and keep the folders as they are.
Settings > Pages > Deploy from a branch > main / (root).
A link to one list: add `#list-7` to the end of the address.

## Use it without the internet
Copy the whole folder to the computer or a USB drive and open `index.html`.

## What is in the folder
- `index.html` the page, `words.js` the words, `focus.js` the ? explanations (English and Chinese with zhuyin)
- `audio/` one sound file for each list, plus the letter names
- `fonts/`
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
