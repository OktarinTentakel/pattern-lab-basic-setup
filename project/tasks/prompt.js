/*
 * ~PROMPT~
 *
 * Questions in the terminal, answered with Enter for the offered default. Runs before any task, since tasuku redraws
 * the terminal once the first task starts.
 */



//###[ IMPORTS ]########################################################################################################

import readline from 'node:readline/promises';
import {styleText} from 'node:util';



//###[ EXPORTS ]########################################################################################################

/**
 * Opens a prompter on a terminal, for questions answered one after the other.
 *
 * @param {Object} [options]
 * @param {stream.Readable} [options.input=process.stdin] - where answers come from
 * @param {stream.Writable} [options.output=process.stdout] - where questions go
 * @returns {{ask : Function, confirm : Function, close : Function}} ask(question, {defaultValue, validate}) resolves
 * with the answer or the default, asking again while validate() returns a message; confirm(question, {defaultValue})
 * resolves with a boolean; close() releases the terminal
 */
export function createPrompter({input=process.stdin, output=process.stdout}={}){
	const lineReader = readline.createInterface({input, output});

	return {
		async ask(question, {defaultValue='', validate=() => null}={}){
			const hint = (defaultValue !== '') ? styleText('gray', ` (${defaultValue})`) : '';

			for(;;){
				const
					answer = (await lineReader.question(`${question}${hint}: `)).trim() || defaultValue,
					problem = validate(answer)
				;

				if( !problem ) return answer;

				output.write(`${styleText('yellow', problem)}\n`);
			}
		},

		async confirm(question, {defaultValue=true}={}){
			const hint = styleText('gray', defaultValue ? ' [Y/n]' : ' [y/N]');

			for(;;){
				const answer = (await lineReader.question(`${question}${hint} `)).trim().toLowerCase();

				if( answer === '' ) return defaultValue;
				if( ['y', 'yes'].includes(answer) ) return true;
				if( ['n', 'no'].includes(answer) ) return false;
			}
		},

		close(){
			lineReader.close();
		},
	};
}
