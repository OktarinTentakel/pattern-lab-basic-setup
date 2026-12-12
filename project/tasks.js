/*
 * ~TASKS~
 *
 * Builds and serves the Pattern Lab, run by tasuku. Pick a task with --task:
 * - start: build everything, serve public/ with live reload and rebuild on changes
 * - build: build the Pattern Lab, the scripts and the styles into public/, for the environment given with --environment
 *
 * The Pattern Lab renders with the engine given with --engine, a folder in render-engines/ (see tasks/engine.js).
 * - render-dummy-images: render the missing placeholder images configured in patternlab-config.json
 *
 * The work itself lives in tasks/; this file runs it and shows it.
 */



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';
import {styleText} from 'node:util';

import task from 'tasuku';
import yargs from 'yargs';
import browserSync from 'browser-sync';
import compression from 'compression';
import Watcher from 'watcher';

import {log, formatTime} from './tasks/log.js';
import {
	PATTERNS_DIR,
	META_DIR,
	DATA_DIR,
	APP_DIR,
	STYLES_DIR,
	PUBLIC_DIR,
	toProjectPath,
} from './tasks/paths.js';
import {drawTitle} from './tasks/banner.js';
import {loadEngine} from './tasks/engine.js';
import {createPatternLab, renderPatternLab, clearBuildOutput} from './tasks/pattern-lab.js';
import {bundleScripts} from './tasks/scripts.js';
import {compileStyles} from './tasks/styles.js';
import {renderMissingDummyImages} from './tasks/dummy-images.js';



//###[ ARGV ]###########################################################################################################

const
	argv = yargs(process.argv).argv,
	// what each environment is for, shown in the banner
	ENVIRONMENTS = {
		dev : 'local development, with watchers and live reload',
		pl : 'the static Pattern Lab, hostable anywhere',
		prod : 'production assets for a CMS, without Pattern Lab helpers',
	},
	TASK = `${argv.task ?? ''}`.trim(),
	PROJECT = `${argv.project ?? ''}`.trim() || 'unnamed project',
	ENVIRONMENT = Object.keys(ENVIRONMENTS).includes(`${argv.environment ?? ''}`.trim())
		? `${argv.environment}`.trim()
		: 'dev'
	,
	// a folder in render-engines/, checked by tasks/engine.js
	ENGINE = `${argv.engine ?? ''}`.trim() || 'twing',
	HOST = `${argv.host ?? ''}`.trim() || '0.0.0.0',
	PORT = parseInt(`${argv.port ?? ''}`.trim() || '443', 10),
	// the port the browser uses, which differs from PORT when Docker maps it elsewhere on the host
	PUBLIC_PORT = parseInt(`${argv.publicPort ?? ''}`.trim() || `${PORT}`, 10),
	PROTOCOL = (`${argv.protocol ?? ''}`.trim() === 'http') ? 'http' : 'https',
	// a domain pointing to 127.0.0.1, for features that need one, such as cookies
	DEV_DOMAIN = `${argv.devDomain ?? ''}`.trim()
;



//###[ CONSTANTS ]######################################################################################################

const
	BANNER_RULE = '─────────────────────────────────────────────────────────',
	BANNER_INDENT = '  ',
	BANNER_LABEL_WIDTH = 13,
	// the widest the drawn project name gets, fitting an 80-column terminal with the indent
	BANNER_TITLE_WIDTH = 76,

	// the terminal width tasuku is told when stdout is no terminal, see prepareOutputForTasuku()
	TASUKU_COLUMNS = 1000,

	// recent events the watcher task shows under its line
	WATCHER_EVENT_LINES = 5,

	// files that Node loaded as modules, such as data.json, restart the server instead (node --watch)
	WATCHED_DIRS = [PATTERNS_DIR, META_DIR, DATA_DIR, APP_DIR, STYLES_DIR],
	WATCHER_CONFIG = {
		ignoreInitial : true,
		recursive : true,
	},
	WATCHER_EVENTS = ['add', 'change', 'unlink'],

	BROWSER_SYNC_CONFIG = {
		server : {
			baseDir : PUBLIC_DIR,
			middleware : compression(),
		},
		host : HOST,
		port : PORT,
		https : PROTOCOL === 'https',
		cors : true,
		open : false,
		ghostMode : false,
		ui : false,
		snippetOptions : {
			// not for the Pattern Lab frame itself, only for the patterns inside it
			blacklist : ['/index.html', '/', '/?*'],
		},
		notify : false,
		logLevel : 'silent',
	}
;



//###[ HELPERS ]########################################################################################################

