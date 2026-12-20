# StreamSecurityGuard

**English** | [Русский](README.ru.md)

**Watch up to 20 Twitch streams at once, like a security guard watching a wall of cameras.**

StreamSecurityGuard is a desktop app for people who follow lots of live channels at the same time: tournament days with several matches, a group of friends streaming together, or just keeping an eye on the channels you love. Pick one stream to focus on, keep the rest running around it, and swap between them with a single click.

![Six streams in a grid: five live, one offline](docs/screenshots/grid.jpg)

---

## What you can do

- **Watch up to 20 streams at once.** Every stream plays on its own, so one slow stream doesn't drag down the others.
- **Focus on one stream.** Click any stream to make it the big "main" one. The others shrink into a row or an L-shape around it, depending on how many you have.
- **Get a quick look without switching.** Hold the right mouse button on a small stream (or hold `Z`) to blow it up temporarily. Let go and it shrinks back.
- **Control the sound your way.** Hear several streams at once and mix their volumes, or hear only one stream at a time.
- **Open the chat** of the main stream in a side panel. It includes 7TV emotes.
- **Choose the picture quality** for each stream separately: Auto, Match tile size, Best, 1080p60, 720p, down to Worst. Changing it never restarts the stream, and the app can remember your choice for each channel.
- **Add streams your way:** type a channel name or paste a Twitch link, tick channels you follow that are live right now, or paste a whole list at once.
- **Rearrange without interruptions.** Reorder streams, swap a channel or add more tiles: streams that keep playing are never restarted.
- **Save lists of streams.** For example, save "Tournament day" and "Friends" as lists, then switch between them in one click.
- **Pick up where you left off.** When you reopen the app, your streams, layout, sound settings and paused streams come back.
- **Recover on its own.** A stream that drops is retried automatically, and an offline channel is checked every few minutes and starts playing when it goes live.
- **Use the keyboard for everything:** pick tiles, mute, pause, reload, change quality and volume without touching the mouse.
- **Connect your Twitch account (optional)** to see which channels you follow are live right now, and to show viewer counts and stream uptime.
- **Keep the window on top** of other windows with the pin button.
- **Use it in English or Russian.** On first launch the app picks your system language.
- **Stay up to date.** On Windows the app updates itself. It also downloads the video helper it needs (Streamlink) and keeps it up to date in the background, without interrupting your streams.

---

## Getting started

### Windows

