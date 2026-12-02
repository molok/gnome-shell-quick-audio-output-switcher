# Quick Audio Output Switcher

Estensione per GNOME Shell 50 che aggiunge al top panel un'icona con l'output
audio attivo e un menu per cambiare rapidamente dispositivo.

## Cosa fa

- L'icona nel pannello rappresenta il dispositivo attivo: cuffie, monitor
  HDMI/DisplayPort, casse, Bluetooth, ecc. Per le casse viene usata un'icona
  dedicata a forma di cassa, perché nel tema GNOME/Yaru l'icona standard
  degli speaker è praticamente identica a quella del volume.
- Un click apre l'elenco degli output disponibili, con una spunta su quello
  attivo; selezionandone un altro l'audio viene spostato subito.
- Lo scroll del mouse sopra l'icona cambia output senza aprire il menu:
  rotella giù = output successivo, rotella su = precedente (in modo ciclico).
- L'icona e la lista si aggiornano automaticamente anche quando l'output viene
  cambiato dalle Impostazioni di sistema o quando si collegano/scollegano
  cuffie e monitor.
- In fondo al menu c'è una scorciatoia alle Impostazioni audio di GNOME.

Lo scroll sopra l'icona viene consumato dal bottone (`Clutter.EVENT_STOP`),
quindi ha priorità su gestori di scroll a livello di pannello come
**Top Panel Workspace Scroll** (`scroll-workspaces@gfxmonk.net`): sopra
l'icona si cambia output, sul resto del pannello si cambiano i workspace come
prima.

GNOME Shell ha già una selezione dell'output nel menu del toggle **Suono**
delle Quick Settings; questa estensione la rende visibile come icona dedicata
nel pannello. La lista dei dispositivi e le icone sono le stesse usate da
GNOME: vengono lette da **Gvc** (`Gvc.MixerUIDevice.get_gicon()`), quindi per
le cuffie viene mostrato `audio-headphones-symbolic`, per l'HDMI
`video-display-symbolic`, e così via.

## Requisiti

- GNOME Shell 50
- PipeWire/WirePlumber o PulseAudio (Gvc usa il protocollo PulseAudio)

## Installazione

Dal direttorio del progetto:

```sh
make install
make enable
```

`make install` crea un symlink in
`~/.local/share/gnome-shell/extensions/quick-audio-output-switcher@local`;
`make enable` aggiunge l'estensione alla lista delle estensioni abilitate.

Su Wayland un'estensione appena installata non viene caricata nella sessione
corrente: fai logout/login. Dopo il login verifica lo stato con:

```sh
gnome-extensions info quick-audio-output-switcher@local
```

Se compare `State: ACTIVE`, l'estensione è in esecuzione. In alternativa puoi
abilitarla/disabilitarla dall'app **Estensioni** di GNOME.

## Disinstallazione

```sh
make disable
make uninstall
```

## Sviluppo

Il progetto è un'estensione GNOME Shell in ESM (GNOME 45+). I file principali
sono:

- `metadata.json` — descrizione e versione della shell supportata
- `extension.js` — indicatore nel pannello, menu e integrazione con Gvc
- `icons/audio-speakers-cabinet-symbolic.svg` — icona dedicata per le casse
- `Makefile` — installazione tramite symlink e creazione dello zip

Per creare un archivio installabile:

```sh
make zip
```

## Licenza

GPL-2.0-or-later. Vedi `LICENSE`.
