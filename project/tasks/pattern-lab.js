/*
 * ~PATTERN LAB~
 *
 * Creates and builds the Pattern Lab, and clears what builds leave behind. Its log goes into tasks/log.js, its own
 * watchers stay off, since tasks.js watches the sources itself.
 *
 * One build at a time: Pattern Lab skips a build called while another runs, and never ends it.
 */



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';
import {stripVTControlCharacters} from 'node:util';

import patternLabFactory from '@pattern-lab/core';
import patternLabLogger from '@pattern-lab/core/src/lib/log.js';
import {deleteAsync as del} from 'del';

import {log} from './log.js';
import {ROOT_DIR, META_DIR, PUBLIC_DIR} from './paths.js';

import patternLabConfig from '../patternlab-config.json' with {type : 'json'};
import twigEngine from '../render-engines/twig/twig-engine.cjs';



//###[ CONSTANTS ]######################################################################################################

const
	BUILD_END_EVENT = 'patternlab-build-end',
	// written by every build, read only by incremental builds, which "cleanPublic" in the config keeps off
	DEPENDENCY_GRAPH_FILE = path.join(ROOT_DIR, 'dependencyGraph.json'),
	// meta templates Pattern Lab writes for every installed engine, not only the one in use
	FOREIGN_META_TEMPLATES = ['*.hbs', '*.mustache']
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



// the meta folder holds Twig templates only
async function removeForeignMetaTemplates(){
	await del(FOREIGN_META_TEMPLATES.map(pattern => path.join(META_DIR, pattern)));
}



//###[ EXPORTS ]########################################################################################################

/**
 * Creates the Pattern Lab from patternlab-config.json, with its log bridged into the tasks' log.
 * Call it once per process: every call adds another log bridge.
 *
 * @returns {Promise<Object>} the Pattern Lab instance, for renderPatternLab()
 */
export async function createPatternLab(){
	bridgePatternLabLog();

	const patternLab = patternLabFactory(patternLabConfig);
	await removeForeignMetaTemplates();

	return patternLab;
}



/**
 * Builds the complete Pattern Lab into the public folder. Waits for Pattern Lab's end event, since its build()
 * resolves before the assets are copied.
 *
 * Pattern Lab only logs patterns that fail to render and builds the rest, so the build counts the errors it logs and
 * fails once it is done, with everything that did render in place.
 *
 * @param {Object} patternLab - from createPatternLab(), not building at the moment
 * @throws {Error} what Pattern Lab throws for broken patterns or config, or the count of errors it logged
 * @returns {Promise<Number>} the number of patterns built, variants included
 */
export async function renderPatternLab(patternLab){
	const
		errorCountBefore = loggedErrorCount,
		buildEnd = new Promise(resolve => {
			patternLab.events.once(BUILD_END_EVENT, resolve);
		})
	;

	await patternLab.build({watch : false});
	const builtPatternLab = await buildEnd;

	// the Twig engine caches compiled templates, a fresh environment lets the next build see changed ones
	twigEngine.reload();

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