1. Download the latest **`StreamSecurityGuard-Setup-x.y.z.exe`** from the [Releases page](https://github.com/Firstgoer/StreamSecurityGuard/releases/latest).
2. Run it and follow the installer.
3. Open StreamSecurityGuard. The first launch takes a moment while it sets up the free video helper (Streamlink).

Updates download in the background, with progress shown in the top bar and in Settings → About. To look for one right away, click **Check for updates** in Settings → About. When a new version is ready, click **Restart to update** (top bar or Settings → About). A short "Installing update" message appears, the app closes, a small installer window shows its progress without asking anything, and the new version opens by itself. Settings → About then says "Updated to v…". The app never restarts on its own: if you just close it, the update installs while it's closed and you get the new version next time.

### macOS and Linux

There's no ready-made installer yet. You need to:

1. Install the free video helper **Streamlink**. On a Mac with [Homebrew](https://brew.sh), run `brew install streamlink`.
2. Build the app yourself (see [For developers](#for-developers)).

If the app can't find Streamlink, a banner at the top says *"Streamlink not found — streams will not play"*. It has a **How to install** link, on a Mac the `brew install streamlink` command with a copy button, and **Check again**: click it after installing and the streams start without restarting the app.

### Adding your first streams

The first time you open the app, the **Add streams** window opens on its **Paste list** tab. Paste channel names or Twitch links, one per line, and click **Load**. Give the list a name if you'd like to keep it: the button becomes **Save & load** and the list appears in Settings.

<p align="center"><img src="docs/screenshots/import-list.jpg" alt="The Add streams window, Paste list tab, with three channels and a list name" width="420"></p>

You can open **Add streams** again at any time: click an empty tile, press `A`, or click **+** in the top bar. It has three tabs:

- **Channel:** type a channel name or paste a Twitch link. Channels you added before appear under **Recent**: click one to add it again. If every tile is taken, the window offers to add another tile.
- **Following live:** with Twitch connected, tick the channels you follow that are live right now. You see each one's category and viewer count, and channels already on screen are marked. Point at a channel to see a small preview of its stream.
- **Paste list:** load a whole list at once, as above.

<p align="center">
  <img src="docs/screenshots/add-streams-channel.jpg" alt="The Channel tab with a Twitch link typed in and the note No free tiles, Add 1 more tile" width="480"><br>
  <img src="docs/screenshots/add-stream-following.jpg" alt="The Following live tab: followed channels with category and viewer count, two of them ticked" width="420"><br>
  <sub>Channel names in the Following live tab are examples.</sub>
</p>

New streams start muted, so adding one never blasts sound at you.

---

## Watching

### The grid and the main stream

When no stream is selected, every stream gets the same size. **Click any stream** to make it the main one. It becomes large and the rest line up around it. To make all streams the same size again, **double-click the main stream**, press `D`, or click the grid button on the main stream.

![One large main stream with five smaller streams below](docs/screenshots/main-stream.jpg)

Move the mouse over a stream to show its buttons:

| Button | What it does |
|---|---|
| Grid | Make all streams the same size again (main stream only) |
| Speaker | Mute or unmute. Hover over it to show a volume slider |
| Speech bubble | Open or close chat (main stream only) |
| Pause / Play | Pause the stream, or carry on playing |
| Circular arrow | Reload the stream if it froze |
| Sliders | Choose the picture quality |

The main stream also shows a small card with the stream's title and category, the viewer count and uptime (when Twitch is connected) and the stream's delay. Title and category show without a Twitch account too; small streams show them in the tooltip that appears when the pointer rests on them.

Next to the main stream's name, the arrow-out-of-a-box button opens the channel on twitch.tv in your browser.

![The main stream's buttons and the card with viewers, uptime and delay](docs/screenshots/stream-stats.jpg)

### Quick look

**Hold the right mouse button** on a small stream, or hold `Z`, to enlarge it over everything else. Let go and it goes back to its spot. It's handy for checking a moment without rearranging your layout.

![A small StarCraft II stream temporarily enlarged over the main stream](docs/screenshots/magnify.jpg)

### Picture quality

Click the sliders button on any stream (or press `Q`) to choose its quality. The list shows what that channel actually offers. Lower quality uses less internet and computer power, which helps when you're watching many streams.

- **Auto** picks the quality your connection can keep up with, and changes it as the connection changes.
- **Match tile size** does the same, but never loads more than the tile can show (on a high-resolution screen a tile needs more pixels, and that is counted). Small streams stay light; when a stream becomes the main one, it jumps to a sharp picture within a couple of seconds instead of climbing up step by step.
- **Best**, **Worst** or a named quality such as **720p60** stay fixed. If a channel lacks that quality, the next lower one is used.

Changing the quality never restarts the stream: the picture switches over within a couple of seconds, without a black screen.

With **Auto** or **Match tile size**, the menu shows what is playing right now (for example "Auto · 720p60"), and so does the main stream's info card next to the delay. Small streams show nothing extra.

![The quality menu open on the main stream](docs/screenshots/quality.jpg)

### Chat

Press `C`, or click the speech bubble on the main stream, to open its Twitch chat beside the streams. The chat always follows whichever stream is the main one. To write in chat, log in to Twitch inside the chat panel.

- **Width:** drag the thin line between the streams and the chat. The streams resize as you drag, and the width is remembered. Double-click the line, or click the reset button at the top of the chat, to go back to the usual width.
- **Own window:** the pop-out button at the top of the chat opens that channel's chat in a separate window you can move and resize (the window remembers its place). It stays on that channel, and the chat panel closes so the streams get the space. Press `C` to open the panel again for the main stream; close the window when you're done.
- **Hide:** the × at the top of the chat (same as `C`).

![The main stream with its Twitch chat open on the right (chat blurred)](docs/screenshots/chat.jpg)

### Sound

There are two sound modes, which you choose in Settings:

- **Multi:** any number of streams can play sound at once. Mute or unmute each one separately and set each volume.

  <img src="docs/screenshots/volume.jpg" alt="The volume slider above a stream's speaker button" width="440">
- **Single:** only one stream plays sound at a time. Choosing a stream's sound switches every other stream off. The switch is a very short fade (about a tenth of a second), so nothing is cut off mid-word.

Hold `S` to hear one stream on its own: the focused stream, else the one under the mouse, else the main one. Every other stream goes quiet while you hold the key, and letting go brings back exactly the sound you had.

The app remembers the volume you set for each channel, even after a restart: the channel starts at that volume in any tile, next time too. Only the volume is remembered; new streams still start muted.

### When a stream stops

- **offline:** the channel isn't live. The app checks it again every 5 minutes and starts it as soon as it's back.
- **network error:** the connection dropped. The app retries by itself, waiting a little longer each time (up to 5 minutes). Hover over the tile to see when the next try is.
- **Can't play:** the stream can't be started, for example because the channel doesn't exist or Twitch restricts it. Hover over the tile to see why.

When an offline or dropped stream comes back by itself, its name glows green for a few seconds. No sound, no pop-up.

If the picture of a playing stream stops moving for 10 seconds (a real freeze: a still "be right back" screen still counts as moving), a small blue snowflake appears next to its name and its reload button turns blue. Click it (or press `R`) to reload; the app never does it on its own.

If a playing stream falls more than 30 seconds behind live, a small amber clock appears next to its name (hover over it to see how far behind it is) and its reload button turns amber. Click it (or press `R`) to jump back to live; the app never does it on its own. The clock goes away once the stream is back under 25 seconds.

A paused stream is checked once a minute too: if the channel ends its broadcast, the tile switches to offline and picks up again when the channel goes live.

---

## Keyboard and mouse controls

Press `?` at any time to see this list inside the app.

![The Controls help screen](docs/screenshots/controls.jpg)

### Keyboard

Keys act on the focused stream, or on the main stream if none is focused. Use the arrow keys to move focus between streams.

| Key | What it does |
|---|---|
| `?` | Show or hide the controls help |
| `Esc` | Close a window or Settings |
| `E` | Open or close **Edit streams** |
| `C` | Show or hide the chat |
| `1`–`9`, `0` | Make stream 1–9 the main one (`0` = stream 10) |
| Arrow keys | Move focus between streams |
| `Enter` | Make the focused stream the main one |
| `M` | Mute or unmute (**Single** mode: make it the only stream with sound) |
| `R` | Reload |
| `P` | Pause or resume |
| `Q` | Open the quality menu |
| `+` / `−` | Volume up or down |
| `A` | Add streams (to the focused empty tile, or the first free one) |
| `Z` (hold) | Quick look |
| `S` (hold) | Hear only this stream (the focused one, else the one under the mouse, else the main one) |
| `D` | Clear the main stream: all streams the same size |

Shortcuts don't work while you're typing in a text box. After a number or arrow key, every stream shows its number in a corner for a moment.

### Mouse

| Action | What it does |
|---|---|
| Click a background stream | Make it the main stream |
| Double-click the main stream | Make all streams the same size again |
| Hold right-click on a background stream | Enlarge it for a quick look (let go to dismiss) |
| Middle-click a background stream | Mute or unmute it (**Single** mode: make it the sound source) |
| Drag a stream onto another | Swap them, without restarting either. Dropped on the main stream, it becomes the main one. Press `Esc` or let go outside the streams to cancel |
| Right-click the main stream | Mute or unmute it (**Single** mode: make it the sound source) |
| Hover over the main stream | Show: Grid, Sound, Chat, Pause, Reload, Quality |
| Hover over a background stream | Show: Sound, Pause, Reload, Quality |
| Click an empty tile | Add a stream there |

### Top bar

Move the mouse to the top of the window to show the top bar. On the right:

- **+:** add streams.
- **Pin:** keep the window above all other windows.
- **?:** open the controls help.
- **Gear:** open Settings.

On the left it shows how many streams are live or paused, plus update notices when there's something to do. When some streams are offline or can't play, it also shows how many ("2 offline", "1 error"): click the count to see which tiles they are.

The window title (taskbar, Alt+Tab) shows the main stream and the counts, for example "shroud — 6 live · 1 offline". When a stream comes back live while the app is in the background, the title says "● shroud is live" for a few seconds.

---

## Edit streams

Press `E`, or open **Settings → Edit streams**, to manage your tiles:

- Use **−** and **+** to choose how many tiles you want, from 1 to 20. **−** removes an empty tile first; if every tile has a stream, it asks before stopping the last one.
- **Click a channel name** to change it: type a new name or paste a Twitch link, then press `Enter` (or `Esc` to cancel). Only that tile restarts.
- **Reorder** with the up and down arrows, or drag a row by its handle. Streams keep playing while they move.
- Click **×** to remove a stream from its tile, and **+** on an empty tile to add one.

![The Edit streams window with a channel name being changed](docs/screenshots/edit-streams.jpg)

---

## Settings

Click the gear icon in the top right corner.

<table align="center"><tr>
<td align="center"><img src="docs/screenshots/settings.jpg" alt="The Settings panel in English" width="300"><br><sub>English</sub></td>
<td align="center"><img src="docs/screenshots/russian.jpg" alt="The Settings panel in Russian, with a Twitch account connected" width="300"><br><sub>Russian, with Twitch connected</sub></td>
</tr></table>

| Setting | What it does |
|---|---|
| **Streams** | **Edit streams** opens the tile editor (same as `E`); **Import list** opens Add streams on the Paste list tab. |
| **Lists** | Type a name and click **Save** to store the streams on screen as a list. Click a list to load it, use the pencil to rename it, or the bin to delete it. The green dot shows which list is open. |
| **Default quality** | The quality new streams start at (Auto, Match tile size, Best, a fixed quality or Worst). |
| **Remember quality per channel** | Remember the quality you picked for each channel. **Saved quality → Clear all** forgets them; streams already open keep playing as they are. |
| **Audio** | **Multi** (many streams with sound) or **Single** (one stream with sound at a time). **Saved volume → Clear all** forgets the volume remembered for each channel; streams already open keep their volume. |
| **Low latency** | Get closer to real time, with less delay behind the streamer. Reload the streams afterwards for it to apply. |
| **Playback stats** | Show technical details on each stream: buffer and internet speed. |
| **Hardware acceleration** | Let your graphics card help play video. Turn it off if streams flicker or show black. The app needs a restart to apply it. |
| **Save pause state** | Keep paused streams paused after you restart the app. |
| **Twitch account** | Connect or disconnect your Twitch account (see below). |
| **Language** | Switch between English (EN) and Russian (RU). |
| **About** | The app and Streamlink versions, with links to their releases. **Check for updates** looks for a new app version and Streamlink right away and shows the result next to it (on macOS and Linux it links to the new release). |

### Connecting your Twitch account (optional)

You don't need an account to watch. Connecting one adds your **followed channels that are live** when you add streams, plus **viewer counts and uptime** for the main stream.

1. In Settings, click **Connect Twitch**.
2. The app shows a short code. Copy it with the copy button, then click **Open twitch.tv/activate** to open the Twitch page in your browser. A second copy button copies the page link, which is handy if you're signed in to Twitch in a different browser.

   <img src="docs/screenshots/connect-twitch.jpg" alt="The activation code (blurred) with copy buttons and the Open twitch.tv/activate button" width="380">

3. On the Twitch page, enter or check the code and click **Authorize**. The app finishes connecting by itself.

Once you're connected, Settings shows your Twitch name:

<img src="docs/screenshots/settings-connected.jpg" alt="The Twitch account section showing a connected account (name blurred) and a Logout button" width="380">

The app never sees your Twitch password. To disconnect, click **Logout**.

---

## Frequently asked questions

**A stream shows "offline".**
That channel isn't live right now. The tile keeps the channel and the app checks it every 5 minutes, so it starts by itself when the channel goes live. You can also reload it any time with the reload button or `R`.

**A stream shows "network error" or froze.**
The app retries on its own; hover over the tile to see when. To try right away, click the reload button or press `R`.

**A stream shows "Can't play".**
Hover over it to see the reason. Usually the channel name is wrong (change it in Edit streams) or Twitch restricts the stream.

**The streams stutter when I watch a lot of them.**
Lower the quality of the small streams, or set them to **Match tile size**. Each stream remembers its own quality. Turning **Hardware acceleration** on or off in Settings can also help, depending on your computer.

**Can I watch platforms other than Twitch?**
Not at the moment. StreamSecurityGuard is made for Twitch.

**Is this an official Twitch app?**
No. StreamSecurityGuard is an independent project and isn't affiliated with or endorsed by Twitch.

---

## For developers

The app is built with Electron, React and TypeScript, and uses [Streamlink](https://streamlink.github.io) to find stream addresses.

```bash
npm install
cp .env.example .env    # add your Twitch app's Client ID (a "Public" app, no secret)
npm run start
```

Architecture notes, project rules and the remaining commands are in [AGENTS.md](AGENTS.md).

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and how pull requests work.

---

## License

[MIT](LICENSE): free to use, change and share, including for commercial use.

*The screenshots show public broadcasts from the PGL, ESL (Dota 2, StarCraft II), Games Done Quick and speedrun channels on Twitch. They're only examples of the app in use. Chat, account names and followed channels are blurred or replaced.*