// Without a terminal (`docker compose up`), tasuku assumes 80 columns and counts longer lines as wrapped, so each
// redraw would erase a line of the log above it. A width no line reaches avoids that; tasuku reads it with the first
// task. Colors need FORCE_COLOR, set by the npm scripts.
function prepareOutputForTasuku(){
	if( process.stdout.isTTY ) return;

	process.stdout.isTTY = true;
	process.stdout.columns = TASUKU_COLUMNS;
}



// keeps the dev server alive on unexpected errors, from the first build on; the next save gets another try
function keepAliveOnErrors(){
	process.on('uncaughtException', error => {
		log.error(`tasks | unhandled exception: ${error.stack ?? error}`);
	});

	process.on('unhandledRejection', reason => {
		log.error(`tasks | unhandled promise rejection: ${reason?.stack ?? reason}`);
	});
}



// the URL the browser uses, without the port where it is the protocol's default
function formatServerUrl(host){
	const isDefaultPort = (PROTOCOL === 'https') ? (PUBLIC_PORT === 443) : (PUBLIC_PORT === 80);

	return `${PROTOCOL}://${host}${isDefaultPort ? '' : `:${PUBLIC_PORT}`}/`;
}



// one aligned line of the banner, the label dimmed; an empty label continues the entry above
function formatBannerEntry(label, value){
	return `${BANNER_INDENT}${styleText('gray', label.padEnd(BANNER_LABEL_WIDTH))}${value}`;
}



function showStartUpDisplay(){
	const
		rule = styleText('gray', `${BANNER_INDENT}${BANNER_RULE}`),
		lines = [
			'',
			...drawTitle(PROJECT, BANNER_TITLE_WIDTH).map(row => styleText(['cyan', 'bold'], `${BANNER_INDENT}${row}`)),
			'',
			rule,
			formatBannerEntry('project', styleText('bold', PROJECT)),
			formatBannerEntry('task', styleText('bold', TASK)),
			formatBannerEntry(
				'environment',
				`${styleText('bold', ENVIRONMENT)} ${styleText('gray', ENVIRONMENTS[ENVIRONMENT])}`
			),
			formatBannerEntry('engine', styleText('bold', ENGINE)),
		]
	;

	if( TASK === 'start' ){
		lines.push(formatBannerEntry('server', styleText(['cyan', 'underline'], formatServerUrl('localhost'))));

		if( DEV_DOMAIN !== '' ){
			lines.push(
				formatBannerEntry('', styleText(['cyan', 'underline'], formatServerUrl(DEV_DOMAIN))),
				formatBannerEntry(
					'',
					styleText('gray', `if it does not resolve: "127.0.0.1 ${DEV_DOMAIN}" in /etc/hosts`)
				)
			);
		}

		if( PROTOCOL === 'https' ){
			lines.push(formatBannerEntry(
				'',
				styleText('gray', 'self-signed certificate, wave the browser warning through')
			));
		}
	}

	lines.push(rule, '');

	// no event, so no time and level
	log.neutral(lines.join('\n'));
}



function logWarnings(warnings){
	warnings.forEach(warning => {
		log.warn(warning);
	});
}



//###[ TASK DEFINITIONS ]###############################################################################################

function clearOutput(){
	return task('clearing public/', async ({setStatus, setOutput}) => {
		setStatus('clearing');

		const removedCount = await clearBuildOutput();

		setStatus('cleared');
		setOutput(`${removedCount} files and folders removed`);
	});
}



function preparePatternLab(){
	return task('loading pattern lab', async ({setStatus, setOutput}) => {
		setStatus('loading');

		const engine = loadEngine(ENGINE);
		logWarnings(engine.warnings);

		const patternLab = await createPatternLab(engine);

		setStatus('loaded');
		setOutput(`render engine ${engine.name}`);

		return {engine, patternLab};
	});
}



function buildPatternLab(patternLab){
	return task('building pattern lab', async ({setStatus, setOutput}) => {
		setStatus('building');

		const patternCount = await renderPatternLab(patternLab);

		setStatus('built');
		setOutput(`${patternCount} patterns in ${toProjectPath(PUBLIC_DIR)}/`);
	});
}



function buildScripts(){
	return task('building scripts', async ({setStatus, setOutput}) => {
		setStatus('building');

		const {outputPath, warnings} = await bundleScripts(ENVIRONMENT);
		logWarnings(warnings);

		setStatus('built');
		setOutput(outputPath);
	});
}



function buildStyles(){
	return task('building styles', async ({setStatus, setOutput}) => {
		setStatus('building');

		const {outputPath, warnings} = await compileStyles(ENVIRONMENT);
		logWarnings(warnings);

		setStatus('built');
		setOutput(outputPath);
	});
}



