# Aiguillage

Node-based audio patch bay for macOS. Every app (with its windows), every audio input and every audio output is a node; draw cables to decide where each app's sound goes, with a gain and a level meter per cable. Routing an app to an output can mute it everywhere else ("exclusive"). No audio driver to install: it uses macOS's own process taps. Interface in French.

Executable only (Swift). macOS 14.2 or later, Apple Silicon and Intel. It asks for permission to capture system audio on first use.

## Install

Download the zip, unzip it and drag the app to **Applications**.

The app is not notarized by Apple (no developer certificate), so macOS blocks it on first launch. Either right-click the app → **Open** → **Open**, or, if macOS only offers "Move to Trash", go to **System Settings → Privacy & Security** and click **Open Anyway**. From a terminal you can also run:

```bash
xattr -dr com.apple.quarantine /Applications/
Aiguillage.app
```
