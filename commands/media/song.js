// language: JavaScript, file: commands/media/song.js
'use strict';
const play = require('./play');

module.exports = {
    name: 'song',
    aliases: ['audio', 'track','getsong'],
    category: 'media',
    desc: 'Alias for .play',
    usage: '.song <name>',
    async execute(sock, msg, args, ctx) {
        return play.execute(sock, msg, args, ctx);
    }
};