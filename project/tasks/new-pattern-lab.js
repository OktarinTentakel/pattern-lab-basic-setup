/*
 * ~NEW PATTERN LAB~
 *
 * Turns a copy of this template into a project of its own: renames it and takes out what the project does not want
 * (the template's handoff and its encryption frame, the Pages workflow, the demo). It reads the current state first,
 * so it runs again later as well. It works on the repository root, which the container only reaches where make mounts
 * it.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import {ROOT_DIR, PATTERNS_DIR, META_DIR, IMAGES_DIR, APP_DIR, STYLES_DIR} from './paths.js';



//###[ CONSTANTS ]######################################################################################################

const
	// below the repository root
	FILES = {
		compose : 'compose.yml',
		makefile : 'Makefile',
		license : 'LICENSE.md',
		readme : 'README.md',
		agents : 'AGENTS.md',
		claude : 'CLAUDE.md',
		handoff : 'HANDOFF.md',
		gitattributes : '.gitattributes',
		hooks : '.githooks',
		testWorkflow : path.join('.github', 'workflows', 'test.yml'),
		pagesWorkflow : path.join('.github', 'workflows', 'pages.yml'),
	},
	// the project level below the repository root
	PROJECT_FOLDER = 'project',
	GIT_CRYPT_HEADER = '\0GITCRYPT\0',
	// the level the demo removal keeps: its patterns show the defines, which every project has
	KEPT_LEVEL = 'ci',
	PATTERNS_SECTION_HEADER = '//###[ PATTERNS ]',
	SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/,
	NAMESPACE_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/,
	DOMAIN_PATTERN = /^[a-z0-9]+([.-][a-z0-9]+)*$/,
	// quotes, backslashes and $ would need escaping somewhere along the files the name goes into
	NAME_PATTERN = /^[^'"\\$#\n]+$/
;



//###[ HELPERS ]########################################################################################################

function readText(filePath){
	return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}



// The container mounts the project on its own as well, so project files are named by their place in the project,
// whichever mount they were reached through.
function toRepositoryPath(repositoryDir, filePath){
	const projectPath = path.relative(ROOT_DIR, filePath);

	return projectPath.startsWith('..')
		? path.relative(repositoryDir, filePath)
		: path.join(PROJECT_FOLDER, projectPath)
	;
}



// the one match of a pattern with one group, or an error naming the file
function matchOnce(source, pattern, label){
	const matches = [...source.matchAll(new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`))];

	if( matches.length !== 1 ){
		throw new Error(`new-pattern-lab | expected one ${label}, found ${matches.length}`);
	}

	return matches[0];
}



// replaces the first group of the one match of a pattern
function replaceGroup(source, pattern, value, label){
	const
		match = matchOnce(source, pattern, label),
		groupStart = match.index + match[0].indexOf(match[1])
	;

	return `${source.slice(0, groupStart)}${value}${source.slice(groupStart + match[1].length)}`;
}



// "acme-pattern-library" as "acme_pattern_library"
function toNamespace(slug){
	return slug.replaceAll('-', '_');
}



function listLevels(){
	return fs.readdirSync(PATTERNS_DIR, {withFileTypes : true})
		.filter(entry => entry.isDirectory())
		.map(entry => entry.name)
	;
}



// every pattern, group and variant of the levels the demo removal takes out; each level keeps its own docs
function listDemoPaths(){
	return listLevels()
		.filter(level => level !== KEPT_LEVEL)
		.flatMap(level => fs.readdirSync(path.join(PATTERNS_DIR, level))
			.filter(entry => entry !== `_${level}.md`)
			.map(entry => path.join(PATTERNS_DIR, level, entry))
		)
	;
}



// one step per file that still mentions any of the terms, naming its lines
function listMentions(repositoryDir, relativePaths, terms, what){
	return relativePaths.flatMap(relativePath => {
		const lineNumbers = (readText(path.join(repositoryDir, relativePath)) ?? '')
			.split('\n')
			.map((line, i) => terms.some(term => line.includes(term)) ? i + 1 : null)
			.filter(lineNumber => lineNumber !== null)
		;

		return (lineNumbers.length === 0)
			? []
			: [`${relativePath} still ${what}, on line ${lineNumbers.join(', ')}`]
		;
	});
}



// a setext h2 section of a markdown file, from its title to the next h2, with the blank lines in between
function removeMarkdownSection(source, title){
	const
		lines = source.split('\n'),
		isH2 = i => (lines[i] ?? '') !== '' && /^-{3,}$/.test(lines[i + 1] ?? ''),
		start = lines.findIndex((line, i) => (line === title) && isH2(i))
	;

	if( start === -1 ) return null;

	let end = lines.findIndex((line, i) => (i > start + 1) && isH2(i));
	end = (end === -1) ? lines.length : end;

	const before = lines.slice(0, start);
	while( (before.length > 0) && (before.at(-1) === '') ){
		before.pop();
	}

	return (end === lines.length)
		? `${before.join('\n')}\n`
		: [...before, '', '', '', ...lines.slice(end)].join('\n')
	;
}



// list items mentioning the term, with their indented continuation lines
function removeListItems(source, term){
	const lines = source.split('\n'), kept = [];

	for( let i = 0; i < lines.length; i++ ){
		if( lines[i].startsWith('- ') ){
			let end = i + 1;
			while( (end < lines.length) && lines[end].startsWith('  ') ){
				end++;
			}

			if( lines.slice(i, end).join('\n').includes(term) ){
				i = end - 1;
				continue;
			}
		}

		kept.push(lines[i]);
	}

	return kept.join('\n');
}



// a top-level YAML job with the comment lines heading it, up to the next job
function removeWorkflowJob(source, jobName){
	const
		lines = source.split('\n'),
		start = lines.indexOf(`   ${jobName}:`)
	;

	if( start === -1 ) return null;

	let first = start;
	while( (first > 0) && lines[first - 1].startsWith('   #') ){
		first--;
	}

	let end = start + 1;
	while( (end < lines.length) && ((lines[end] === '') || lines[end].startsWith('    ')) ){
		end++;
	}

	const kept = [...lines.slice(0, first), ...lines.slice(end)];
	while( (kept.length > 0) && (kept.at(-1) === '') ){
		kept.pop();
	}

	return `${kept.join('\n')}\n`;
}



// the patterns section of the stylesheet entry without the @use lines of these levels
function removeStylesheetUses(source, levels){
	const
		lines = source.split('\n'),
		sectionStart = lines.findIndex(line => line.startsWith(PATTERNS_SECTION_HEADER))
	;

	if( sectionStart === -1 ) return null;

	let sectionEnd = lines.findIndex((line, i) => (i > sectionStart) && line.startsWith('//###['));
	sectionEnd = (sectionEnd === -1) ? lines.length : sectionEnd;

	const section = lines.slice(sectionStart + 1, sectionEnd)
		.filter(line => !levels.some(level => line.startsWith(`@use '${level}/`)))
		.join('\n')
		.replace(/\n{2,}/g, '\n\n')
		.trim()
	;

	// a blank line below the header, where the pattern scaffold lists the first stylesheet of an empty section
	const
		head = lines.slice(0, sectionStart + 1).join('\n'),
		body = (section === '') ? '' : `${section}\n`,
		rest = lines.slice(sectionEnd).join('\n')
	;

	return (rest === '') ? `${head}\n\n${body}` : `${head}\n\n${body}\n\n\n${rest}`;
}



// the app entry without its imports from these levels and the calls of what they imported
function removeScriptImports(source, levels){
	const
		importPattern = new RegExp(
			`^import \\{?\\s*(?:\\w+\\s+as\\s+)?(\\w+)\\s*\\}? from '(?:${levels.join('|')})/[^']+';\\n`,
			'gm'
		),
		names = [...source.matchAll(importPattern)].map(match => match[1])
	;

	let result = source.replace(importPattern, '');
	names.forEach(name => {
		result = result.replace(new RegExp(`^\\s*${name}\\(\\w*\\);\\n`, 'gm'), '');
	});

	return {source : result, names, remainingNames : names.filter(name => result.includes(name))};
}



// the patternlab-config.json array of dummy image configs, emptied, in the file's own layout
function emptyDummyImageConfigs(source){
	const start = source.indexOf('"configs" : [');
	if( start === -1 ) return null;

	let depth = 0, isInString = false, i = start + '"configs" : '.length;
	for( ; i < source.length; i++ ){
		const character = source[i];

		if( isInString ){
			if( character === '\\' ){
				i++;
			} else if( character === '"' ){
				isInString = false;
			}
		} else if( character === '"' ){
			isInString = true;
		} else if( character === '[' ){
			depth++;
		} else if( character === ']' ){
			depth--;
			if( depth === 0 ) break;
		}
	}

	return `${source.slice(0, start)}"configs" : []${source.slice(i + 1)}`;
}



//###[ EXPORTS ]########################################################################################################

/**
 * Finds the repository root: REPOSITORY_DIR, which make sets for the container, or the folder above the project
 * where it holds compose.yml, as in a checkout.
 *
 * @throws {Error} if neither leads to a repository root
 * @returns {String} the absolute path
 */
