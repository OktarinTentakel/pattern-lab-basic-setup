/*
 * ~PATHS~
 *
 * The project's folders as the task modules use them, resolved once against the project root from
 * patternlab-config.json, which owns them. Pattern Lab itself resolves the same config against the working directory,
 * which the npm scripts set to the project root, so both agree.
 */



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';
import {fileURLToPath} from 'node:url';

import patternLabConfig from '../patternlab-config.json' with {type : 'json'};



//###[ CONSTANTS ]######################################################################################################

export const
	ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
	SOURCE_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.source.root),
	PATTERNS_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.source.patterns),
	META_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.source.meta),
	DATA_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.source.data),
	IMAGES_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.source.images),
	APP_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.includes.app),
	STYLES_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.includes.styles),
	PUBLIC_DIR = path.resolve(ROOT_DIR, patternLabConfig.paths.public.root),
	// browser packages, aliased under @client/ in package.json, importable by name from scripts and styles
	CLIENT_PACKAGES_DIR = path.join(ROOT_DIR, 'node_modules', '@client')
;



//###[ EXPORTS ]########################################################################################################

/**
 * Turns an absolute path into the project's own, with forward slashes on every system, for output and logs.
 *
 * @param {String} filePath - absolute path inside the project
 * @returns {String} the path relative to the project root, e.g. `public/css/app.css`
 */
export function toProjectPath(filePath){
	return path.relative(ROOT_DIR, filePath).split(path.sep).join('/');
}
