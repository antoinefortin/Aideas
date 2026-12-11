# Sillon

Downloads YouTube audio in the best quality actually available, with no needless re-encoding: it picks the best audio stream itself (audio-only, original language, Opus over AAC, highest bitrate), remuxes it losslessly, and adds clean tags and a square cover. Can also output FLAC, WAV, ALAC, MP3, M4A or Opus, and download several in parallel. Interface in French.

Executables only (Rust):
- **Sillon.app.zip**: the desktop app (Tauri). macOS, Apple Silicon.
- **sillon-cli-macos-arm64.zip**: the `sillon` command-line tool. Apple Silicon.

**Requires** [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org), which do the actual downloading and remuxing:

```bash
brew install yt-dlp ffmpeg
```

Keep yt-dlp up to date (`brew upgrade yt-dlp`): it is what follows YouTube's changes.

## Install

Download the zip, unzip it and drag the app to **Applications**.

The app is not notarized by Apple (no developer certificate), so macOS blocks it on first launch. Either right-click the app → **Open** → **Open**, or, if macOS only offers "Move to Trash", go to **System Settings → Privacy & Security** and click **Open Anyway**. From a terminal you can also run:

```bash
xattr -dr com.apple.quarantine /Applications/
Sillon.app
```

For the command-line tool, unzip it and run `xattr -d com.apple.quarantine sillon`, then `./sillon --help`.
