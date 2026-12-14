/*
 * ~PATTERN LAB~
 *
 * Creates and builds the Pattern Lab with the render engine from tasks/engine.js, and clears what builds leave
 * behind. Its log goes into tasks/log.js, its own watchers stay off, since tasks.js watches the sources itself.
 *
 * One build at a time: Pattern Lab skips a build called while another runs, and never ends it.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs/promises';
import path from 'node:path';
import {stripVTControlCharacters} from 'node:util';

import patternLabFactory from '@pattern-lab/core';
import patternLabLogger from '@pattern-lab/core/src/lib/log.js';
import {deleteAsync as del} from 'del';

import {publishFavicon} from './favicon.js';
import {log} from './log.js';
import {ROOT_DIR, META_DIR, PUBLIC_DIR} from './paths.js';



//###[ CONSTANTS ]######################################################################################################

const
	BUILD_END_EVENT = 'patternlab-build-end',
	// written by every build, read by incremental ones; a "cleanPublic" true in the config would turn those off for good,
	// whatever renderPatternLab() asks for, so it stays false there
	DEPENDENCY_GRAPH_FILE = path.join(ROOT_DIR, 'dependencyGraph.json'),
	// core and the engines, each engine with its default meta templates in _meta/
	PATTERN_LAB_PACKAGES_DIR = path.join(ROOT_DIR, 'node_modules', '@pattern-lab')
;



//###[ DATA ]###########################################################################################################

// every error Pattern Lab has logged in this process, counted by the log bridge; a build compares it before and after
let loggedErrorCount = 0;



//###[ HELPERS ]########################################################################################################

// warnings and errors only, since the info lines name every single pattern; without the error listener, Pattern Lab's
// logger (an EventEmitter) would throw on every error it reports
function bridgePatternLabLog(){
	patternLabLogger.log.on('warning', message => {
		log.warn(`pattern lab | ${stripVTControlCharacters(`${message}`)}`);
	});

	patternLabLogger.log.on('error', message => {
		loggedErrorCount++;
		log.error(`pattern lab | ${stripVTControlCharacters(`${message}`)}`);
	});
}



// Pattern Lab writes its engines' default meta templates where none exist (mustache's always). Those of engines other
// than the active one go again; the active engine's stay, it renders nothing without them. Only exact copies of a
// default go: a meta template that differs is the project's, whatever its engine, and is never touched.
async function removeForeignDefaultMetaTemplates(templateExtensions){
	const foreignMetaFiles = (await fs.readdir(META_DIR))
		.filter(file => !templateExtensions.includes(path.extname(file).slice(1)))
	;

	for( const file of foreignMetaFiles ){
		const
			metaFile = path.join(META_DIR, file),
			metaTemplate = await fs.readFile(metaFile)
		;

		for await( const defaultFile of fs.glob(path.join(PATTERN_LAB_PACKAGES_DIR, '*', '_meta', file)) ){
			if( metaTemplate.equals(await fs.readFile(defaultFile)) ){
				await fs.rm(metaFile);
				break;
			}
		}
	}
}



//###[ EXPORTS ]########################################################################################################

/**
 * Creates the Pattern Lab for a render engine, with its log bridged into the tasks' log.
 * Call it once per process: every call adds another log bridge.
 *
 * Pattern Lab loads the engines here and only logs a failure (an engine package or extension file that throws), so
 * creating fails once it is done, instead of every pattern failing later for want of an engine.
 *
 * @param {Object} engine - from loadEngine() in tasks/engine.js
 * @throws {Error} when Pattern Lab logged errors while loading the engines
 * @returns {Promise<Object>} the Pattern Lab instance, for renderPatternLab()
 */
export async function createPatternLab(engine){
	bridgePatternLabLog();

	const
		errorCountBefore = loggedErrorCount,
		patternLab = patternLabFactory(engine.patternLabConfig)
	;

	if( loggedErrorCount > errorCountBefore ){
		throw new Error(`pattern lab | the ${engine.name} engine failed to load, see the log above`);
	}

	await removeForeignDefaultMetaTemplates(engine.templateExtensions);

	return patternLab;
}



/**
 * Builds the complete Pattern Lab into the public folder, the favicon included (tasks/favicon.js). Waits for Pattern
 * Lab's end event, since its build() resolves before the assets are copied.
 *
 * A full build empties public/patterns/ and renders every pattern. An incremental one, Pattern Lab's own mode,
 * renders only patterns whose files changed since their output was written, plus the patterns using them, as its
 * dependency graph knows them; it sees nothing but pattern files, so changes to global data, meta templates or
 * deleted patterns need a full build.
 *
 * Pattern Lab only logs patterns that fail to render and builds the rest, so the build counts the errors it logs and
 * fails once it is done, with everything that did render in place.
 *
 * @param {Object} patternLab - from createPatternLab(), not building at the moment
 * @param {Object} [options]
 * @param {Boolean} [options.isIncremental=false] - render only what changed, after a full build of this instance
 * @throws {Error} what Pattern Lab throws for broken patterns or config, or the count of errors it logged
 * @returns {Promise<Number>} the number of patterns known, variants included, rendered or not
 */
export async function renderPatternLab(patternLab, {isIncremental=false}={}){
	const
		errorCountBefore = loggedErrorCount,
		buildEnd = new Promise(resolve => {
			patternLab.events.once(BUILD_END_EVENT, resolve);
		})
	;

	await patternLab.build({watch : false, cleanPublic : !isIncremental});
	const builtPatternLab = await buildEnd;
	// every build writes the viewer page anew, and the end event waits for that (see patches/)
	await publishFavicon();

	// engines that cache compiled templates (Twing) offer reload(), so the next build sees changed ones
	Object.values(builtPatternLab.engines)
		.filter(loadedEngine => typeof loadedEngine?.reload === 'function')
		.forEach(loadedEngine => {
			loadedEngine.reload();
		})
	;

	const buildErrorCount = loggedErrorCount - errorCountBefore;
	if( buildErrorCount > 0 ){
		throw new Error(`pattern lab | ${buildErrorCount} errors logged while building, see the log above`);
	}

	return builtPatternLab.patterns.length;
}



/**
 * Empties the public folder and removes the dependency graph, so a build starts from nothing.
 *
 * @returns {Promise<Number>} the number of removed files and folders
 */
export async function clearBuildOutput(){
	const removedPaths = await del([path.join(PUBLIC_DIR, '**', '*'), DEPENDENCY_GRAPH_FILE]);

	return removedPaths.length;
}
