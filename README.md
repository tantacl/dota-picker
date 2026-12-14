# Dota Hero Picker

Randomly pick any number of Dota 2 heroes (all 128 as of patch 7.42, including Bex & Bogg).

**Open it:** https://tantacl.github.io/dota-picker/

- **Hero roles:** filter by minimum score (out of 5) for Carry, Support, Nuker, Disabler, Durable, Escape, Pusher and Initiator. A hero must meet every role you set.
- **Ranked positions:** pick any of Safe Lane, Mid, Off Lane, Roaming Support and Hard Support. A hero qualifies if it can play *any* of them (score at or above the "playable" threshold, 3 by default).
- **Weights:** every hero starts at 1 (equal chance). Raise, lower or set to 0 to exclude.
- **Your picks:** choose 1-5 slots (2 by default) and fill them with heroes you want. They're added to the end of every result, outlined in blue, and stay in the roll pool, so a hero can show up twice.
- Rolled heroes are drawn without replacement: a hero can't be rolled twice in one roll.
- If too few heroes match, the rest of the lineup is filled with the closest heroes, outlined in orange.
- Settings are saved in your browser.

## Install as a desktop app
Open the site in Chrome or Edge and click **Install the App** (or the install icon in the address bar). On a phone, use "Add to Home Screen".

## Data
`heroes.js` holds every hero's scores. Role scores start from Valve's official role levels (0-3, kept in the `valve` field), rescaled to 0-5 and adjusted for how heroes are played in 7.41/7.42. Edit the numbers there to tweak them.

Hero images are loaded from Valve's CDN. Not affiliated with Valve.
