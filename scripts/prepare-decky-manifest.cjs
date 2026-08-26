const fs = require('node:fs');
const path = require('node:path');

const manifestPath = path.resolve(__dirname, '../package/game-shortcut-patcher/plugin.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const flags = Array.isArray(manifest.flags) ? manifest.flags.filter((flag) => flag !== 'debug') : [];

if (process.env.GSP_DECKY_DEBUG === '1') flags.push('debug');
if (flags.length > 0) manifest.flags = flags;
else delete manifest.flags;

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