// side by side and each to its end, since one failure says nothing about the others; returns the failures, logged in
// full, as the tasks only show their first lines
async function build(patternLab){
	const results = await Promise.allSettled([
		buildPatternLab(patternLab),
		buildScripts(),
		buildStyles(),
	]);

	const failures = results
		.filter(result => result.status === 'rejected')
		.map(result => result.reason)
	;

	failures.forEach(error => {
		log.error(error.message);
	});

	return failures;
}



function serve(server){
	return task(`serving ${toProjectPath(PUBLIC_DIR)}/`, async ({setStatus, setOutput}) => {
		setStatus('starting');

		await new Promise(resolve => {
			server.init(BROWSER_SYNC_CONFIG, resolve);
		});

		setStatus('serving');
		setOutput(formatServerUrl('localhost'));
	});
}



// The task ends once the watcher runs and reports through setStatus() and setOutput() afterwards: a task that stays
// loading would redraw the list every 80ms for as long as the server runs. Rebuilds run one after another, since
// Pattern Lab skips a build while another runs.
function watch(server, engine, patternLab){
	return task('watching sources', async ({setStatus, setOutput}) => {
		setStatus('watching');

		const
			patternLabExtensions = [...engine.templateExtensions, 'json', 'md'],
			recentEvents = []
		;

		const fReport = message => {
			recentEvents.push(`${formatTime(new Date())}  ${message}`);
			if( recentEvents.length > WATCHER_EVENT_LINES ){
				recentEvents.shift();
			}

			// tasuku marks only the first output line with an arrow, the indent aligns the others with it
			setOutput(recentEvents.join('\n  '));
		};

		// what a changed file needs, by its extension; null for files no build reads
		const fFindRebuild = targetPath => {
			if( patternLabExtensions.includes(path.extname(targetPath).slice(1)) ){
				return async () => {
					await renderPatternLab(patternLab);
					server.reload();
					return 'rebuilt pattern lab, reloading';
				};
			}

			if( /\.js$/.test(targetPath) ){
				return async () => {
					logWarnings((await bundleScripts(ENVIRONMENT)).warnings);
					server.reload('*.js');
					return 'rebuilt scripts, reloading';
				};
			}

			if( /\.scss$/.test(targetPath) ){
				return async () => {
					logWarnings((await compileStyles(ENVIRONMENT)).warnings);
					server.reload('*.css');
					return 'rebuilt styles, hot reloading';
				};
			}

			return null;
		};

		let rebuilds = Promise.resolve();

		new Watcher(WATCHED_DIRS, WATCHER_CONFIG, (event, targetPath) => {
			if( !WATCHER_EVENTS.includes(event) ) return;

			const fRebuild = fFindRebuild(targetPath);
			if( fRebuild === null ) return;

			const eventMessage = `${event}@${toProjectPath(targetPath)}`;

			rebuilds = rebuilds.then(async () => {
				try {
					const message = await fRebuild();
					setStatus('watching');
					fReport(`${eventMessage} -> ${message}`);
				} catch(error){
					setStatus(styleText('red', 'failed, see the log above'));
					fReport(`${eventMessage} -> failed: ${error.message.split('\n')[0]}`);
					log.error(`${eventMessage} failed\n${error.message}`);
				}
			});
		});
	});
}



function renderDummyImages(){
	return task('rendering dummy images', async ({setStatus, setOutput}) => {
		setStatus('rendering');

		const {renderedPaths, presentCount} = await renderMissingDummyImages();

		setStatus('rendered');
		setOutput([
			(renderedPaths.length > 0) ? `rendered ${renderedPaths.join(', ')}` : 'nothing missing',
			`${presentCount} present already, delete one to render it again`,
		].join('\n  '));
	});
}



//###[ SETUP ]##########################################################################################################

prepareOutputForTasuku();



//###[ TASKS ]##########################################################################################################

switch( TASK ){
	case 'start': {
		showStartUpDisplay();
		keepAliveOnErrors();

		const server = browserSync.create();

		await clearOutput();
		const {result : {engine, patternLab}} = await preparePatternLab();

		// failures are logged, the watcher retries on the next save
		await build(patternLab);

		await Promise.all([
			serve(server),
			watch(server, engine, patternLab),
		]);
	} break;

	case 'build': {
		showStartUpDisplay();

		await clearOutput();
		const {result : {patternLab}} = await preparePatternLab();
		const failures = await build(patternLab);

		if( failures.length > 0 ){
			process.exitCode = 1;
		}
	} break;

	case 'render-dummy-images':
		showStartUpDisplay();
		await renderDummyImages();
	break;

	default:
		log.error(`tasks | unknown task "${TASK}", choose one with --task=start|build|render-dummy-images`);
		process.exitCode = 1;
	break;
}
