/*
 * ~TESTS: PATHS~
 *
 * The project's folders from patternlab-config.json, and paths as the tasks print them.
 */



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';
import {fileURLToPath} from 'node:url';

import test from 'ava';

import {ROOT_DIR, SOURCE_DIR, PATTERNS_DIR, PUBLIC_DIR, toProjectPath} from '../tasks/paths.js';



//###[ TESTS ]##########################################################################################################

test('the root is the project folder, the one holding tasks.js', t => {
	t.is(ROOT_DIR, path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
});



test('folders resolve against the root, as the config names them', t => {
	t.is(SOURCE_DIR, path.join(ROOT_DIR, 'source'));
	t.is(PATTERNS_DIR, path.join(ROOT_DIR, 'source', '_patterns'));
	t.is(PUBLIC_DIR, path.join(ROOT_DIR, 'public'));
});



test('project paths are relative to the root, with forward slashes', t => {
	t.is(toProjectPath(path.join(PUBLIC_DIR, 'css', 'app.css')), 'public/css/app.css');
	t.is(toProjectPath(ROOT_DIR), '');
});
