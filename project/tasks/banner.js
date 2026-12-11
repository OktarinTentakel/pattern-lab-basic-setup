/*
 * ~BANNER~
 *
 * Draws the project's name as ASCII art for the start-up banner, wrapped into rows of blocks where it gets too wide.
 */



//###[ IMPORTS ]########################################################################################################

import figlet from 'figlet';



//###[ CONSTANTS ]######################################################################################################

const
	// the font of the "PL" logo in the Makefile's help
	FONT = 'Small',
	// wraps after spaces, hyphens, underscores and dots, keeping them on the line they end
	WORD_PATTERN = /[^\s\-_.]+[\s\-_.]*|[\s\-_.]+/g
;



//###[ HELPERS ]########################################################################################################

// figlet's rows without trailing spaces and without the empty row it keeps for descenders, where nothing uses it
function drawRows(text){
	const rows = figlet.textSync(text.trim(), {font : FONT}).split('\n').map(row => row.trimEnd());

	return (rows.at(-1) === '') ? rows.slice(0, -1) : rows;
}



function measure(rows){
	return Math.max(...rows.map(row => row.length));
}



//###[ EXPORTS ]########################################################################################################

/**
 * Draws a text as ASCII art, as many words per block as fit the width. A single word wider than that is split
 * between its letters.
 *
 * @param {String} text - the text to draw
 * @param {Number} maxWidth - the most columns a row may take
 * @returns {String[]} the rows to print, the blocks one below the other
 *
 * @example
 * drawTitle('demo', 60);
 * // => ['     _', '  __| |___ _ __  ___', ' / _` / -_) \'  \\/ _ \\', ' \\__,_\\___|_|_|_\\___/']
 */
export function drawTitle(text, maxWidth){
	const
		blocks = [],
		pieces = (`${text}`.match(WORD_PATTERN) ?? [])
			.flatMap(word => (measure(drawRows(word)) > maxWidth) ? [...word] : [word])
	;

	let line = '';
	pieces.forEach(piece => {
		if( (line.trim() !== '') && (measure(drawRows(`${line}${piece}`)) > maxWidth) ){
			blocks.push(drawRows(line));
			line = '';
		}

		line += piece;
	});

	if( line.trim() !== '' ){
		blocks.push(drawRows(line));
	}

	return blocks.flat();
}
