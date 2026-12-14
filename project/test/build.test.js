/*
 * ~TESTS: BUILD~
 *
 * Complete builds with tasks.js, each in a project copy, so a test can break a pattern, a stylesheet or a script
 * without touching the project. Slow by nature: each one runs Pattern Lab, esbuild and Sass.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import test from 'ava';

import {createProjectCopy, runTasks} from './helpers.js';



//###[ HELPERS ]########################################################################################################

function build(projectDir, environment){
	return runTasks(projectDir, ['--task=build', `--environment=${environment}`, '--engine=twing', '--project=test']);
}



// the page Pattern Lab renders for every template in source/_patterns, named after its path: "atoms/forms/input-label"
// becomes patterns/atoms-forms-input-label/atoms-forms-input-label.rendered.html
function listExpectedPatternPages(projectDir){
	const patternsDir = path.join(projectDir, 'source', '_patterns');

	return fs.readdirSync(patternsDir, {recursive : true})
		.map(file => `${file}`)
		.filter(file => file.endsWith('.twig') && !path.basename(file).startsWith('_'))
		.map(file => {
			const name = file.slice(0, -'.twig'.length).split(path.sep).join('-');
			return path.join('public', 'patterns', name, `${name}.rendered.html`);
		})
	;
}



function exists(projectDir, file){
	return fs.existsSync(path.join(projectDir, file));
}



function appendTo(projectDir, file, text){
	fs.appendFileSync(path.join(projectDir, file), text);
}



//###[ TESTS ]##########################################################################################################

test('the pl build renders every pattern, the scripts, the styles and the styleguide', async t => {
	const
		projectDir = createProjectCopy(t),
		{exitCode, output} = await build(projectDir, 'pl')
	;

	t.is(exitCode, 0, output);

	[
		'public/index.html',
		'public/css/app.css',
		'public/styleguide/css',
		'public/favicon.ico',
		'public/favicon.svg',
	].forEach(file => {
		t.true(exists(projectDir, file), file);
	});
	// the viewer page links the icons relative to itself, so they work below any STATIC_PATH
	const viewerPage = fs.readFileSync(path.join(projectDir, 'public', 'index.html'), 'utf8');
	t.true(viewerPage.includes('<link rel="icon" href="favicon.ico" sizes="32x32">'));
	t.true(viewerPage.includes('<link rel="icon" href="favicon.svg" type="image/svg+xml"></head>'));
	const pages = listExpectedPatternPages(projectDir);
	t.true(pages.length > 0);
	pages.forEach(page => {
		t.true(exists(projectDir, page), page);
	});

	t.regex(fs.readFileSync(path.join(projectDir, 'public', 'js', 'app.js'), 'utf8'), /"pl"/);
});



test('the prod build compiles scripts and styles for prod', async t => {
	const
		projectDir = createProjectCopy(t),
		{exitCode, output} = await build(projectDir, 'prod')
	;

	t.is(exitCode, 0, output);
	t.true(exists(projectDir, 'public/css/app.css'));
	t.regex(fs.readFileSync(path.join(projectDir, 'public', 'js', 'app.js'), 'utf8'), /"prod"/);
});



test('a pattern that fails to render fails the build, the other patterns still built', async t => {
	const
		projectDir = createProjectCopy(t),
		pages = listExpectedPatternPages(projectDir)
	;

	fs.writeFileSync(
		path.join(projectDir, 'source', '_patterns', 'atoms', 'broken.twig'),
		'{{ no_such_function() }}\n'
	);

	const {exitCode, output} = await build(projectDir, 'pl');

	t.is(exitCode, 1);
	t.regex(output, /errors logged while building/);
	t.regex(output, /no_such_function/);
	t.true(pages.length > 0);
	pages.forEach(page => {
		t.true(exists(projectDir, page), page);
	});
});



test('a broken stylesheet fails the build, the rest still built', async t => {
	const projectDir = createProjectCopy(t);
	appendTo(projectDir, 'source/styles/index.scss', '\n.broken { color: ; \n');

	const {exitCode, output} = await build(projectDir, 'pl');

	t.is(exitCode, 1, output);
	t.false(exists(projectDir, 'public/css/app.css'));
	t.true(exists(projectDir, 'public/js/app.js'));
	t.true(exists(projectDir, 'public/index.html'));
});



test('a broken script fails the build, the rest still built', async t => {
	const projectDir = createProjectCopy(t);
	appendTo(projectDir, 'source/app/index.js', '\nconst = ;\n');

	const {exitCode, output} = await build(projectDir, 'pl');

	t.is(exitCode, 1, output);
	t.false(exists(projectDir, 'public/js/app.js'));
	t.true(exists(projectDir, 'public/css/app.css'));
	t.true(exists(projectDir, 'public/index.html'));
});



test('the pl build links scripts, styles, images and fonts below STATIC_PATH', async t => {
	const
		projectDir = createProjectCopy(t),
		{exitCode, output} = await runTasks(
			projectDir,
			['--task=build', '--environment=pl', '--engine=twing'],
			{env : {STATIC_PATH : '/demo'}}
		)
	;

	t.is(exitCode, 0, output);
	t.regex(output, /static path\s+\/demo/);

	const pages = listExpectedPatternPages(projectDir).map(page => fs.readFileSync(path.join(projectDir, page), 'utf8'));
	t.true(pages.some(page => page.includes('href="/demo/css/app.css?')));
	t.true(pages.some(page => page.includes('src="/demo/js/app.js?')));
	t.false(pages.some(page => /(href|src|srcset)="\/(?!demo\/|\/)/.test(page)));

	const styles = fs.readFileSync(path.join(projectDir, 'public', 'css', 'app.css'), 'utf8');
	t.false(/url\(["']?\/(?!demo\/)/.test(styles));
});



test('the prod build bakes STATIC_PATH into styles and scripts', async t => {
	const
		projectDir = createProjectCopy(t),
		{exitCode, output} = await runTasks(
			projectDir,
			['--task=build', '--environment=prod'],
			{env : {STATIC_PATH : '/static/pattern-lab'}}
		)
	;

	t.is(exitCode, 0, output);

	const
		styles = fs.readFileSync(path.join(projectDir, 'public', 'css', 'app.css'), 'utf8'),
		scripts = fs.readFileSync(path.join(projectDir, 'public', 'js', 'app.js'), 'utf8')
	;
	t.regex(styles, /url\(["']?\/static\/pattern-lab\/fnt\//);
	t.false(/url\(["']?\/(?!static\/pattern-lab\/)/.test(styles));
	t.true(scripts.includes('/static/pattern-lab'));
});



test('without STATIC_PATH, static files stay at the root', async t => {
	const
		projectDir = createProjectCopy(t),
		{exitCode, output} = await runTasks(projectDir, ['--task=build', '--environment=prod'], {env : {STATIC_PATH : ''}})
	;

	t.is(exitCode, 0, output);
	t.regex(fs.readFileSync(path.join(projectDir, 'public', 'css', 'app.css'), 'utf8'), /url\(["']?\/fnt\//);
});



test('a STATIC_PATH that is no folder fails before building', async t => {
	const {exitCode, output} = await runTasks(
		createProjectCopy(t),
		['--task=build', '--environment=pl'],
		{env : {STATIC_PATH : 'demo/'}}
	);

	t.is(exitCode, 1);
	t.regex(output, /STATIC_PATH "demo\/" is no folder/);
});



test('the dev server refuses a STATIC_PATH', async t => {
	const {exitCode, output} = await runTasks(createProjectCopy(t), ['--task=start'], {env : {STATIC_PATH : '/demo'}});

	t.is(exitCode, 1);
	t.regex(output, /STATIC_PATH is for builds served from a subfolder/);
});



test('an unknown engine fails with its message, without a stack trace', async t => {
	const {exitCode, output} = await runTasks(createProjectCopy(t), ['--task=build', '--engine=no-such-engine']);

	t.is(exitCode, 1);
	t.regex(output, /unknown engine "no-such-engine"/);
	t.notRegex(output, /^\s+at /m);
});



test('an engine that fails to set up fails the build, naming the cause', async t => {
	const projectDir = createProjectCopy(t);
	fs.writeFileSync(
		path.join(projectDir, 'render-engines', 'twing', 'twing-extensions.cjs'),
		'throw new Error(\'probe extension failure\');\n'
	);

	const {exitCode, output} = await build(projectDir, 'pl');

	t.is(exitCode, 1);
	t.regex(output, /error.*probe extension failure/);
	t.notRegex(output, /^\s+at /m);
});



test('an unknown task fails, naming the tasks there are', async t => {
	const {exitCode, output} = await runTasks(createProjectCopy(t), ['--task=deploy']);

	t.is(exitCode, 1);
	t.regex(output, /unknown task "deploy", choose one with --task=start\|build\|render-dummy-images/);
});
