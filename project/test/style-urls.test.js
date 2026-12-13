/*
 * ~TESTS: STYLE URLS~
 *
 * The Sass helpers in source/styles/mixins/urls.scss, compiled straight through Sass with the defines configured as
 * the style task configures them.
 */



//###[ IMPORTS ]########################################################################################################

import path from 'node:path';

import test from 'ava';
import * as sass from 'sass-embedded';

import {ROOT_DIR} from '../tasks/paths.js';



//###[ HELPERS ]########################################################################################################

async function compileWithUrls(staticPath, rules){
	const result = await sass.compileStringAsync(
		[
			`@use 'env/defines' with ($C__STATIC_PATH__: '${staticPath}');`,
			'@use \'mixins/urls\';',
			`probe { ${rules} }`,
		].join('\n'),
		{
			loadPaths : [path.join(ROOT_DIR, 'source', 'styles')],
			style : 'compressed',
		}
	);

	return result.css;
}



//###[ TESTS ]##########################################################################################################

// interpolated in a quoted url(), as stylesheets call it
test('static-url keeps paths as they are without a static path', async t => {
	t.is(
		await compileWithUrls('', 'a: url(\'#{urls.static-url(\'/fnt/a.woff2\')}\')'),
		'probe{a:url("/fnt/a.woff2")}'
	);
});



test('static-url puts root-absolute paths below the static path', async t => {
	t.is(
		await compileWithUrls('/demo', 'a: url(\'#{urls.static-url(\'/fnt/a.woff2\')}\')'),
		'probe{a:url("/demo/fnt/a.woff2")}'
	);
});



test('static-url leaves relative, protocol-relative and full URLs alone', async t => {
	t.is(
		await compileWithUrls('/demo', [
			'a: url(\'#{urls.static-url(\'img/a.jpg\')}\');',
			'b: url(\'#{urls.static-url(\'//cdn.test/b.jpg\')}\');',
			'c: url(\'#{urls.static-url(\'https://c.test/c.jpg\')}\');',
		].join(' ')),
		'probe{a:url("img/a.jpg");b:url("//cdn.test/b.jpg");c:url("https://c.test/c.jpg")}'
	);
});



test('static-url fails on anything but a string', async t => {
	await t.throwsAsync(compileWithUrls('', 'a: urls.static-url(12)'), {message : /urls:static-url \|.*got "12"/});
});
