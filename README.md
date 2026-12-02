# Quick Audio Output Switcher

A GNOME Shell 50 extension that adds a top-panel icon showing the current audio
output, with a menu to switch output devices quickly.

Repository: https://github.com/molok/gnome-shell-quick-audio-output-switcher

## Features

- The panel icon reflects the active output device: headphones,
  HDMI/DisplayPort, speakers, Bluetooth, and so on. Speakers use a dedicated
  cabinet icon because the standard GNOME/Yaru speaker icon is practically
  identical to the volume icon.
- Click the icon to open the list of available outputs, with a check mark on
  the active one. Selecting another device moves audio immediately.
- Scroll over the icon to switch outputs without opening the menu: scroll
  down selects the next output, scroll up the previous one, wrapping around
  at the ends.
- The icon and the device list update automatically when the output is
  changed from GNOME Settings, or when headphones or monitors are
  plugged/unplugged.
- A shortcut to GNOME's Sound Settings is available at the bottom of the menu.

Scroll events over the icon are consumed by the button
(`Clutter.EVENT_STOP`), so they take priority over panel-level scroll handlers
such as **Top Panel Workspace Scroll** (`scroll-workspaces@gfxmonk.net`).
Scrolling over the icon switches audio output; scrolling elsewhere on the
panel still switches workspaces as before.

GNOME Shell already provides output selection in the **Sound** quick settings
menu. This extension exposes it as a dedicated panel icon. The device list and
icons come from Gvc (`Gvc.MixerUIDevice.get_gicon()`), so headphones use
`audio-headphones-symbolic`, HDMI uses `video-display-symbolic`, and so on.

## Requirements

- GNOME Shell 50
- PipeWire/WirePlumber or PulseAudio (Gvc uses the PulseAudio protocol)

Tested on GNOME Shell 50.1 on Wayland.

## Installation

From the project directory:

```sh
make install
make enable
```

`make install` creates a symlink in
`~/.local/share/gnome-shell/extensions/quick-audio-output-switcher@local`;
`make enable` adds the extension to the enabled extensions list.

On Wayland a newly installed extension is not loaded into the current
session: log out and back in. After logging in, check its state with:

```sh
gnome-extensions info quick-audio-output-switcher@local
```

If it reports `State: ACTIVE`, the extension is running. You can also
enable/disable it from the GNOME Extensions app.

## Uninstallation

```sh
make disable
make uninstall
```

## Development

This is a GNOME Shell ESM extension (GNOME 45+). The main files are:

- `metadata.json` — extension metadata and supported Shell version
- `extension.js` — panel indicator, menu, scroll handling and Gvc integration
- `icons/audio-speakers-cabinet-symbolic.svg` — dedicated speaker output icon
- `Makefile` — symlink installation and zip packaging

Build an installable archive with:

```sh
make zip
```

## License

GPL-2.0-or-later. See `LICENSE`.
