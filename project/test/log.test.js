/*
 * ~TESTS: LOG~
 *
 * The tasks' log lines. They go through console.log, which the tests catch for the time of one synchronous call. The
 * deltas depend on the lines before, so the tests that write run serially, in their order here.
 */



//###[ IMPORTS ]########################################################################################################

import {stripVTControlCharacters} from 'node:util';

import test from 'ava';

import {log, formatTime} from '../tasks/log.js';



//###[ HELPERS ]########################################################################################################

// what one log call writes, without colors
function capture(fLog){
	const
		consoleLog = console.log,
		lines = []
	;

	console.log = (...args) => {
		lines.push(stripVTControlCharacters(args.join(' ')));
	};

	try {
		fLog();
	} finally {
		console.log = consoleLog;
	}

	return lines;
}



//###[ TESTS ]##########################################################################################################

test('formats a time with padded hours, minutes, seconds and milliseconds', t => {
	t.is(formatTime(new Date(2026, 0, 2, 3, 4, 5, 6)), '03:04:05.006');
	t.is(formatTime(new Date(2026, 0, 2, 23, 59, 59, 999)), '23:59:59.999');
});



test.serial('writes time, delta, level and message, the first line without a delta', t => {
	const [first] = capture(() => log.info('pattern lab | built'));
	const [second] = capture(() => log.warn('pattern lab | careful'));

	t.regex(first, /^\[\d{2}:\d{2}:\d{2}\.\d{3}\] {9}info : pattern lab \| built$/);
	t.regex(second, /^\[\d{2}:\d{2}:\d{2}\.\d{3}\] +\d+ms warn : pattern lab \| careful$/);
});



test.serial('writes errors at their own level', t => {
	t.regex(capture(() => log.error('scripts | broken'))[0], / error: scripts \| broken$/);
});



test.serial('writes neutral messages as they are', t => {
	t.deepEqual(capture(() => log.neutral('  banner\n  line')), ['  banner\n  line']);
});
