/*
 * ~PATTERN SCAFFOLD~
 *
 * Creates the files of a new pattern under one base name, with its stylesheet listed in the stylesheet entry. Nothing
 * existing is ever overwritten.
 *
 * Scripts are left out: few patterns need one, and wiring one in is a decision of its own.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import {PATTERNS_DIR, STYLES_DIR, toProjectPath} from './paths.js';



//###[ CONSTANTS ]######################################################################################################

const
	STYLES_ENTRY_FILE = path.join(STYLES_DIR, 'index.scss'),
	// where the entry lists the patterns' stylesheets, up to the next section header
	PATTERNS_SECTION_HEADER = '//###[ PATTERNS ]',
	SECTION_HEADER_PREFIX = '//###[',
	SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/,
	// the word a level's patterns carry in their class and banner; other levels use their folder name
	PREFIXES_BY_LEVEL = {
		atoms : 'atom',
		molecules : 'molecule',
		organisms : 'organism',
		templates : 'template',
		pages : 'page',
	},
	INITIAL_STATE = 'inprogress'
;



//###[ HELPERS ]########################################################################################################

// "search-field" as "Search Field"
function toTitle(slug){
	return slug
		.split('-')
		.map(word => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
		.join(' ')
	;
}



// the order in a front matter file, null where it has none
function readOrder(markdownFile){
	if( !fs.existsSync(markdownFile) ) return null;

	const match = fs.readFileSync(markdownFile, 'utf8').match(/^order:\s*(\d+)\s*$/m);

	return (match === null) ? null : parseInt(match[1], 10);
}



// one more than the highest order among these front matter files, 1 where none has one
function findNextOrder(markdownFiles){
	const orders = markdownFiles
		.map(file => readOrder(file))
		.filter(order => order !== null)
	;

	return (orders.length > 0) ? Math.max(...orders) + 1 : 1;
}



function listLevels(){
	return fs.readdirSync(PATTERNS_DIR, {withFileTypes : true})
		.filter(entry => entry.isDirectory())
		.map(entry => entry.name)
		.sort((a, b) => {
			const
				orderA = readOrder(path.join(PATTERNS_DIR, a, `_${a}.md`)) ?? Infinity,
				orderB = readOrder(path.join(PATTERNS_DIR, b, `_${b}.md`)) ?? Infinity
			;

			return (orderA === orderB) ? a.localeCompare(b) : orderA - orderB;
		})
	;
}



function parsePatternPath(patternPath){
	const
		parts = `${patternPath ?? ''}`.trim().split('/'),
		levels = listLevels()
	;

	if( (parts.length < 2) || (parts.length > 3) || !parts.every(part => SLUG_PATTERN.test(part)) ){
		throw new Error(
			`pattern-scaffold | "${patternPath ?? ''}" is no pattern path, use level/group/name or level/name in `
			+ 'lowercase with hyphens, e.g. molecules/forms/search-field'
		);
	}

	const [level, ...rest] = parts;
	if( !levels.includes(level) ){
		throw new Error(`pattern-scaffold | unknown level "${level}", choose one of: ${levels.join(', ')}`);
	}

	return {
		level,
		levels,
		group : (rest.length > 1) ? rest[0] : null,
		name : rest.at(-1),
	};
}



function drawTemplate(templateExtension, className, bannerName){
	if( templateExtension === 'hbs' ){
		return [
			'{{!--',
			`\t~${bannerName}~`,
			'--}}',
			'',
			'',
			'',
			`<div class="${className}{{style_modifier}}">`,
			'\t{{text}}',
			'</div>',
			'',
		].join('\n');
	}

	return [
		'{#',
		`\t~${bannerName}~`,
		'#}',
		'',
		'',
		'',
		`<div class="${className}{{ style_modifier() }}">`,
		'\t{{ text }}',
		'</div>',
		'',
	].join('\n');
}



// in the project's JSON layout, `"key" : value`
function drawData(title){
	return `{\n\t"text" : ${JSON.stringify(title)}\n}\n`;
}



function drawDocumentation(title, order){
	return [
		'---',
		`title: ${title}`,
		`order: ${order}`,
		`state: ${INITIAL_STATE}`,
		'---',
		`What the ${title.toLowerCase()} is for, and when to use it.`,
		'',
	].join('\n');
}



function drawStylesheet(className, bannerName){
	return [
		'/*',
		` * ~${bannerName}~`,
		' */',
		'',
		'',
		'',
		`.${className} {`,
		'}',
		'',
	].join('\n');
}



function drawGroupDocumentation(title, order){
	return [
		'---',
		`title: ${title}`,
		`order: ${order}`,
		'---',
		'',
	].join('\n');
}



