/*
 * ~SCRIPTS~
 *
 * Bundles the client-side entry, source/app/index.js, with everything it imports, into public/js/app.js, for the
 * browsers in package.json's browserslist. Imports resolve by name from the app folder, the patterns and the @client
 * packages, e.g. `env/config` or `molecules/forms/form-field`.
 */



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';

import * as esbuild from 'esbuild';
import browserslistToEsbuild from 'browserslist-to-esbuild';

import {
	APP_DIR,
	PATTERNS_DIR,
	PUBLIC_DIR,
	CLIENT_PACKAGES_DIR,
	toProjectPath,
} from './paths.js';



//###[ CONSTANTS ]######################################################################################################

const
	SCRIPT_DIRS = [CLIENT_PACKAGES_DIR, APP_DIR, PATTERNS_DIR],
	ENTRY_FILE = path.join(APP_DIR, 'index.js'),
	OUT_FILE = path.join(PUBLIC_DIR, 'js', 'app.js')
;



//###[ EXPORTS ]########################################################################################################

/**
 * Bundles the scripts into public/js/app.js, with a source map next to it.
 *
 * @param {String} environment - dev, pl or prod, injected as C__ENVIRONMENT__
 * @param {Object} [options]
 * @param {String} [options.staticPath=''] - the folder static files are served from, e.g. '/demo', injected as
 * C__STATIC_PATH__
 * @throws {Error} esbuild's error, listing every failed location
 * @returns {Promise<{outputPath : String, warnings : String[]}>} the written file, relative to the project root, and
 * esbuild's warnings, formatted for the log
 */
export async function bundleScripts(environment, {staticPath=''}={}){
	const result = await esbuild.build({
		entryPoints : [ENTRY_FILE],
		outfile : OUT_FILE,
		nodePaths : SCRIPT_DIRS,
		target : browserslistToEsbuild(),
		define : {
			C__ENVIRONMENT__ : `'${environment}'`,
			C__STATIC_PATH__ : `'${staticPath}'`,
		},
		bundle : true,
		minify : true,
		sourcemap : true,
		sourcesContent : (environment !== 'prod'),
		// esbuild's own output would tear tasuku's list apart, errors and warnings go to the caller instead
		logLevel : 'silent',
	});

	return {
		outputPath : toProjectPath(OUT_FILE),
		warnings : await esbuild.formatMessages(result.warnings, {kind : 'warning', color : true}),
	};
}
