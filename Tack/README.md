# Tack

DeskPins for macOS: keep any window above all the others. A menu-bar app.

- **⌃⌥P** pins the frontmost window; **⌃⌥⇧P** lets you click the window to pin.
- A pinned window stays visible on top, you can click into it and drag it; **⌥-scroll** changes its opacity; the red pin on its top edge unpins it.

macOS doesn't let one app change another app's window level, so Tack shows a live mirror of the pinned window (ScreenCaptureKit) above the others. It needs **Screen Recording** and **Accessibility** permissions, which it asks for on first use.

Executable only (Swift). macOS 14 or later, Apple Silicon and Intel.

## Install

Download the zip, unzip it and drag the app to **Applications**.

The app is not notarized by Apple (no developer certificate), so macOS blocks it on first launch. Either right-click the app → **Open** → **Open**, or, if macOS only offers "Move to Trash", go to **System Settings → Privacy & Security** and click **Open Anyway**. From a terminal you can also run:

```bash
xattr -dr com.apple.quarantine /Applications/
Tack.app
```
