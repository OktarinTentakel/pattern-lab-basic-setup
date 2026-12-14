/*
 * ~TESTS: PATTERN LAB~
 *
 * Builds with tasks/pattern-lab.js beyond what the complete builds cover: incremental ones. Pattern Lab writes below
 * the working directory, so the builds run in a child process inside a project copy, never in this process.
 */



//###[ IMPORTS ]########################################################################################################

import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import test from 'ava';

import {createProjectCopy} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

// an atom and a molecule using it, written into the copy, so the test depends on no demo pattern
const PROBE_PATTERNS = {
	'atoms/probe/probe-atom.twig' : '<b class="probe-atom">{{ text }}</b>\n',
	'atoms/probe/probe-atom.json' : '{"text" : "atom"}\n',
	'molecules/probe/probe-molecule.twig' : '<div>{{ pattern(\'atoms/probe-atom\', {text : \'in molecule\'}) }}</div>\n',
};

// a full build, a change to the atom, an incremental build; prints which pages the second build wrote
const BUILD_SCRIPT = `
	import fs from 'node:fs';
	import path from 'node:path';

	import {loadEngine} from './tasks/engine.js';
	import {createPatternLab, renderPatternLab, clearBuildOutput} from './tasks/pattern-lab.js';
	import {PATTERNS_DIR, PUBLIC_DIR} from './tasks/paths.js';

	// one folder per pattern and variant, beside the folders of the "view all" pages, which have no markup-only file
	const
		pagesDir = path.join(PUBLIC_DIR, 'patterns'),
		fMarkupFile = name => path.join(pagesDir, name, name + '.markup-only.html'),
		fListPages = () => fs.readdirSync(pagesDir).filter(name => fs.existsSync(fMarkupFile(name)))
	;

	await clearBuildOutput();
	const patternLab = await createPatternLab(loadEngine('twing'));
	await renderPatternLab(patternLab);

	// file times can be coarse, so the change comes clearly after the first build
	await new Promise(resolve => setTimeout(resolve, 50));
	const changedAt = Date.now();
	fs.appendFileSync(path.join(PATTERNS_DIR, 'atoms', 'probe', 'probe-atom.twig'), '<i>changed</i>\\n');
	await renderPatternLab(patternLab, {isIncremental : true});

	const written = fListPages().filter(name => fs.statSync(fMarkupFile(name)).mtimeMs >= changedAt);
	console.log(JSON.stringify({pages : fListPages(), written}));
`;



//###[ HELPERS ]########################################################################################################

function runScript(projectDir, script){
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, ['--input-type=module', '--eval', script], {
			cwd : projectDir,
			env : {...process.env, NO_UPDATE_NOTIFIER : 'true'},
		});

		let stdout = '', stderr = '';
		child.stdout.on('data', chunk => {
			stdout += chunk;
		});
		child.stderr.on('data', chunk => {
			stderr += chunk;
		});

		child.on('error', reject);
		child.on('close', exitCode => {
			resolve({exitCode, stdout, stderr});
		});
	});
}



//###[ TESTS ]##########################################################################################################

test('an incremental build renders a changed pattern and the patterns using it, nothing else', async t => {
	const projectDir = createProjectCopy(t);
	Object.entries(PROBE_PATTERNS).forEach(([file, source]) => {
		const filePath = path.join(projectDir, 'source', '_patterns', file);
		fs.mkdirSync(path.dirname(filePath), {recursive : true});
		fs.writeFileSync(filePath, source);
	});

	const {exitCode, stdout, stderr} = await runScript(projectDir, BUILD_SCRIPT);
	t.is(exitCode, 0, stderr);

	// the last line, since Pattern Lab's own log may come before it
	const {pages, written} = JSON.parse(stdout.trim().split('\n').at(-1));
	t.true(pages.length > 2);
	t.deepEqual(written.sort(), ['atoms-probe-probe-atom', 'molecules-probe-probe-molecule']);

	const moleculePage = path.join(
		projectDir, 'public', 'patterns', 'molecules-probe-probe-molecule', 'molecules-probe-probe-molecule.markup-only.html'
	);
	t.regex(fs.readFileSync(moleculePage, 'utf8'), /<i>changed<\/i>/);
});
