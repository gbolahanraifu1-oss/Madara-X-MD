const bug = require('../../lib/a2uiBug');
await bug.sendA2UIBug(sock, targetJid, bug.buildCycle(), { quoted: msg });