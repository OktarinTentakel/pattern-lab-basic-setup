/*
 * ~LOG~
 *
 * Log lines for the tasks: time, time since the previous line, level and message. Written through console.log,
 * because tasuku keeps console output above its animated task list; anything writing to stdout directly would tear
 * that list apart. Colors follow the terminal (and FORCE_COLOR), through Node's own util.styleText.
 *
 *     [14:03:27.512]   441ms warn : pattern lab | Could not find pattern referenced by atoms-missing
 *
 * `log.neutral()` writes a message as it is, without time, delta and level, for what is no event, like the start-up
 * banner; it takes no part in the deltas, so the next line measures from the last timed one.
 */



//###[ IMPORTS ]########################################################################################################

import {styleText} from 'node:util';



//###[ CONSTANTS ]######################################################################################################

const
	STYLES_BY_LEVEL = {
		info : 'cyan',
		warn : 'yellow',
		error : 'red',
	},
	LEVEL_WIDTH = 5,
	DELTA_WIDTH = 7
;



//###[ DATA ]###########################################################################################################

// when the last timed line was written, for the next line's delta; null until the first one
let previousLogTimeMs = null;



//###[ EXPORTS ]########################################################################################################

/**
 * Formats a time as the log shows it, for output that shares the log's look, like the watcher's recent events.
 *
 * @param {Date} date - the time to format
 * @returns {String} hours, minutes, seconds and milliseconds, e.g. `14:03:27.512`
 */
export function formatTime(date){
	const
		hours = `${date.getHours()}`.padStart(2, '0'),
		minutes = `${date.getMinutes()}`.padStart(2, '0'),
		seconds = `${date.getSeconds()}`.padStart(2, '0'),
		milliseconds = `${date.getMilliseconds()}`.padStart(3, '0')
	;

	return `${hours}:${minutes}:${seconds}.${milliseconds}`;
}



//###[ HELPERS ]########################################################################################################

// the first line has no predecessor, so its delta stays empty
function formatDelta(nowMs){
	const delta = (previousLogTimeMs === null) ? '' : `${nowMs - previousLogTimeMs}ms`;

	return delta.padStart(DELTA_WIDTH);
}



function write(level, message){
	const now = new Date();

	console.log([
		styleText('gray', `[${formatTime(now)}]`),
		styleText('gray', formatDelta(now.getTime())),
		`${styleText(STYLES_BY_LEVEL[level], level.padEnd(LEVEL_WIDTH))}: ${message}`,
	].join(' '));

	previousLogTimeMs = now.getTime();
}



//###[ LOG ]############################################################################################################

export const log = {
	neutral(message){
		console.log(message);
	},

	info(message){
		write('info', message);
	},

	warn(message){
		write('warn', message);
	},

	error(message){
		write('error', message);
	},
};
