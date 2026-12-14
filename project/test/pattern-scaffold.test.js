/*
 * ~TESTS: PATTERN SCAFFOLD~
 *
 * Creating patterns with tasks/pattern-scaffold.js, in project copies. Tests that check where the stylesheet is listed
 * write their own stylesheet entry, so they hold whatever the project's patterns are.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import test from 'ava';

import {createProjectCopy, importFromCopy, runTasks} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	PATTERNS_DIR = path.join('source', '_patterns'),
	STYLES_ENTRY_FILE = path.join('source', 'styles', 'index.scss'),
	// a stylesheet entry with atoms and organisms listed, no molecules, templates or pages
	PROBE_ENTRY = [
		'@use \'env/defines\';',
		'',
		'',
		'',
		'//###[ PATTERNS ]#####',
		'',
		'@use \'atoms/text/copytext\';',
		'@use \'atoms/text/primary-headline\';',
		'',
		'@use \'organisms/forms/form\';',
		'',
	].join('\n')
;



//###[ HELPERS ]########################################################################################################

async function prepareCopy(t, {entry=null}={}){
	const projectDir = createProjectCopy(t);

	if( entry !== null ){
		fs.writeFileSync(path.join(projectDir, STYLES_ENTRY_FILE), entry);
	}

	const {createPattern} = await importFromCopy(projectDir, 'tasks/pattern-scaffold.js');

	return {
		projectDir,
		createPattern,
		fRead : file => fs.readFileSync(path.join(projectDir, file), 'utf8'),
		fExists : file => fs.existsSync(path.join(projectDir, file)),
	};
}



function readOrder(markdown){
	return parseInt(markdown.match(/^order: (\d+)$/m)[1], 10);
}



//###[ TESTS ]##########################################################################################################

test('creates template, data, docs and stylesheet, and the docs of a new group', async t => {
	const
		{projectDir, createPattern, fRead} = await prepareCopy(t),
		groupDir = path.join(PATTERNS_DIR, 'molecules', 'probe-group'),
		result = createPattern('molecules/probe-group/probe-field', 'twig')
	;

	t.deepEqual(result.createdPaths, [
		`${groupDir}/_probe-group.md`,
		`${groupDir}/probe-field.twig`,
		`${groupDir}/probe-field.json`,
		`${groupDir}/probe-field.md`,
		`${groupDir}/probe-field.scss`,
	]);
	t.deepEqual(result.updatedPaths, [STYLES_ENTRY_FILE]);

	t.is(fRead(`${groupDir}/probe-field.twig`), [
		'{#',
		'\t~MOLECULE PROBE FIELD~',
		'#}',
		'',
		'',
		'',
		'<div class="molecule-probe-field{{ style_modifier() }}">',
		'\t{{ text }}',
		'</div>',
		'',
	].join('\n'));
	t.deepEqual(JSON.parse(fRead(`${groupDir}/probe-field.json`)), {text : 'Probe Field'});
	t.regex(fRead(`${groupDir}/probe-field.md`), /^---\ntitle: Probe Field\norder: 1\nstate: inprogress\n---\n/);
	t.regex(fRead(`${groupDir}/probe-field.scss`), /~MOLECULE PROBE FIELD~[\s\S]*\n\.molecule-probe-field \{\n\}\n$/);

	// the new group comes after the level's existing groups
	const siblingGroupOrders = fs.readdirSync(path.join(projectDir, PATTERNS_DIR, 'molecules'))
		.filter(group => fs.existsSync(path.join(projectDir, PATTERNS_DIR, 'molecules', group, `_${group}.md`)))
		.filter(group => group !== 'probe-group')
		.map(group => readOrder(fRead(path.join(PATTERNS_DIR, 'molecules', group, `_${group}.md`))))
	;
	const groupDoc = fRead(`${groupDir}/_probe-group.md`);
	t.regex(groupDoc, /^---\ntitle: Probe Group\n/);
	t.is(readOrder(groupDoc), Math.max(0, ...siblingGroupOrders) + 1);
});



test('orders a pattern after its siblings', async t => {
	const {createPattern, fRead} = await prepareCopy(t);

	createPattern('atoms/probe-group/first', 'twig');
	createPattern('atoms/probe-group/second', 'twig');

	t.is(readOrder(fRead(path.join(PATTERNS_DIR, 'atoms', 'probe-group', 'second.md'))), 2);
});



test('creates a pattern without a group directly in its level', async t => {
	const {createPattern, fExists} = await prepareCopy(t);

	createPattern('templates/probe-page', 'twig');

	t.true(fExists(path.join(PATTERNS_DIR, 'templates', 'probe-page.twig')));
});



test('writes the template in the engine\'s format', async t => {
	const {createPattern, fRead} = await prepareCopy(t);

	createPattern('molecules/probe-group/probe-field', 'hbs');

	t.regex(
		fRead(path.join(PATTERNS_DIR, 'molecules', 'probe-group', 'probe-field.hbs')),
		/^\{\{!--\n\t~MOLECULE PROBE FIELD~\n--\}\}\n[\s\S]*<div class="molecule-probe-field\{\{style_modifier\}\}">/
	);
});



test('lists the stylesheet after the last one of its level', async t => {
	const {createPattern, fRead} = await prepareCopy(t, {entry : PROBE_ENTRY});

	createPattern('atoms/forms/probe-input', 'twig');

	t.regex(fRead(STYLES_ENTRY_FILE), /@use 'atoms\/text\/primary-headline';\n@use 'atoms\/forms\/probe-input';\n\n/);
});



test('lists the first stylesheet of a level in a block after the levels before it', async t => {
	const {createPattern, fRead} = await prepareCopy(t, {entry : PROBE_ENTRY});

	createPattern('molecules/forms/probe-field', 'twig');

	t.true(fRead(STYLES_ENTRY_FILE).includes([
		'@use \'atoms/text/primary-headline\';',
		'',
		'@use \'molecules/forms/probe-field\';',
		'',
		'@use \'organisms/forms/form\';',
	].join('\n')));
});



test('lists a stylesheet only once', async t => {
	const {createPattern, fRead} = await prepareCopy(t, {
		entry : PROBE_ENTRY.replace('@use \'organisms/forms/form\';', '@use \'organisms/forms/probe-form\';'),
	});

	const result = createPattern('organisms/forms/probe-form', 'twig');

	t.deepEqual(result.updatedPaths, []);
	t.is(fRead(STYLES_ENTRY_FILE).split('@use \'organisms/forms/probe-form\';').length, 2);
});



test('refuses to overwrite and creates nothing then', async t => {
	const {createPattern, fRead, fExists} = await prepareCopy(t);
	createPattern('molecules/probe-group/probe-field', 'twig');

	const entryBefore = fRead(STYLES_ENTRY_FILE);

	t.throws(() => createPattern('molecules/probe-group/probe-field', 'twig'), {
		message : /probe-field\.twig, .*probe-field\.scss exists already, nothing was created/,
	});
	t.is(fRead(STYLES_ENTRY_FILE), entryBefore);
	t.true(fExists(path.join(PATTERNS_DIR, 'molecules', 'probe-group', 'probe-field.twig')));
});



test('refuses paths that are no level/group/name of slugs', async t => {
	const {createPattern} = await prepareCopy(t);

	['', 'molecules', 'molecules/a/b/c', 'molecules/Forms/field', 'molecules/forms/field_name'].forEach(patternPath => {
		t.throws(() => createPattern(patternPath, 'twig'), {message : /is no pattern path/}, patternPath);
	});
});



test('refuses an unknown level, naming the levels there are', async t => {
	const {createPattern} = await prepareCopy(t);

	t.throws(() => createPattern('widgets/probe', 'twig'), {message : /unknown level "widgets", choose one of: .*atoms/});
});



test('refuses a stylesheet entry without a patterns section, before creating anything', async t => {
	const {createPattern, fExists} = await prepareCopy(t, {entry : '@use \'env/defines\';\n'});

	t.throws(() => createPattern('molecules/probe-group/probe-field', 'twig'), {
		message : /has no "\/\/###\[ PATTERNS \]"/,
	});
	t.false(fExists(path.join(PATTERNS_DIR, 'molecules', 'probe-group')));
});



test('a created pattern builds right away', async t => {
	const projectDir = createProjectCopy(t);

	const created = await runTasks(projectDir, [
		'--task=create-pattern',
		'--engine=twing',
		'--pattern=molecules/probe-group/probe-field',
	]);
	t.is(created.exitCode, 0, created.output);

	const built = await runTasks(projectDir, ['--task=build', '--environment=pl', '--engine=twing']);
	t.is(built.exitCode, 0, built.output);

	const page = fs.readFileSync(
		path.join(
			projectDir,
			'public',
			'patterns',
			'molecules-probe-group-probe-field',
			'molecules-probe-group-probe-field.rendered.html'
		),
		'utf8'
	);
	t.regex(page, /<div class="molecule-probe-field">\s*Probe Field\s*<\/div>/);
});
