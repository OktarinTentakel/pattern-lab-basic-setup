/*
 * ~ENGINE~
 *
 * The render engine in use, picked with --engine (ENGINE in compose.yml, switched with `make use-engine`). Every
 * folder in render-engines/ with a patternlab-config.json is an engine; that file holds the engine's part of the
 * Pattern Lab config ("patternExtension", its one entry under "engines", and "additions"), merged over the project's
 * patternlab-config.json, which leaves the first two out.
 *
 * Paths in these files are relative to the project root. Pattern Lab requires an engine's "package" from its own
 * folder, so a local one is made absolute here; the engines resolve their extension files against the working
 * directory, which the npm scripts set to the project root.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

import {ROOT_DIR, PATTERNS_DIR, toProjectPath} from './paths.js';

import patternLabConfig from '../patternlab-config.json' with {type : 'json'};

// the engine configs are required rather than read, so `node --watch` restarts the dev server when one changes
const require = createRequire(import.meta.url);



//###[ CONSTANTS ]######################################################################################################

const
	ENGINES_DIR = path.join(ROOT_DIR, 'render-engines'),
	ENGINE_CONFIG_FILE = 'patternlab-config.json'
;



//###[ HELPERS ]########################################################################################################

function listEngineNames(){
	return fs.readdirSync(ENGINES_DIR, {withFileTypes : true})
		.filter(entry => entry.isDirectory() && fs.existsSync(path.join(ENGINES_DIR, entry.name, ENGINE_CONFIG_FILE)))
		.map(entry => entry.name)
		.sort()
	;
}



// a local engine (`./…`) as an absolute path, a package name as it is
function resolveEnginePackage(enginePackage){
	return enginePackage.startsWith('.') ? path.resolve(ROOT_DIR, enginePackage) : enginePackage;
}



// the files an engine loads on its own: "extend" for Twing and Handlebars, "alterTwigEnv" for Twig
function listExtensionFiles(engineConfig){
	return [
		...[engineConfig.extend ?? []].flat(),
		...(engineConfig.alterTwigEnv ?? []).map(alteration => alteration.file),
	];
}



function isCommandAvailable(command){
	return spawnSync(command, ['--version'], {stdio : 'ignore'}).error === undefined;
}



function countTemplates(templateExtensions){
	return fs.readdirSync(PATTERNS_DIR, {recursive : true})
		.filter(file => templateExtensions.includes(path.extname(`${file}`).slice(1)))
		.length
	;
}



//###[ EXPORTS ]########################################################################################################

/**
 * Loads a render engine's part of the Pattern Lab config, merges it over patternlab-config.json, and checks that the
 * engine can run: its package installed, its extension files present, the commands it calls (listed in its config as
 * `additions.engineCommands`) available in the container.
 *
 * @param {String} engineName - a folder in render-engines/, e.g. `twing`
 * @throws {Error} for an unknown engine, or a missing package, extension file or command, each saying what to do
 * @returns {Object} `{name, templateExtensions, patternLabConfig, warnings}`, the config ready for Pattern Lab; a
 *   warning when no pattern exists in the engine's format yet
 * @example
 * loadEngine('handlebars').templateExtensions
 * => ['hbs']
 */
export function loadEngine(engineName){
	const engineNames = listEngineNames();
	if( !engineNames.includes(engineName) ){
		throw new Error(`engine | unknown engine "${engineName}", choose one of: ${engineNames.join(', ')}`);
	}

	const
		configFile = `render-engines/${engineName}/${ENGINE_CONFIG_FILE}`,
		engineConfigs = require(path.join(ROOT_DIR, configFile)),
		// the key the engine package expects, which may differ from the folder (Twig's insists on "twig-php")
		engineKeys = Object.keys(engineConfigs.engines ?? {})
	;

	if( engineKeys.length !== 1 ){
		throw new Error(`engine | ${configFile} needs exactly one entry under "engines", has ${engineKeys.length}`);
	}

	const
		engineKey = engineKeys[0],
		engineConfig = engineConfigs.engines[engineKey]
	;

	if( typeof engineConfig?.package !== 'string' ){
		throw new Error(`engine | ${configFile} has no "engines.${engineKey}.package"`);
	}

	const enginePackage = resolveEnginePackage(engineConfig.package);
	try {
		require.resolve(enginePackage);
	} catch {
		throw new Error(`engine | ${engineName} needs "${engineConfig.package}", which is not installed: make install`);
	}

	listExtensionFiles(engineConfig).forEach(file => {
		if( !fs.existsSync(path.resolve(ROOT_DIR, file)) ){
			throw new Error(`engine | the extension file "${file}" in ${configFile} does not exist`);
		}
	});

	(engineConfigs.additions?.engineCommands ?? []).forEach(command => {
		if( !isCommandAvailable(command) ){
			throw new Error(
				`engine | ${engineName} needs "${command}" in the container, which only an image built for it has: `
				+ 'make create'
			);
		}
	});

	const
		templateExtensions = [engineConfig.fileExtensions ?? []].flat(),
		warnings = []
	;

	if( countTemplates(templateExtensions) === 0 ){
		warnings.push(
			`engine | no .${templateExtensions.join(' or .')} patterns in ${toProjectPath(PATTERNS_DIR)}/, so `
			+ `${engineName} renders nothing: patterns and meta templates must exist in its format`
		);
	}

	return {
		name : engineName,
		templateExtensions,
		// only what an engine owns, comments and stray keys stay out of the Pattern Lab's published data
		patternLabConfig : {
			...patternLabConfig,
			patternExtension : engineConfigs.patternExtension ?? templateExtensions[0],
			engines : {[engineKey] : {...engineConfig, package : enginePackage}},
			additions : {...patternLabConfig.additions, ...engineConfigs.additions},
		},
		warnings,
	};
}
