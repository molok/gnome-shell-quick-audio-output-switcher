// SPDX-License-Identifier: GPL-2.0-or-later
//
// Quick Audio Output Switcher
// A small GNOME Shell extension that puts the current audio output device
// in the top panel and lets you switch between output devices from a menu.
//
// The device list and icons come from Gvc, the same library used by GNOME
// Shell's built-in sound menu, so headphones, HDMI, Bluetooth, etc. keep
// the icons chosen by GNOME itself. The only exception is "Speakers":
// themes draw the generic speaker icon exactly like the volume icon, so
// this extension ships a small speaker-cabinet icon instead.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';
import Gvc from 'gi://Gvc';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const FALLBACK_ICON_NAME = 'audio-card-symbolic';
const SOUND_SETTINGS_APP = 'gnome-sound-panel.desktop';
const SPEAKERS_ICON_PATH = 'icons/audio-speakers-cabinet-symbolic.svg';

/**
 * Check whether Gvc is describing a plain speaker output. GNOME themes
 * render that icon the same as the volume icon, so we replace it.
 *
 * @param {Gvc.MixerUIDevice} device an output device
 * @returns {boolean} true for speaker outputs
 */
function isSpeakersDevice(device) {
    const gicon = device?.get_gicon?.();
    return (gicon instanceof Gio.ThemedIcon &&
            gicon.get_names().includes('audio-speakers')) ||
        device?.icon_name === 'audio-speakers';
}

/**
 * Return a symbolic icon for the panel when the device's icon has one.
 * Gvc returns full-color names first (e.g. "audio-headphones"), and the
 * symbolic variant later; the panel convention is to use the symbolic one.
 *
 * @param {Gvc.MixerUIDevice} device an output device
 * @param {Gio.Icon} speakersIcon icon to use for speaker outputs
 * @returns {Gio.Icon} the icon to show in the panel
 */
function getPanelIcon(device, speakersIcon) {
    if (isSpeakersDevice(device))
        return speakersIcon;

    const gicon = device?.get_gicon?.();
    if (!gicon)
        return Gio.ThemedIcon.new(FALLBACK_ICON_NAME);

    if (!(gicon instanceof Gio.ThemedIcon))
        return gicon;

    const names = gicon.get_names();
    const symbolicName = names.find(name => name.endsWith('-symbolic'));
    if (!symbolicName)
        return gicon;

    return Gio.ThemedIcon.new_from_names([symbolicName, ...names]);
}

/**
 * Device label in the same style used by GNOME Shell's sound menu:
 * "Description – Origin".
 *
 * @param {Gvc.MixerUIDevice} device an output device
 * @returns {string} the label
 */
function getDeviceLabel(device) {
    const {description, origin} = device;
    return origin ? `${description} – ${origin}` : description;
}

