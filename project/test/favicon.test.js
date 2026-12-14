/*
 * ~TESTS: FAVICON~
 *
 * Rendering the ICO from the SVG, and putting both into the build, in a project copy whose source and public folders
 * the tests change.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import test from 'ava';
import sharp from 'sharp';

import {createProjectCopy, importFromCopy} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	VIEWER_PAGE = '<!doctype html><html><head><title>Pattern Lab</title></head><body></body></html>',
	ICON_LINKS = '<link rel="icon" href="favicon.ico" sizes="32x32">'
		+ '<link rel="icon" href="favicon.svg" type="image/svg+xml">'
;



//###[ HELPERS ]########################################################################################################

// a project copy with a viewer page in public/, as a build leaves it before the icons come in
function prepareCopy(t, {viewerPage=VIEWER_PAGE}={}){
	const projectDir = createProjectCopy(t);

	fs.mkdirSync(path.join(projectDir, 'public'), {recursive : true});
	fs.writeFileSync(path.join(projectDir, 'public', 'index.html'), viewerPage);

	return projectDir;
}



function readViewerPage(projectDir){
	return fs.readFileSync(path.join(projectDir, 'public', 'index.html'), 'utf8');
}



// the images an ICO holds, by its directory: width and height (0 for 256), and where each image starts
function readIcoImages(ico){
	return Array.from({length : ico.readUInt16LE(4)}, (_, index) => {
		const
			entryStart = 6 + (index * 16),
			imageStart = ico.readUInt32LE(entryStart + 12)
		;

		return ico.subarray(imageStart, imageStart + ico.readUInt32LE(entryStart + 8));
	});
}



//###[ TESTS ]##########################################################################################################

test('renders the ICO from the SVG, one PNG per size, the same bytes on every run', async t => {
	const projectDir = createProjectCopy(t);
	fs.rmSync(path.join(projectDir, 'source', 'favicon.ico'));

	const
		{renderFavicon} = await importFromCopy(projectDir, 'tasks/favicon.js'),
		result = await renderFavicon(),
		ico = fs.readFileSync(path.join(projectDir, 'source', 'favicon.ico'))
	;

	t.deepEqual(result, {filePath : 'source/favicon.ico', sizes : [16, 32, 48]});
	t.is(ico.readUInt16LE(2), 1);

	const metadata = await Promise.all(readIcoImages(ico).map(image => sharp(image).metadata()));
	t.deepEqual(metadata.map(({format, width, height}) => ({format, width, height})), [
		{format : 'png', width : 16, height : 16},
		{format : 'png', width : 32, height : 32},
		{format : 'png', width : 48, height : 48},
	]);

	await renderFavicon();
	t.true(ico.equals(fs.readFileSync(path.join(projectDir, 'source', 'favicon.ico'))));
});



test('rendering fails without the SVG, and leaves the ICO alone', async t => {
	const projectDir = createProjectCopy(t);
	fs.rmSync(path.join(projectDir, 'source', 'favicon.svg'));
	const icoBefore = fs.readFileSync(path.join(projectDir, 'source', 'favicon.ico'));

	const {renderFavicon} = await importFromCopy(projectDir, 'tasks/favicon.js');

	await t.throwsAsync(renderFavicon(), {message : /source\/favicon\.svg is missing/});
	t.true(icoBefore.equals(fs.readFileSync(path.join(projectDir, 'source', 'favicon.ico'))));
});



test('publishing copies the SVG and links both icons from the viewer page, once', async t => {
	const projectDir = prepareCopy(t);

	const {publishFavicon} = await importFromCopy(projectDir, 'tasks/favicon.js');

	t.true(await publishFavicon());
	t.false(await publishFavicon());

	t.is(readViewerPage(projectDir), VIEWER_PAGE.replace('</head>', `${ICON_LINKS}</head>`));
	t.true(
		fs.readFileSync(path.join(projectDir, 'source', 'favicon.svg'))
			.equals(fs.readFileSync(path.join(projectDir, 'public', 'favicon.svg')))
	);
});



test('publishing links only the icons the source has', async t => {
	const projectDir = prepareCopy(t);
	fs.rmSync(path.join(projectDir, 'source', 'favicon.svg'));

	const {publishFavicon} = await importFromCopy(projectDir, 'tasks/favicon.js');

	t.true(await publishFavicon());

	t.is(
		readViewerPage(projectDir),
		VIEWER_PAGE.replace('</head>', '<link rel="icon" href="favicon.ico" sizes="32x32"></head>')
	);
	t.false(fs.existsSync(path.join(projectDir, 'public', 'favicon.svg')));
});



test('publishing leaves a viewer page alone that links an icon already', async t => {
	const
		viewerPage = VIEWER_PAGE.replace('</head>', '<link rel="icon" href="own.png"></head>'),
		projectDir = prepareCopy(t, {viewerPage})
	;

	const {publishFavicon} = await importFromCopy(projectDir, 'tasks/favicon.js');

	t.false(await publishFavicon());
	t.is(readViewerPage(projectDir), viewerPage);
});