export function findRepositoryDir(){
	const candidates = [process.env.REPOSITORY_DIR, path.dirname(ROOT_DIR)].filter(Boolean);
	const repositoryDir = candidates.find(candidate => fs.existsSync(path.join(candidate, FILES.compose)));

	if( !repositoryDir ){
		throw new Error(
			'new-pattern-lab | the repository root is out of reach, run `make setup-new-pattern-lab`, which mounts it'
		);
	}

	return repositoryDir;
}



/**
 * Reads what the wizard asks about, as the files hold it now.
 *
 * @param {String} repositoryDir - from findRepositoryDir()
 * @throws {Error} if a value the wizard renames is missing from its file
 * @returns {Object} name, slug, namespace, description, author, license, devDomain, containerName, image, handoff
 * ('encrypted', 'plain' or 'none'), hasHandoffFrame, hasPagesWorkflow, demoPaths
 */
export function readSetup(repositoryDir){
	const
		compose = readText(path.join(repositoryDir, FILES.compose)),
		packageData = JSON.parse(readText(path.join(ROOT_DIR, 'package.json'))),
		defines = readText(path.join(APP_DIR, 'env', 'defines.js')),
		handoff = readText(path.join(repositoryDir, FILES.handoff))
	;

	return {
		name : matchOnce(defines, /PROJECT_NAME = '([^']*)'/, 'PROJECT_NAME in defines.js')[1],
		slug : packageData.name,
		namespace : matchOnce(defines, /PROJECT_NAMESPACE = '([^']*)'/, 'PROJECT_NAMESPACE in defines.js')[1],
		description : packageData.description ?? '',
		author : packageData.author ?? '',
		license : packageData.license ?? '',
		devDomain : matchOnce(compose, /^\s*- DEVDOMAIN=(\S*)$/m, 'DEVDOMAIN in compose.yml')[1],
		containerName : matchOnce(compose, /^\s*container_name: (\S+)$/m, 'container_name in compose.yml')[1],
		image : matchOnce(compose, /^\s*image: (\S+)$/m, 'image in compose.yml')[1],
		handoff : (handoff === null) ? 'none' : (handoff.startsWith(GIT_CRYPT_HEADER) ? 'encrypted' : 'plain'),
		hasHandoffFrame : fs.existsSync(path.join(repositoryDir, FILES.hooks)),
		hasPagesWorkflow : fs.existsSync(path.join(repositoryDir, FILES.pagesWorkflow)),
		demoPaths : listDemoPaths().map(demoPath => toRepositoryPath(repositoryDir, demoPath)),
	};
}



