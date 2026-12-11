# Sift

Instant search over the name of every file and folder on your Mac, like "Everything" by voidtools on Windows. Results update on every keystroke in about 2 ms, even with ~2 million files indexed. The index stays up to date live as files change. Menu-bar app; **⌃⌥F** opens the search window from anywhere.

Executable only (Swift). macOS 14 or later, Apple Silicon and Intel.

To find files everywhere (Mail, Messages, other users' folders...), give it **Full Disk Access** in System Settings → Privacy & Security.

## Install

Download the zip, unzip it and drag the app to **Applications**.

The app is not notarized by Apple (no developer certificate), so macOS blocks it on first launch. Either right-click the app → **Open** → **Open**, or, if macOS only offers "Move to Trash", go to **System Settings → Privacy & Security** and click **Open Anyway**. From a terminal you can also run:

```bash
xattr -dr com.apple.quarantine /Applications/
Sift.app
```