// The stylesheet entry with the pattern's @use added to its patterns section: after the level's last @use, or for a
// level without one, in a block of its own after the levels before it, so the entry keeps going from the simplest
// patterns to the most complex. An entry that lists the stylesheet already stays as it is.
function addStylesheetUse(entrySource, useLine, level, levels){
	const
		lines = entrySource.split('\n'),
		sectionStart = lines.findIndex(line => line.startsWith(PATTERNS_SECTION_HEADER))
	;

	if( sectionStart === -1 ){
		throw new Error(
			`pattern-scaffold | ${toProjectPath(STYLES_ENTRY_FILE)} has no "${PATTERNS_SECTION_HEADER}" section `
			+ 'to list the stylesheet in, nothing was created'
		);
	}

	if( lines.includes(useLine) ) return entrySource;

	const
		nextSection = lines.findIndex((line, i) => (i > sectionStart) && line.startsWith(SECTION_HEADER_PREFIX)),
		sectionEnd = (nextSection === -1) ? lines.length : nextSection,
		fFindUses = levelNames => lines
			.map((line, i) => ({line, i}))
			.filter(({line, i}) => {
				return (i > sectionStart)
					&& (i < sectionEnd)
					&& levelNames.some(levelName => line.startsWith(`@use '${levelName}/`))
				;
			})
			.map(({i}) => i)
		,
		levelUses = fFindUses([level]),
		earlierUses = fFindUses(levels.slice(0, levels.indexOf(level))),
		laterUses = fFindUses(levels.slice(levels.indexOf(level) + 1))
	;

	if( levelUses.length > 0 ){
		lines.splice(levelUses.at(-1) + 1, 0, useLine);
	} else if( earlierUses.length > 0 ){
		lines.splice(earlierUses.at(-1) + 1, 0, '', useLine);
	} else if( laterUses.length > 0 ){
		lines.splice(laterUses[0], 0, useLine, '');
	} else {
		// an empty section: below its header and the blank line after it
		lines.splice(sectionStart + 2, 0, useLine);
	}

	return lines.join('\n');
}



//###[ EXPORTS ]########################################################################################################

/**
 * Creates a pattern's files, its group's documentation where the group is new, and lists its stylesheet in the
 * stylesheet entry.
 *
 * @param {String} patternPath - level/group/name or level/name, slugs, e.g. `molecules/forms/search-field`
 * @param {String} templateExtension - the engine's template format, e.g. `twig` or `hbs`
 * @throws {Error} for a malformed path, an unknown level, a file that exists already, or an entry stylesheet without
 * a patterns section; before anything is written
 * @returns {{createdPaths : String[], updatedPaths : String[]}} the files created and changed, relative to the
 * project root
 *
 * @example
 * createPattern('molecules/forms/search-field', 'twig');
 * // => {createdPaths : ['source/_patterns/molecules/forms/search-field.twig', …], updatedPaths : […]}
 */
export function createPattern(patternPath, templateExtension){
	const
		{level, levels, group, name} = parsePatternPath(patternPath),
		levelDir = path.join(PATTERNS_DIR, level),
		patternDir = (group !== null) ? path.join(levelDir, group) : levelDir,
		prefix = PREFIXES_BY_LEVEL[level] ?? level,
		className = `${prefix}-${name}`,
		bannerName = `${prefix} ${name}`.replaceAll('-', ' ').toUpperCase(),
		title = toTitle(name),
		siblingDocs = fs.existsSync(patternDir)
			? fs.readdirSync(patternDir)
				.filter(file => file.endsWith('.md') && !file.startsWith('_'))
				.map(file => path.join(patternDir, file))
			: []
		,
		files = [
			[`${name}.${templateExtension}`, drawTemplate(templateExtension, className, bannerName)],
			[`${name}.json`, drawData(title)],
			[`${name}.md`, drawDocumentation(title, findNextOrder(siblingDocs))],
			[`${name}.scss`, drawStylesheet(className, bannerName)],
		].map(([file, content]) => ({filePath : path.join(patternDir, file), content}))
	;

	const groupDoc = ((group !== null) && !fs.existsSync(patternDir))
		? {
			filePath : path.join(patternDir, `_${group}.md`),
			content : drawGroupDocumentation(
				toTitle(group),
				findNextOrder(
					fs.readdirSync(levelDir, {withFileTypes : true})
						.filter(entry => entry.isDirectory())
						.map(entry => path.join(levelDir, entry.name, `_${entry.name}.md`))
				)
			),
		}
		: null
	;

	const existingFiles = files.filter(file => fs.existsSync(file.filePath));
	if( existingFiles.length > 0 ){
		throw new Error(
			`pattern-scaffold | ${existingFiles.map(file => toProjectPath(file.filePath)).join(', ')} exists already, `
			+ 'nothing was created'
		);
	}

	const
		createdFiles = (groupDoc !== null) ? [groupDoc, ...files] : files,
		stylesheetPath = [level, group, name].filter(part => part !== null).join('/'),
		entrySource = fs.readFileSync(STYLES_ENTRY_FILE, 'utf8'),
		// computed before anything is written, since it fails for an entry without a patterns section
		updatedEntrySource = addStylesheetUse(entrySource, `@use '${stylesheetPath}';`, level, levels)
	;

	fs.mkdirSync(patternDir, {recursive : true});
	createdFiles.forEach(file => {
		fs.writeFileSync(file.filePath, file.content);
	});

	const isEntryUpdated = (updatedEntrySource !== entrySource);
	if( isEntryUpdated ){
		fs.writeFileSync(STYLES_ENTRY_FILE, updatedEntrySource);
	}

	return {
		createdPaths : createdFiles.map(file => toProjectPath(file.filePath)),
		updatedPaths : isEntryUpdated ? [toProjectPath(STYLES_ENTRY_FILE)] : [],
	};
}
