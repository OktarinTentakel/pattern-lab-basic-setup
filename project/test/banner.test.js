/*
 * ~TESTS: BANNER~
 *
 * The project name as ASCII art, wrapped to the width the start-up banner gives it.
 */



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {drawTitle} from '../tasks/banner.js';



//###[ HELPERS ]########################################################################################################

function measure(rows){
	return Math.max(...rows.map(row => row.length));
}



//###[ TESTS ]##########################################################################################################

test('draws a short name as one block of figlet rows', t => {
	const rows = drawTitle('demo', 60);

	t.deepEqual(rows, [
		'     _',
		'  __| |___ _ __  ___',
		' / _` / -_) \'  \\/ _ \\',
		' \\__,_\\___|_|_|_\\___/',
	]);
});



test('rows carry no trailing spaces', t => {
	t.true(drawTitle('a b c', 80).every(row => row === row.trimEnd()));
});



test('wraps at word boundaries, keeping every row within the width', t => {
	const
		wrapped = drawTitle('pattern lab', 40),
		lastWord = drawTitle('lab', 40)
	;

	t.true(measure(wrapped) <= 40);
	t.deepEqual(wrapped.slice(-lastWord.length), lastWord);
	t.deepEqual(wrapped.slice(0, -lastWord.length), drawTitle('pattern', 40));
});



test('splits a word wider than the width between its letters', t => {
	const rows = drawTitle('internationalization', 30);

	t.true(measure(rows) <= 30);
	t.true(rows.length > drawTitle('internationalization', 500).length);
});



test('draws nothing for an empty or blank name', t => {
	t.deepEqual(drawTitle('', 80), []);
	t.deepEqual(drawTitle('   ', 80), []);
});
