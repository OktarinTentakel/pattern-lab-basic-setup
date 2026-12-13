/*
 * ~TEST HELPERS~
 *
 * Renders templates through each engine with the project's extensions, and copies the project into a temporary folder
 * for tests that change files or build. The task modules resolve every path against their own location, so a module
 * imported from the copy, or tasks.js run there, sees the copy and nothing else; node_modules is linked, not copied.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

// the engines and their extensions are CommonJS, as Pattern Lab loads them
const require = createRequire(import.meta.url);

const
	{createEnvironment, createArrayLoader} = require('twing'),
	// the Handlebars Pattern Lab renders with, the one its engine package brings
	Handlebars = createRequire(require.resolve('@pattern-lab/engine-handlebars'))('handlebars')
;

const
	setupTwingExtensions = require('../render-engines/twing/twing-extensions.cjs'),
	setupHandlebarsExtensions = require('../render-engines/handlebars/handlebars-extensions.cjs')
;



//###[ CONSTANTS ]######################################################################################################

const
	TEST_DIR = path.dirname(fileURLToPath(import.meta.url)),
	ROOT_DIR = path.resolve(TEST_DIR, '..'),
	// what a build reads; public/ and dependencyGraph.json are what it writes
	PROJECT_FILES = ['package.json', 'patternlab-config.json', 'tasks.js', 'tasks', 'render-engines', 'source'],
	TWIG_RENDERER = path.join(TEST_DIR, 'twig-renderer.php')
;

// Twig renders in PHP, which only an image built for it has (`make use-engine ENGINE=twig`); its tests skip elsewhere
export const IS_PHP_AVAILABLE = spawnSync('php', ['--version'], {stdio : 'ignore'}).error === undefined;



//###[ RENDERERS ]######################################################################################################

/**
 * Renders a template with Twing and the project's Twing extensions.
 *
 * @param {String} template - the template to render
 * @param {Object} [data={}] - the variables
 * @param {Object} [patterns={}] - templates the pattern tag and function can reach, by pattern name
 * @returns {Promise<String>} the output
 *
 * @example
 * await renderTwing('{{ pattern("atoms/heading", "Hi") }}', {}, {'atoms/heading' : '<h1>{{ _default_ }}</h1>'});
 * // => '<h1>Hi</h1>'
 */
export async function renderTwing(template, data={}, patterns={}){
	const templates = {main : template};
	Object.entries(patterns).forEach(([name, source]) => {
		templates[`@${name}.twig`] = source;
	});

	const twing = createEnvironment(createArrayLoader(templates), {});
	setupTwingExtensions(twing);

	return twing.render('main', data);
}



/**
 * Renders a template with Twig in PHP and the project's Twig extensions, through test/twig-renderer.php. Needs PHP,
 * see IS_PHP_AVAILABLE.
 *
 * @param {String} template - the template to render
 * @param {Object} [data={}] - the variables
 * @param {Object} [patterns={}] - templates the pattern tag and function can reach, by pattern name
 * @throws {Error} with PHP's output, when rendering fails
 * @returns {Promise<String>} the output
 */
export async function renderTwig(template, data={}, patterns={}){
	const result = spawnSync('php', [TWIG_RENDERER, ROOT_DIR], {
		input : JSON.stringify({template, data, patterns}),
		encoding : 'utf8',
	});

	if( result.status !== 0 ){
		throw new Error(`${result.stderr}${result.stdout}`.trim());
	}

	return result.stdout;
}



/**
 * Renders a template with Handlebars and the project's Handlebars helpers, in a Handlebars of its own. Patterns become
 * partials under the names Pattern Lab gives them, "atoms/text/heading" as "atoms-heading".
 *
 * @param {String} template - the template to render
 * @param {Object} [data={}] - the variables
 * @param {Object} [patterns={}] - templates the pattern helper and partials can reach, by pattern name
 * @returns {Promise<String>} the output
 */
export async function renderHandlebars(template, data={}, patterns={}){
	const handlebars = Handlebars.create();
	setupHandlebarsExtensions(handlebars);

	Object.entries(patterns).forEach(([name, source]) => {
		const nameParts = name.split('/');
		handlebars.registerPartial(`${nameParts[0]}-${nameParts.at(-1)}`, source);
	});

	return handlebars.compile(template)(data);
}



//###[ PROJECT COPIES ]#################################################################################################

/**
 * Copies what a build needs into a temporary folder, removed again when the test ends.
 *
 * @param {Object} t - the test's execution context
 * @returns {String} the copy's absolute path, the project root for everything run there
 */
export function createProjectCopy(t){
	const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pattern-lab-test-'));
	t.teardown(() => {
		fs.rmSync(projectDir, {recursive : true, force : true});
	});

	PROJECT_FILES.forEach(file => {
		fs.cpSync(path.join(ROOT_DIR, file), path.join(projectDir, file), {recursive : true});
	});
	fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), path.join(projectDir, 'node_modules'), 'dir');

	return projectDir;
}



/**
 * Imports a module from a project copy, fresh, with the copy's config and paths.
 *
 * @param {String} projectDir - from createProjectCopy()
 * @param {String} modulePath - relative to the project root, e.g. `tasks/engine.js`
 * @returns {Promise<Object>} the module's exports
 */
export async function importFromCopy(projectDir, modulePath){
	return import(pathToFileURL(path.join(projectDir, modulePath)).href);
}



/**
 * Runs tasks.js in a project copy, as the npm scripts do, without colors.
 *
 * @param {String} projectDir - from createProjectCopy()
 * @param {String[]} args - the arguments, e.g. `['--task=build', '--environment=pl']`
 * @returns {Promise<{exitCode : Number, output : String}>} the exit code and everything written to stdout and stderr
 */
export function runTasks(projectDir, args){
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, ['tasks.js', ...args], {
			cwd : projectDir,
			env : {...process.env, FORCE_COLOR : '0', NO_UPDATE_NOTIFIER : 'true'},
		});

		let output = '';
		child.stdout.on('data', chunk => {
			output += chunk;
		});
		child.stderr.on('data', chunk => {
			output += chunk;
		});

		child.on('error', reject);
		child.on('close', exitCode => {
			resolve({exitCode, output});
		});
	});
}
