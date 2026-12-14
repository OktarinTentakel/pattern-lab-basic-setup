/*
 * ~STYLES~
 *
 * Compiles the stylesheet entry, source/styles/index.scss, with Sass, runs the result through postcss-preset-env for
 * the browsers in package.json's browserslist, and writes public/css/app.css with a source map. Imports resolve by
 * name from the styles folder, the patterns and the @client packages, e.g. `@use 'env/defines'`.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

import * as sass from 'sass-embedded';
import postcss from 'postcss';
import postcssPresetEnv from 'postcss-preset-env';

import {
	STYLES_DIR,
	PATTERNS_DIR,
	PUBLIC_DIR,
	CLIENT_PACKAGES_DIR,
	toProjectPath,
} from './paths.js';



//###[ CONSTANTS ]######################################################################################################

const
	STYLE_DIRS = [CLIENT_PACKAGES_DIR, STYLES_DIR, PATTERNS_DIR],
	ENTRY_FILE = path.join(STYLES_DIR, 'index.scss'),
	OUT_DIR = path.join(PUBLIC_DIR, 'css'),
	OUT_FILE = path.join(OUT_DIR, 'app.css')
;



//###[ HELPERS ]########################################################################################################

// Sass and postcss name sources by absolute container paths, so the map gets them relative to the CSS file
function relativizeSourceMap(sourceMap){
	return {
		...sourceMap,
		sources : sourceMap.sources.map(source => {
			const sourcePath = source.startsWith('file:') ? fileURLToPath(source) : path.resolve(OUT_DIR, source);
			return path.relative(OUT_DIR, sourcePath).split(path.sep).join('/');
		}),
	};
}



// a Sass message with its place, where Sass knows one; Sass counts lines from 0
function formatSassMessage(message, span){
	if( !span?.url ) return message;

	return `${message}\n${toProjectPath(fileURLToPath(span.url))}:${span.start.line + 1}`;
}



//###[ EXPORTS ]########################################################################################################

/**
 * Compiles the styles into public/css/app.css, with a source map next to it that maps through both Sass and postcss.
 *
 * @param {String} environment - dev, pl or prod, set as $C__ENVIRONMENT__ before the entry's own default
 * @param {Object} [options]
 * @param {String} [options.staticPath=''] - the folder static files are served from, e.g. '/demo', set as
 * $C__STATIC_PATH__
 * @throws {Error} Sass's error, with the failed location and an excerpt
 * @returns {Promise<{outputPath : String, warnings : String[]}>} the written file, relative to the project root, and
 * the warnings and @debug output of Sass and postcss, formatted for the log
 */
export async function compileStyles(environment, {staticPath=''}={}){
	const
		warnings = [],
		entrySource = fs.readFileSync(ENTRY_FILE, 'utf8'),
		hasSourcesContent = (environment !== 'prod')
	;

	// on the entry's first line, so the map's line numbers for the entry stay true
	const environmentPrelude = `$C__ENVIRONMENT__: ${environment}; $C__STATIC_PATH__: '${staticPath}';`;

	const sassResult = await sass.compileStringAsync(`${environmentPrelude} ${entrySource}`, {
		url : pathToFileURL(ENTRY_FILE),
		style : 'compressed',
		// no byte order mark for non-ASCII output, which postcss would keep and a CMS concatenating stylesheets would
		// find mid-file; the pages declare UTF-8, which stylesheets inherit
		charset : false,
		loadPaths : STYLE_DIRS,
		sourceMap : true,
		sourceMapIncludeSources : hasSourcesContent,
		// instead of Sass's own output to stderr
		logger : {
			warn(message, {span}){
				warnings.push(formatSassMessage(message, span));
			},
			debug(message, {span}){
				warnings.push(formatSassMessage(`@debug ${message}`, span));
			},
		},
	});

	const postcssResult = await postcss([postcssPresetEnv()]).process(sassResult.css, {
		from : ENTRY_FILE,
		to : OUT_FILE,
		map : {
			prev : sassResult.sourceMap,
			inline : false,
			annotation : false,
			sourcesContent : hasSourcesContent,
		},
	});

	fs.mkdirSync(OUT_DIR, {recursive : true});
	fs.writeFileSync(OUT_FILE, `${postcssResult.css}\n/*# sourceMappingURL=${path.basename(OUT_FILE)}.map */`);
	fs.writeFileSync(`${OUT_FILE}.map`, JSON.stringify(relativizeSourceMap(postcssResult.map.toJSON()), null, 2));

	return {
		outputPath : toProjectPath(OUT_FILE),
		warnings : [
			...warnings,
			...postcssResult.warnings().map(warning => warning.toString()),
		],
	};
}