const AudioOutputIndicator = GObject.registerClass(
class AudioOutputIndicator extends PanelMenu.Button {
    _init(speakersIcon) {
        super._init(0.0, 'Quick Audio Output Switcher', false);

        this._speakersIcon = speakersIcon;
        this._deviceItems = new Map();
        this._activeId = null;
        this._defaultSink = null;
        this._sinkPortSignalId = 0;
        this._scrollAccumulator = 0;

        this._icon = new St.Icon({
            style_class: 'system-status-icon',
            gicon: Gio.ThemedIcon.new(FALLBACK_ICON_NAME),
        });
        this.add_child(this._icon);
        this.accessible_name = 'Audio output';

        // Consume scroll events on the button so the panel never sees them.
        // This gives audio switching priority over panel-level scroll
        // handlers such as the "Top Panel Workspace Scroll" extension.
        this.connect('scroll-event', (_actor, event) => this._onScroll(event));
        this.connect('leave-event', () => {
            this._scrollAccumulator = 0;
            return Clutter.EVENT_PROPAGATE;
        });

        this._deviceSection = new PopupMenu.PopupMenuSection();
        this.menu.addMenuItem(this._deviceSection);

        this._emptyItem = new PopupMenu.PopupMenuItem('No audio output devices', {
            reactive: false,
            can_focus: false,
        });
        this._emptyItem.visible = false;
        this._deviceSection.addMenuItem(this._emptyItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addSettingsAction('Sound Settings', SOUND_SETTINGS_APP);

        this._control = new Gvc.MixerControl({
            name: 'Quick Audio Output Switcher',
        });
        this._control.connectObject(
            'state-changed', () => this._onStateChanged(),
            'output-added', (_control, id) => this._addDevice(id),
            'output-removed', (_control, id) => this._removeDevice(id),
            'active-output-update', (_control, id) => this._setActiveDevice(id),
            'default-sink-changed', () => this._readDefaultSink(),
            this);
        this._control.open();

        this._syncEmptyState();
    }

    _onStateChanged() {
        if (this._control.get_state() === Gvc.MixerControlState.READY)
            this._readDefaultSink();
        else
            this._clearDevices();
    }

    _readDefaultSink() {
        this._disconnectDefaultSink();

        this._defaultSink = this._control.get_default_sink();

        // While an output change is in flight Gvc briefly reports a null
        // default sink, then the real one. Keep the current icon in that
        // window instead of falling back to the generic icon.
        if (!this._defaultSink)
            return;

        // A port change (for example plugging in headphones) can change
        // which Gvc UI device is active without changing the sink.
        this._sinkPortSignalId = this._defaultSink.connect('notify::port',
            () => this._syncActiveFromSink());

        this._syncActiveFromSink();
    }

    _syncActiveFromSink() {
        if (!this._defaultSink)
            return;

        const device = this._control.lookup_device_from_stream(this._defaultSink);

        // The stream-to-device mapping can lag behind the signals during a
        // switch; an unresolved lookup is not proof that nothing is active,
        // so keep showing the current device until it resolves.
        if (device)
            this._setActiveDevice(device.get_id());
    }

    _onScroll(event) {
        const direction = event.get_scroll_direction();
        let step = 0;

        if (direction === Clutter.ScrollDirection.UP) {
            step = -1;
        } else if (direction === Clutter.ScrollDirection.DOWN) {
            step = 1;
        } else if (direction === Clutter.ScrollDirection.SMOOTH) {
            let [, dy] = event.get_scroll_delta();
            if (event.get_scroll_flags() & Clutter.ScrollFlags.INVERTED)
                dy *= -1;

            this._scrollAccumulator += dy;

            // Avoid switching for every tiny touchpad event.
            if (Math.abs(this._scrollAccumulator) < 0.5)
                return Clutter.EVENT_STOP;

            step = this._scrollAccumulator > 0 ? 1 : -1;
        }

        this._scrollAccumulator = 0;
        this._stepOutput(step);

        // Consume the event even with a single/no output device, so it
        // never reaches panel-level scroll handlers.
        return Clutter.EVENT_STOP;
    }

    _stepOutput(step) {
        if (step === 0)
            return;

        const ids = [...this._deviceItems.keys()].filter(id => id > 0);
        if (ids.length <= 1)
            return;

        let index = ids.indexOf(this._activeId);
        if (index < 0)
            index = step > 0 ? -1 : 0;

        const nextId = ids[(index + step + ids.length) % ids.length];
        const device = this._control.lookup_output_id(nextId);
        if (!device)
            return;

        this._control.change_output(device);

        // Give immediate feedback; Gvc confirms with active-output-update.
        this._setActiveDevice(nextId);
    }

    _addDevice(id) {
        if (id <= 0 || this._deviceItems.has(id))
            return;

        const device = this._control.lookup_output_id(id);
        if (!device)
            return;

        // Use the same icon as the panel, so menu and panel always agree.
        const icon = getPanelIcon(device, this._speakersIcon);
        const item = new PopupMenu.PopupImageMenuItem(
            getDeviceLabel(device), icon);
        item.connect('activate', () => {
            const dev = this._control.lookup_output_id(id);
            if (dev)
                this._control.change_output(dev);
        });

        this._deviceItems.set(id, item);
        this._deviceSection.addMenuItem(item);

        this._updateOrnaments();
        this._syncEmptyState();

        if (id === this._activeId)
            this._updatePanelIcon();
    }

    _removeDevice(id) {
        const item = this._deviceItems.get(id);
        if (!item)
            return;

        this._deviceItems.delete(id);
        item.destroy();

        if (id === this._activeId) {
            this._activeId = null;
            this._updatePanelIcon();
        }

        this._syncEmptyState();
    }

    _clearDevices() {
        this._disconnectDefaultSink();

        for (const item of this._deviceItems.values())
            item.destroy();
        this._deviceItems.clear();

        this._activeId = null;
        this._updatePanelIcon();
        this._syncEmptyState();
    }

    _setActiveDevice(id) {
        this._activeId = id > 0 ? id : null;
        this._updateOrnaments();
        this._updatePanelIcon();
    }

    _updateOrnaments() {
        for (const [id, item] of this._deviceItems) {
            item.setOrnament(id === this._activeId
                ? PopupMenu.Ornament.CHECK
                : PopupMenu.Ornament.NONE);
        }
    }

    _updatePanelIcon() {
        const device = this._activeId !== null
            ? this._control.lookup_output_id(this._activeId)
            : null;

        // Reassigning an equivalent gicon would make St discard the current
        // texture and start a new asynchronous load, so only set it when the
        // icon actually changes.
        const icon = getPanelIcon(device, this._speakersIcon);
        if (!this._icon.gicon?.equal(icon))
            this._icon.gicon = icon;

        this.accessible_name = device
            ? `Audio output: ${getDeviceLabel(device)}`
            : 'Audio output';
    }

    _syncEmptyState() {
        this._emptyItem.visible = this._deviceItems.size === 0;
    }

    _disconnectDefaultSink() {
        if (this._defaultSink && this._sinkPortSignalId) {
            this._defaultSink.disconnect(this._sinkPortSignalId);
            this._sinkPortSignalId = 0;
        }
        this._defaultSink = null;
    }

    destroy() {
        this._disconnectDefaultSink();

        this._control?.disconnectObject(this);
        this._control?.close();
        this._control = null;

        this._deviceItems.clear();

        super.destroy();
    }
});

export default class QuickAudioOutputSwitcherExtension extends Extension {
    enable() {
        const speakersIconFile = this.dir.get_child(SPEAKERS_ICON_PATH);
        const speakersIcon = Gio.FileIcon.new(speakersIconFile);

        this._indicator = new AudioOutputIndicator(speakersIcon);

        // Place the icon immediately before the quick settings menu, next
        // to the system status icons.
        const quickSettings = Main.panel.statusArea.quickSettings?.container;
        const parent = quickSettings?.get_parent();
        let position = 1;
        if (parent) {
            const index = parent.get_children().indexOf(quickSettings);
            if (index >= 0)
                position = index;
        }

        Main.panel.addToStatusArea(this.uuid, this._indicator, position, 'right');
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
