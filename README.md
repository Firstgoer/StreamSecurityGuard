# StreamSecurityGuard

**English** | [Русский](README.ru.md)

**Watch up to 20 Twitch streams at once, like a security guard watching a wall of cameras.**

StreamSecurityGuard is a desktop app for people who follow lots of live channels at the same time: tournament days with several matches, a group of friends streaming together, or just keeping an eye on the channels you love. Pick one stream to focus on, keep the rest running around it, and swap between them with a single click.

![Six live streams in a grid](docs/screenshots/grid.jpg)

---

## What you can do

- **Watch up to 20 streams at once.** Every stream plays on its own, so one slow stream doesn't drag down the others.
- **Focus on one stream.** Click any stream to make it the big "main" one. The others shrink into a row or an L-shape around it, depending on how many you have.
- **Get a quick look without switching.** Hold the right mouse button on a small stream to blow it up temporarily. Let go and it shrinks back.
- **Control the sound your way.** Hear several streams at once and mix their volumes, or hear only one stream at a time.
- **Open the chat** of the main stream in a side panel. It includes 7TV emotes.
- **Choose the picture quality** for each stream separately: Best, 1080p60, 720p, down to Worst. The app can remember your choice for each channel.
- **Save lists of streams.** For example, save "Tournament day" and "Friends" as lists, then switch between them in one click.
- **Paste a whole list at once.** Paste channel names or Twitch links, one per line, and they all load together.
- **Pick up where you left off.** When you reopen the app, your streams, layout, sound settings and paused streams come back.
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

Updates download in the background, with progress next to the version number at the top left. When a new version is ready, click **Restart to update** there and the app restarts into it. The app never restarts on its own: if you just close it, the update installs while it's closed and you get the new version next time.

### macOS and Linux

There's no ready-made installer yet. You need to:

