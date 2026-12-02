UUID := quick-audio-output-switcher@local
EXTENSION_DIR := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
SOURCES := metadata.json extension.js
ICONS := icons/audio-speakers-cabinet-symbolic.svg

.PHONY: all zip install uninstall enable disable clean

all: zip

zip: $(UUID).zip

$(UUID).zip: $(SOURCES) $(ICONS) LICENSE README.md
	rm -f $@
	zip $@ $(SOURCES) $(ICONS) LICENSE README.md

install:
	mkdir -p $(dir $(EXTENSION_DIR))
	ln -sfn $(CURDIR) $(EXTENSION_DIR)

uninstall:
	rm -f $(EXTENSION_DIR)

enable:
	@current="$$(gsettings get org.gnome.shell enabled-extensions)"; \
	if echo "$$current" | grep -q -- "$(UUID)"; then \
		echo "Extension already enabled"; \
	elif [ "$$current" = "[]" ] || [ "$$current" = "@as []" ]; then \
		gsettings set org.gnome.shell enabled-extensions "['$(UUID)']"; \
		echo "Extension enabled"; \
	else \
		gsettings set org.gnome.shell enabled-extensions \
			"$$(echo "$$current" | sed "s/]$$/, '$(UUID)']/")"; \
		echo "Extension enabled"; \
	fi
	@echo "On Wayland the extension is loaded at the next login."

disable:
	@current="$$(gsettings get org.gnome.shell enabled-extensions)"; \
	new="$$(echo "$$current" | \
		sed -e "s/'$(UUID)', //" \
		    -e "s/, '$(UUID)'//" \
		    -e "s/'$(UUID)'//")"; \
	if [ "$$new" != "$$current" ]; then \
		gsettings set org.gnome.shell enabled-extensions "$$new"; \
		echo "Extension disabled"; \
	else \
		echo "Extension was not enabled"; \
	fi
	@gnome-extensions disable $(UUID) >/dev/null 2>&1 || true

clean:
	rm -f $(UUID).zip