/**
 * Asks for the project's names and what to take out, offering the current values, and asks once more before anything
 * happens. Questions about things that are gone already are left out.
 *
 * @param {Object} setup - from readSetup()
 * @param {Object} prompter - from createPrompter() in tasks/prompt.js
 * @returns {Promise<Object|null>} the plan for applyPlan(), or null if nothing is to change or the answer was no
 */
export async function askForPlan(setup, prompter){
	const fRequire = (pattern, hint) => value => pattern.test(value) ? null : hint;

	const name = await prompter.ask('Project name, as people read it', {
		defaultValue : setup.name,
		validate : fRequire(NAME_PATTERN, 'no quotes, backslashes, $ or #, please'),
	});
	const slug = await prompter.ask('Technical name, for the package, container and image', {
		defaultValue : setup.slug,
		validate : fRequire(SLUG_PATTERN, 'lowercase letters, digits and single dashes, e.g. acme-patterns'),
	});
	const namespace = await prompter.ask('Namespace, for everything that must be globally unique', {
		defaultValue : (slug === setup.slug) ? setup.namespace : toNamespace(slug),
		validate : fRequire(NAMESPACE_PATTERN, 'lower snake case, e.g. acme_patterns'),
	});
	const description = await prompter.ask('Description', {defaultValue : setup.description});
	const author = await prompter.ask('Author', {
		defaultValue : setup.author,
		validate : fRequire(/^[^"\\\n]+$/, 'a name, without quotes or backslashes'),
	});
	const license = await prompter.ask('License (SPDX identifier)', {
		defaultValue : setup.license,
		validate : fRequire(/^[\w.+-]+( (AND|OR|WITH) [\w.+-]+)*$/, 'an SPDX identifier, e.g. MIT or UNLICENSED'),
	});
	const devDomain = await prompter.ask('Development domain', {
		defaultValue : setup.devDomain.replace(setup.slug, slug),
		validate : fRequire(DOMAIN_PATTERN, 'a domain, e.g. acme-patterns.local-development.com'),
	});

	const isDeletingHandoff = (setup.handoff === 'encrypted')
		&& await prompter.confirm('Delete HANDOFF.md? Only the template\'s key decrypts it')
	;
	const isDroppingHandoffFrame = setup.hasHandoffFrame
		&& !await prompter.confirm('Keep the encryption frame for a HANDOFF.md of your own (git-crypt, hooks, CI check)?')
	;
	const isDeletingPagesWorkflow = setup.hasPagesWorkflow
		&& !await prompter.confirm('Keep the workflow publishing the Pattern Lab on GitHub Pages?')
	;
	const isRemovingDemo = (setup.demoPaths.length > 0)
		&& await prompter.confirm(
			`Remove the demo? Deletes all ${setup.demoPaths.length} patterns and groups outside ${KEPT_LEVEL}, your own `
			+ 'as well, with their stylesheets, scripts and the dummy images',
			{defaultValue : false}
		)
	;

	const plan = {
		rename : {name, slug, namespace, description, author, license, devDomain},
		isDeletingHandoff,
		isDroppingHandoffFrame,
		isDeletingPagesWorkflow,
		isRemovingDemo,
	};

	const
		isRenaming = Object.entries(plan.rename).some(([key, value]) => setup[key] !== value),
		isTakingOut = isDeletingHandoff || isDroppingHandoffFrame || isDeletingPagesWorkflow || isRemovingDemo
	;
	if( !isRenaming && !isTakingOut ) return null;

	return await prompter.confirm('Apply these changes?') ? {...plan, isRenaming} : null;
}



/**
 * Renames the project wherever its names are written. Computes every change before writing any.
 *
 * @param {String} repositoryDir - from findRepositoryDir()
 * @param {Object} setup - from readSetup()
 * @param {Object} rename - name, slug, namespace, description, author, license, devDomain
 * @throws {Error} if a value to rename is not where it is expected, before anything is written
 * @returns {{changedPaths : String[], manualSteps : String[]}} the files changed, relative to the repository root, and
 * what is left to do by hand
 */
export function renameProject(repositoryDir, setup, rename){
	const
		changes = new Map(),
		manualSteps = [],
		fChange = (filePath, fEdit) => {
			const source = changes.get(filePath) ?? readText(filePath);
			changes.set(filePath, fEdit(source));
		},
		fJsonString = value => JSON.stringify(value),
		composePath = path.join(repositoryDir, FILES.compose),
		packagePath = path.join(ROOT_DIR, 'package.json'),
		lockPath = path.join(ROOT_DIR, 'package-lock.json'),
		definesPath = path.join(APP_DIR, 'env', 'defines.js'),
		licensePath = path.join(repositoryDir, FILES.license)
	;

	fChange(composePath, source => {
		let result = replaceGroup(source, /^\s*container_name: (\S+)$/m, `${rename.slug}__dev`, 'container_name');
		result = replaceGroup(result, /^\s*image: (\S+)$/m, rename.slug, 'image');
		result = replaceGroup(result, /^\s*- PROJECT=(.*)$/m, rename.name, 'PROJECT');
		return replaceGroup(result, /^\s*- DEVDOMAIN=(\S*)$/m, rename.devDomain, 'DEVDOMAIN');
	});

	fChange(packagePath, source => ['name', 'description', 'author', 'license'].reduce(
		(result, key) => replaceGroup(
			result,
			new RegExp(`^\\t"${key}" : ("(?:[^"\\\\]|\\\\.)*")`, 'm'),
			fJsonString(key === 'name' ? rename.slug : rename[key]),
			`"${key}" in package.json`
		),
		source
	));

	// npm ci (make install) takes the lock as it is, so its root entries would keep the old name until an npm install
	if( fs.existsSync(lockPath) ){
		fChange(lockPath, source => {
			const result = replaceGroup(
				source,
				/^\t"name": ("(?:[^"\\]|\\.)*")/m,
				fJsonString(rename.slug),
				'"name" in package-lock.json'
			);
			return replaceGroup(
				result,
				/^\t\t"": \{\n\t\t\t"name": ("(?:[^"\\]|\\.)*")/m,
				fJsonString(rename.slug),
				'root package "name" in package-lock.json'
			);
		});
	}

	fChange(definesPath, source => {
		const result = replaceGroup(source, /PROJECT_NAME = '([^']*)'/, rename.name, 'PROJECT_NAME');
		return replaceGroup(result, /PROJECT_NAMESPACE = '([^']*)'/, rename.namespace, 'PROJECT_NAMESPACE');
	});

	const
		oldConfigGlobal = `__${setup.namespace.toUpperCase()}__CONFIG`,
		newConfigGlobal = `__${rename.namespace.toUpperCase()}__CONFIG`,
		metaPaths = fs.readdirSync(META_DIR)
			.map(fileName => path.join(META_DIR, fileName))
			.filter(metaPath => readText(metaPath).includes(oldConfigGlobal))
	;
	metaPaths.forEach(metaPath => {
		fChange(metaPath, source => source.replaceAll(oldConfigGlobal, newConfigGlobal));
	});
	if( (metaPaths.length === 0) && (oldConfigGlobal !== newConfigGlobal) ){
		manualSteps.push(`set the config global in the head template to ${newConfigGlobal}, it was not found`);
	}

	const license = readText(licensePath);
	if( rename.license !== 'MIT' ){
		manualSteps.push(`replace the MIT text in ${FILES.license} with the text of ${rename.license}`);
	} else if( (license !== null) && (rename.author !== setup.author) && !/^Copyright \(c\) /m.test(license) ){
		manualSteps.push(`name ${rename.author} as the copyright holder in ${FILES.license}`);
	} else if( (license !== null) && (rename.author !== setup.author) ){
		fChange(licensePath, source => replaceGroup(
			source,
			/^Copyright \(c\) (.*)$/m,
			`${new Date().getFullYear()} ${rename.author}`,
			`copyright line in ${FILES.license}`
		));
	}

	const changedPaths = [...changes]
		.filter(([filePath, source]) => source !== readText(filePath))
		.map(([filePath, source]) => {
			fs.writeFileSync(filePath, source);
			return toRepositoryPath(repositoryDir, filePath);
		})
	;

	if( rename.slug !== setup.slug ){
		manualSteps.push(
			`the image is called ${rename.slug} now: \`make create\` builds it, \`docker image rm ${setup.image}\` `
			+ 'removes the old one'
		);
	}

	const oldNames = [setup.slug, setup.devDomain, setup.name]
		.filter((oldValue, i) => oldValue !== [rename.slug, rename.devDomain, rename.name][i])
	;
	if( oldNames.length > 0 ){
		manualSteps.push(...listMentions(repositoryDir, [FILES.readme, FILES.agents], oldNames, 'uses the old names'));
	}

	return {changedPaths, manualSteps};
}



