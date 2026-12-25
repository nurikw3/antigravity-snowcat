# Snowcat for Antigravity

A quiet theme and a calmer interface for the Google Antigravity desktop app, with a pixel cat that lives on your composer.

![Clicking the cat makes it jump; dragged and dropped, it falls, lands on the snow and walks home](docs/cat.gif)

| Dark | Light |
| --- | --- |
| ![Home screen, dark theme](docs/home-dark.png) | ![Home screen, light theme](docs/home-light.png) |
| ![Chat, dark theme](docs/chat-dark.png) | ![Chat, light theme](docs/chat-light.png) |

<sub>Captured in Antigravity 2.43.1 with the interface on. Project names and messages are placeholders.</sub>

There are two parts. Take only the first, or both.

| | Theme | Interface |
| --- | --- | --- |
| Neutral dark and warm light colours, syntax colours, wallpapers | ✓ | ✓ |
| A cat on the composer | still | jumps, falls when you drag it, walks home |
| Compact composer, flat messages, cleaner project list | | ✓ |
| Context and usage limits next to the model name | | ✓ |
| "Archive chats" in a project's menu, with undo | | ✓ |
| How it works | a normal Antigravity plugin | starts the app through a small launcher |
| Platform | wherever the Antigravity app supports themes | macOS |

## 1. Theme

```bash
agy plugin install https://github.com/nurikw3/antigravity-snowcat
```

Then choose **Snowcat** in `Settings > Appearance > Preset`.

## 2. Interface (optional, macOS)

Needs [Node.js](https://nodejs.org). Install the theme first, then:

```bash
node ~/.gemini/config/plugins/antigravity-snowcat/shell/install.mjs
```

This adds **Antigravity Snowcat** to `~/Applications`. Open it instead of Antigravity. If you open the regular app, you get the theme without the interface.

To remove it:

```bash
node ~/.gemini/config/plugins/antigravity-snowcat/shell/install.mjs --remove
```

### Details

**The cat.** Click it and it hops. Click three times and it does a flip. Pick it up, throw it, and it lands in the snow and walks back to its place. Left alone it blinks, smiles and goes for short walks. It stops when the window is in the background, and with Reduce Motion on it only moves when you touch it.

**Context and limits.** The line shows how full the chat is, and the ring shows the fullest limit for the model you have selected. The other model group (Gemini, or Claude with GPT) sits next to it in quieter text. Click the line or the ring for the breakdown and reset times.

![Opening the context and usage limit panels](docs/meters.gif)

**Compact composer.** One flat card, with the model name and meters in a quiet row under it.

![The composer with the cat, snow and meters](docs/composer.png)

**Archive chats.** One click in a project's menu archives all its chats and the project leaves the sidebar. Undo stays on screen for 12 seconds.

<img src="docs/archive.gif" width="430" alt="Archiving a project's chats from its menu, then undoing it">

### What it does to your app

- `Antigravity.app` is not modified. The launcher starts it with `--remote-debugging-pipe` and adds one stylesheet and one script to its window. The pipe is private to the launcher: no network port is opened.
- Usage limits come from the same call the app makes itself, with your existing session. Snowcat sends nothing anywhere else.
- "Archive chats" uses Antigravity's own archive. Nothing is deleted, and running chats are skipped.
- It relies on Antigravity's internals, so an app update can break parts of it. Opening the regular app always gets you back to normal.

This is an unofficial project, not affiliated with Google.

## Make it yours

Clone the repo and work from your copy, because reinstalling the plugin overwrites edits:

```bash
git clone https://github.com/nurikw3/antigravity-snowcat
```

- **Colours, cat and wallpapers:** edit `THEMES` or `BODY` in `build.py`, run `python3 build.py`, then `agy plugin install .`
- **Interface:** run `node shell/install.mjs` from your clone and open Antigravity Snowcat. Saving `shell/snowcat.css` or `shell/snowcat.js` updates the open window, no restart needed.

| File | What is in it |
| --- | --- |
| `build.py` | palettes, the cat's pixels, wallpaper generator |
| `shell/snowcat.css` | composer, sidebar, messages, meters |
| `shell/snowcat.js` | the cat, meters, archiving |
| `shell/launch.mjs` | starts the app and adds the two files above |

## License

MIT
