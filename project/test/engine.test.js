/*
 * ~TESTS: ENGINE~
 *
 * Loading a render engine with tasks/engine.js: the merged config, and the loud failures for engines that cannot run.
 * Broken engines are written into a project copy, never into render-engines/ itself.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import test from 'ava';

import {IS_PHP_AVAILABLE, createProjectCopy, importFromCopy} from './helpers.js';

import {loadEngine} from '../tasks/engine.js';
import {ROOT_DIR} from '../tasks/paths.js';



//###[ HELPERS ]########################################################################################################

// an engine folder "probe" in a project copy, its config as given, and loadEngine() from that copy
async function loadProbeEngine(t, engineConfigs){
	const
		projectDir = createProjectCopy(t),
		engineDir = path.join(projectDir, 'render-engines', 'probe')
	;

	fs.mkdirSync(engineDir);
	fs.writeFileSync(path.join(engineDir, 'patternlab-config.json'), JSON.stringify(engineConfigs));

	const {loadEngine : loadEngineFromCopy} = await importFromCopy(projectDir, 'tasks/engine.js');

	return () => loadEngineFromCopy('probe');
}



//###[ TESTS ]##########################################################################################################

test('twing merges its config over the project config', t => {
	const engine = loadEngine('twing');

	t.is(engine.name, 'twing');
	t.deepEqual(engine.templateExtensions, ['twig']);
	t.deepEqual(engine.warnings, []);
	t.is(engine.patternLabConfig.patternExtension, 'twig');
	t.deepEqual(Object.keys(engine.patternLabConfig.engines), ['twing']);
	t.is(engine.patternLabConfig.paths.source.patterns, './source/_patterns/');
	t.truthy(engine.patternLabConfig.additions.dummyImages);
});



test('a local engine package becomes absolute, since Pattern Lab requires it from its own folder', t => {
	const enginePackage = loadEngine('twing').patternLabConfig.engines.twing.package;

	t.is(enginePackage, path.join(ROOT_DIR, 'render-engines', 'twing', 'twing-engine.cjs'));
});



test('handlebars loads, warning that no pattern exists as .hbs', t => {
	const engine = loadEngine('handlebars');

	t.deepEqual(engine.templateExtensions, ['hbs']);
	t.is(engine.patternLabConfig.engines.handlebars.package, '@pattern-lab/engine-handlebars');
	t.is(engine.warnings.length, 1);
	t.regex(engine.warnings[0], /no \.hbs patterns/);
});



test('twig keeps the key its package insists on, and needs PHP', t => {
	if( IS_PHP_AVAILABLE ){
		const engine = loadEngine('twig');

		t.deepEqual(Object.keys(engine.patternLabConfig.engines), ['twig-php']);
		t.deepEqual(engine.patternLabConfig.additions.engineCommands, ['php']);
		t.truthy(engine.patternLabConfig.additions.dummyImages);
	} else {
		t.throws(() => loadEngine('twig'), {message : /twig needs "php" in the container.*make create/});
	}
});



test('an unknown engine fails, naming the engines there are', t => {
	t.throws(() => loadEngine('mustache'), {message : /unknown engine "mustache", choose one of: .*twing/});
});



test('an engine config fails without exactly one engine', async t => {
	const fLoad = await loadProbeEngine(t, {
		engines : {
			first : {package : 'twing'},
			second : {package : 'twing'},
		},
	});

	t.throws(fLoad, {message : /needs exactly one entry under "engines", has 2/});
});



test('an engine config fails without a package', async t => {
	const fLoad = await loadProbeEngine(t, {engines : {probe : {fileExtensions : ['twig']}}});

	t.throws(fLoad, {message : /has no "engines\.probe\.package"/});
});



test('an engine fails when its package is not installed', async t => {
	const fLoad = await loadProbeEngine(t, {engines : {probe : {package : 'no-such-engine-package'}}});

	t.throws(fLoad, {message : /needs "no-such-engine-package", which is not installed: make install/});
});



test('an engine fails when an extension file is missing', async t => {
	const fLoad = await loadProbeEngine(t, {
		engines : {
			probe : {
				package : 'twing',
				extend : './render-engines/probe/missing.cjs',
			},
		},
	});

	t.throws(fLoad, {message : /extension file "\.\/render-engines\/probe\/missing\.cjs" .* does not exist/});
});



test('an engine fails when a command it calls is missing', async t => {
	const fLoad = await loadProbeEngine(t, {
		engines : {probe : {package : 'twing', fileExtensions : ['twig']}},
		additions : {engineCommands : ['no-such-command']},
	});

	t.throws(fLoad, {message : /probe needs "no-such-command" in the container/});
});



test('an engine\'s additions join the project\'s', async t => {
	const fLoad = await loadProbeEngine(t, {
		engines : {probe : {package : 'twing', fileExtensions : ['twig']}},
		additions : {probe : true},
	});

	const additions = fLoad().patternLabConfig.additions;

	t.true(additions.probe);
	t.truthy(additions.dummyImages);
});