/**
 * Deletes HANDOFF.md, the template's session notes, which only the template's key decrypts.
 *
 * @param {String} repositoryDir - from findRepositoryDir()
 * @returns {{changedPaths : String[], manualSteps : String[]}} the deleted file
 */
export function deleteHandoff(repositoryDir){
	fs.rmSync(path.join(repositoryDir, FILES.handoff));

	return {changedPaths : [FILES.handoff], manualSteps : []};
}



/**
 * Takes out the frame that keeps HANDOFF.md encrypted: its git attribute, the hooks, the CI check, the make targets
 * and the agent files' handoff rules. What it cannot find stays as it is and comes back as a step to do by hand.
 *
 * @param {String} repositoryDir - from findRepositoryDir()
 * @returns {{changedPaths : String[], manualSteps : String[]}} the files changed or deleted, relative to the repository
 * root, and what is left to do by hand
 */
export function dropHandoffFrame(repositoryDir){
	const
		changes = new Map(),
		manualSteps = ['git config --unset core.hooksPath, on the host, so git stops looking for the hooks'],
		fRead = relativePath => changes.get(relativePath) ?? readText(path.join(repositoryDir, relativePath)),
		fChange = (relativePath, result, missing) => {
			if( result === null ){
				manualSteps.push(`${relativePath}: ${missing}`);
			} else {
				changes.set(relativePath, result);
			}
		}
	;

	const gitattributes = fRead(FILES.gitattributes);
	if( gitattributes !== null ){
		const lines = gitattributes.split('\n'), handoffLine = lines.findIndex(line => line.startsWith('HANDOFF.md '));
		if( handoffLine === -1 ){
			fChange(FILES.gitattributes, null, 'remove the HANDOFF.md attribute');
		} else {
			let first = handoffLine;
			while( (first > 0) && lines[first - 1].startsWith('#') ){
				first--;
			}
			fChange(FILES.gitattributes, [...lines.slice(0, first), ...lines.slice(handoffLine + 1)].join('\n').trim());
		}
	}

	const testWorkflow = fRead(FILES.testWorkflow);
	if( testWorkflow !== null ){
		fChange(FILES.testWorkflow, removeWorkflowJob(testWorkflow, 'handoff'), 'remove the handoff job');
	}

	const makefile = fRead(FILES.makefile);
	if( makefile !== null ){
		changes.set(FILES.makefile, makefile
			.replace(/^\t\$\(MAKE\) --no-print-directory enable-hooks\n/m, '')
			.replace(/^\t@if head -c 9 HANDOFF\.md[\s\S]*?^\tfi\n/m, '')
			.replace('from scratch: hooks, image,', 'from scratch: image,')
			.replace(/^###\[ REPOSITORY \][\s\S]*?(?=^###\[)/m, '')
		);
		if( /enable-hooks|check-handoff|HANDOFF\.md/.test(changes.get(FILES.makefile)) ){
			manualSteps.push(`${FILES.makefile}: remove what is left of the hooks and the handoff check`);
		}
	}

	const agents = fRead(FILES.agents);
	if( agents !== null ){
		fChange(FILES.agents, removeMarkdownSection(agents, 'Handoff'), 'remove the Handoff section');
	}

	const claude = fRead(FILES.claude);
	if( claude !== null ){
		changes.set(FILES.claude, removeListItems(claude, 'HANDOFF.md'));
	}

	const changedPaths = [...changes]
		.filter(([relativePath, source]) => source !== readText(path.join(repositoryDir, relativePath)))
		.map(([relativePath, source]) => {
			const filePath = path.join(repositoryDir, relativePath);
			if( (relativePath === FILES.gitattributes) && (source === '') ){
				fs.rmSync(filePath);
			} else {
				fs.writeFileSync(filePath, source.endsWith('\n') ? source : `${source}\n`);
			}
			return relativePath;
		})
	;

	if( fs.existsSync(path.join(repositoryDir, FILES.hooks)) ){
		fs.rmSync(path.join(repositoryDir, FILES.hooks), {recursive : true});
		changedPaths.push(FILES.hooks);
	}

	// rules and descriptions around the frame are prose, worded freely, so they are only pointed at
	manualSteps.push(...listMentions(
		repositoryDir,
		[FILES.agents, FILES.claude, FILES.readme],
		['HANDOFF.md', 'git-crypt', 'git hooks'],
		'mentions HANDOFF.md, git-crypt or the git hooks'
	));

	return {changedPaths, manualSteps};
}



/**
 * Deletes the workflow that publishes the Pattern Lab on GitHub Pages.
 *
 * @param {String} repositoryDir - from findRepositoryDir()
 * @returns {{changedPaths : String[], manualSteps : String[]}} the deleted file, and the readme's mentions of it
 */
export function deletePagesWorkflow(repositoryDir){
	fs.rmSync(path.join(repositoryDir, FILES.pagesWorkflow));

	return {
		changedPaths : [FILES.pagesWorkflow],
		manualSteps : listMentions(repositoryDir, [FILES.readme], ['pages.yml'], 'mentions the Pages workflow'),
	};
}



/**
 * Removes the demo: every pattern and group outside the kept level, their @use lines in the stylesheet entry, the
 * app entry's imports from them, the dummy image configs and every image in the dummy image folders. The levels and
 * their docs stay, so new patterns have a place.
 *
 * @param {String} repositoryDir - from findRepositoryDir()
 * @throws {Error} if the stylesheet entry has no patterns section, before anything is deleted
 * @returns {{changedPaths : String[], manualSteps : String[]}} the files changed or deleted, relative to the repository
 * root, and what is left to do by hand
 */
export function removeDemo(repositoryDir){
	const
		levels = listLevels().filter(level => level !== KEPT_LEVEL),
		stylesEntryPath = path.join(STYLES_DIR, 'index.scss'),
		appEntryPath = path.join(APP_DIR, 'index.js'),
		configPath = path.join(ROOT_DIR, 'patternlab-config.json'),
		manualSteps = []
	;

	const stylesEntry = removeStylesheetUses(readText(stylesEntryPath), levels);
	if( stylesEntry === null ){
		throw new Error(
			`new-pattern-lab | the stylesheet entry has no "${PATTERNS_SECTION_HEADER}" section, nothing removed`
		);
	}

	const appEntry = removeScriptImports(readText(appEntryPath), levels);
	appEntry.remainingNames.forEach(name => {
		manualSteps.push(`${toRepositoryPath(repositoryDir, appEntryPath)} still uses ${name}, which was removed`);
	});

	const config = emptyDummyImageConfigs(readText(configPath));
	if( config === null ){
		manualSteps.push('empty the dummy image configs in patternlab-config.json, they were not found');
	}

	const demoPaths = listDemoPaths();
	demoPaths.forEach(demoPath => {
		fs.rmSync(demoPath, {recursive : true});
	});

	const changedPaths = demoPaths.map(demoPath => toRepositoryPath(repositoryDir, demoPath));
	[[stylesEntryPath, stylesEntry], [appEntryPath, appEntry.source], [configPath, config]]
		.filter(([filePath, source]) => (source !== null) && (source !== readText(filePath)))
		.forEach(([filePath, source]) => {
			fs.writeFileSync(filePath, source);
			changedPaths.push(toRepositoryPath(repositoryDir, filePath));
		})
	;

	['dummy-images', 'dummy-content']
		.map(folder => path.join(IMAGES_DIR, folder))
		.filter(folder => fs.existsSync(folder))
		.forEach(folder => {
			fs.rmSync(folder, {recursive : true});
			changedPaths.push(toRepositoryPath(repositoryDir, folder));
		})
	;

	return {changedPaths, manualSteps};
}



/**
 * The steps left to do by hand where the handoff file is gone but its frame stays.
 *
 * @returns {String[]} the steps, in order
 */
export function listHandoffFrameSteps(){
	return [
		'git-crypt init, on the host, then git-crypt export-key with a path outside the repository, and keep that key',
		'start a HANDOFF.md of your own, git-crypt encrypts it from the first commit',
	];
}