1. Install the free video helper **Streamlink**. On a Mac with [Homebrew](https://brew.sh), run `brew install streamlink`.
2. Build the app yourself (see [For developers](#for-developers)).

If the app can't find Streamlink, a red banner at the top says *"Streamlink not found — streams will not play."*

### Adding your first streams

The first time you open the app, an **Add streams** window appears. Give the list a name, paste channel names or Twitch links (one per line), and click **Import & Load**.

<p align="center"><img src="docs/screenshots/import-list.jpg" alt="The Add streams window with six channels entered" width="420"></p>

You can always add more later:

- **Settings → Import** pastes in another list.
- **Edit Streams** (press `E`) lets you change or fill individual slots. Click the TV icon next to an empty slot, then type a channel name. If you've connected Twitch, you can also tick channels you follow that are live right now.

<p align="center"><img src="docs/screenshots/add-stream-following.jpg" alt="The Add Stream panel listing followed channels, live and offline (shown in Russian)" width="520"><br><sub>With Twitch connected, the channels you follow are listed: live ones at the top, offline ones below. (Shown in Russian; channel names are examples.)</sub></p>

---

## Watching

### The grid and the main stream

When no stream is selected, every stream gets the same size. **Click any stream** to make it the main one. It becomes large and the rest line up around it. To go back to the even grid, **double-click the main stream**, press `D`, or click the grid button on the main stream.

![One large main stream with five smaller streams below](docs/screenshots/main-stream.jpg)

Move the mouse over a stream to show its buttons:

| Button | What it does |
|---|---|
| Grid | Go back to the even grid (main stream only) |
| Speaker | Mute or unmute. Hover over it to show a volume slider |
| Speech bubble | Open or close chat (main stream only) |
| Pause / Play | Pause the stream, or carry on playing |
| Circular arrow | Reload the stream if it froze |
| Sliders | Choose the picture quality |

The bottom right of the main stream also shows a small **Stream stats** box with viewer count and uptime (when Twitch is connected) and the stream's delay.

![The Stream stats box with viewers and uptime above the stream's buttons (video blurred)](docs/screenshots/stream-stats.jpg)

### Quick look

**Hold the right mouse button** on a small stream to enlarge it over everything else. Let go and it goes back to its spot. It's handy for checking a moment without rearranging your layout.

![A small chess stream temporarily enlarged in the middle of the window](docs/screenshots/magnify.jpg)

### Picture quality

Click the sliders button on any stream to choose its quality. The list shows what that channel actually offers. Lower quality uses less internet and computer power, which helps when you're watching many streams.

![The quality menu open on the main stream](docs/screenshots/quality.jpg)

### Chat

Press `C`, or click the speech bubble on the main stream, to open its Twitch chat beside the streams. The chat always follows whichever stream is the main one.

![The main stream with its Twitch chat open on the right](docs/screenshots/chat.jpg)

### Sound

There are two sound modes, which you choose in Settings:

- **Multi:** any number of streams can play sound at once. Mute or unmute each one separately and set each volume.

  <img src="docs/screenshots/volume.jpg" alt="The volume slider above a stream's speaker button" width="440">
- **Single:** only one stream plays sound at a time. Choosing a stream's sound switches every other stream off.

---

## Keyboard and mouse controls

Press `?` at any time to see this list inside the app.

![The Controls help screen](docs/screenshots/controls.jpg)

### Keyboard

| Key | What it does |
|---|---|
| `?` | Show or hide the controls help |
| `Esc` | Close the help or the Settings panel |
| `E` | Open or close **Edit Streams** |
| `C` | Show or hide the chat |
| `M` | Mute or unmute the main stream (**Single** mode: make it the only stream with sound) |
| `R` | Reload the main stream |
| `D` | Deselect the main stream and go back to the even grid |

Shortcuts don't work while you're typing in a text box.

### Mouse

| Action | What it does |
|---|---|
| Click a small stream | Make it the main stream |
| Double-click the main stream | Go back to the even grid |
| Hold right-click on a small stream | Enlarge it for a quick look (let go to dismiss) |
| Middle-click a small stream | Mute or unmute it (**Single** mode: make it the sound source) |
| Right-click the main stream | Mute or unmute it (**Single** mode: make it the sound source) |
| Hover over the main stream | Show: Grid, Sound, Chat, Pause, Reload, Quality |
| Hover over a small stream | Show: Sound, Pause, Reload, Quality |

### Top bar

At the top right there are three buttons:

- **Pin:** keep the window above all other windows.
- **?:** open the controls help.
- **Gear:** open Settings.

The top bar also shows how many streams are live or paused, the app version, and update notices.

---

## Edit Streams

Press `E`, or open **Settings → Edit Streams**, to manage your slots:

- Use **−** and **+** to choose how many slots you want, from 1 to 20.
- Click the red **×** to remove a stream from its slot.
- Click the TV icon on an empty slot to add a stream there.

![The Edit Streams window listing six channels](docs/screenshots/edit-streams.jpg)

---

## Settings

Click the gear icon in the top right corner.

<table align="center"><tr>
<td align="center"><img src="docs/screenshots/settings.jpg" alt="The Settings panel in English" width="330"><br><sub>English</sub></td>
<td align="center"><img src="docs/screenshots/russian.jpg" alt="The Settings panel in Russian, with a Twitch account connected" width="330"><br><sub>Russian, with Twitch connected</sub></td>
</tr></table>

| Setting | What it does |
|---|---|
| **Language** | Switch between English (EN) and Russian (RU). |
| **Edit Streams** | Open the slot editor (same as pressing `E`). |
| **Default quality** | The quality new streams start at. |
| **Audio mode** | **Multi** (many streams with sound) or **Single** (one stream with sound at a time). |
| **Playback stats** | Show technical details on each stream: buffer and internet speed. |
| **Low latency** | Get closer to real time, with less delay behind the streamer. Reload the streams afterwards for it to apply. |
| **Hardware Acceleration** | Let your graphics card help play video. Turn it off if streams flicker or show black. The app needs a restart to apply it. |
| **Quality memory** | Shows how many channels have a remembered quality. **Clear all** forgets them. |
| **Save pause state** | Keep paused streams paused after you restart the app. |
| **Save quality state** | Remember the quality you picked for each channel. |
| **Twitch Account** | Connect or disconnect your Twitch account (see below). |
| **Add List** | Type a name and click **Save** to store the streams on screen as a list. **Import** pastes in a new list. |
| **Lists** | Your saved lists. Click one to load it (the app asks you to confirm), use the pencil to rename it, or the bin to delete it. The green dot shows which list is open. |

### Connecting your Twitch account (optional)

You don't need an account to watch. Connecting one adds your **followed channels** (live and offline) when you add streams, plus **viewer counts and uptime** for each stream.

1. In Settings, click **Connect Twitch**.
2. The app shows a short code. Copy it with the copy button, then click **Open twitch.tv/activate** to open the Twitch page in your browser. A second copy button copies the page link, which is handy if you're signed in to Twitch in a different browser.

   <img src="docs/screenshots/connect-twitch.jpg" alt="The activation code with copy buttons and the Open twitch.tv/activate button" width="380">

3. On the Twitch page, enter or check the code and click **Authorize**. The app finishes connecting by itself.

Once you're connected, Settings shows your Twitch name:

<img src="docs/screenshots/settings-connected.jpg" alt="The Twitch Account section showing a connected account and a Logout button" width="380">

The app never sees your Twitch password. To disconnect, click **Logout**.

---

## Frequently asked questions

**A stream shows "offline".**
That channel isn't live right now. The slot keeps the channel, so you can reload it later with the reload button or `R`.

**A stream shows "network error" or froze.**
Click the reload button on it, or press `R` if it's the main stream.

**The streams stutter when I watch a lot of them.**
Lower the quality of the small streams. Each stream remembers its own quality. Turning **Hardware Acceleration** on or off in Settings can also help, depending on your computer.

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

*The screenshots show public broadcasts from the ESL, PGL, VALORANT Americas, Chess.com and speedrun channels on Twitch. They're only examples of the app in use.*
