# Game Shortcut Patcher

Game Shortcut Patcher maps non-Steam shortcuts to native Steam application data. Mappings, preservation intent,
and lifetime playtime are stored locally by the Decky backend under its settings directory. Lifetime playtime is
captured after mapped shortcut sessions and is not uploaded to Steam Cloud or restored automatically on another
device.

## Preserved mappings

After a mapped shortcut disappears, open `Manage mappings` in the plugin panel and choose `Add to Steam`.
The explicit preservation action creates or verifies a zero-depot, zero-disk-usage manifest in the standard
native `~/.local/share/Steam/steamapps` directory or the Flatpak
`~/.var/app/com.valvesoftware.Steam/data/Steam/steamapps` directory before enabling the mapping's Steam
preservation intent. Steam may need a library refresh or restart before the native page appears. The mapping uses
the real Steam AppID, so Steam continues to show its normal ownership action such as Purchase. It does not install
files, grant ownership, launch the game, upload playtime, or unlock official Steam achievements.

Steam may classify the zero-depot `StateFlags = 4` mapping as installed. The management page therefore
does not promise that an installed-only filter excludes preserved mappings. Before removal, the plugin checks
for its `__gsp_saved_` marker. A manifest without that marker is left untouched.

GSP uses one local dataset for mappings and preservation state. Multi-account isolation is unsupported. Switching
Steam accounts may make a mapped shortcut appear absent. A source shortcut returning, the destination becoming subscribed,
or a manifest conflict suspends or relinquishes presentation.

To roll back safely, remove each preserved mapping from `Manage mappings` while the same Steam
library is available, wait for Steam to refresh, then uninstall or downgrade the plugin. Ordinary
plugin unload only removes runtime injections and does not delete manifests.
