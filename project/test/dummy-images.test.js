/*
 * ~TESTS: DUMMY IMAGES~
 *
 * Rendering the missing dummy images, in a project copy whose config and images the tests change. Sizes are checked,
 * bytes are not: they depend on the fonts installed, and only the Docker image has the right one.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import test from 'ava';
import sharp from 'sharp';

import {createProjectCopy, importFromCopy} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	DUMMY_IMAGES_DIR = path.join('source', 'images', 'dummy-images'),
	// the tests' own, so a project's configs may change freely
	PROBE_CONFIG = {
		name : 'probe',
		small : {width : 100, height : 100, text : '100 x 100'},
		medium : {width : 40, height : 30, text : '40 x 30'},
		large : {width : 160, ar : '16/9', text : '160 x 90'},
	}
;



//###[ HELPERS ]########################################################################################################

// a project copy with these dummy image configs in place of the project's
function prepareCopy(t, {configs}){
	const
		projectDir = createProjectCopy(t),
		configFile = path.join(projectDir, 'patternlab-config.json'),
		config = JSON.parse(fs.readFileSync(configFile, 'utf8'))
	;

	config.additions.dummyImages.configs = configs;
	fs.writeFileSync(configFile, JSON.stringify(config));

	return projectDir;
}



async function renderInCopy(projectDir){
	const {renderMissingDummyImages} = await importFromCopy(projectDir, 'tasks/dummy-images.js');

	return renderMissingDummyImages();
}



//###[ TESTS ]##########################################################################################################

test('renders every image of a config under its name, per viewport and density, then nothing more', async t => {
	const
		projectDir = prepareCopy(t, {configs : [PROBE_CONFIG]}),
		firstResult = await renderInCopy(projectDir),
		secondResult = await renderInCopy(projectDir)
	;

	t.deepEqual(firstResult.renderedPaths, [
		`${DUMMY_IMAGES_DIR}/probe-small.png`,
		`${DUMMY_IMAGES_DIR}/probe-small@2x.png`,
		`${DUMMY_IMAGES_DIR}/probe-medium.png`,
		`${DUMMY_IMAGES_DIR}/probe-medium@2x.png`,
		`${DUMMY_IMAGES_DIR}/probe-large.png`,
		`${DUMMY_IMAGES_DIR}/probe-large@2x.png`,
	]);
	t.is(firstResult.presentCount, 0);

	t.deepEqual(secondResult.renderedPaths, []);
	t.is(secondResult.presentCount, 6);
});



test('renders exactly the missing images, sized by density, the height from an aspect ratio', async t => {
	const projectDir = prepareCopy(t, {configs : [PROBE_CONFIG]});
	await renderInCopy(projectDir);

	['probe-medium@2x.png', 'probe-large.png'].forEach(file => {
		fs.rmSync(path.join(projectDir, DUMMY_IMAGES_DIR, file));
	});

	const result = await renderInCopy(projectDir);

	t.deepEqual(result.renderedPaths, [
		`${DUMMY_IMAGES_DIR}/probe-medium@2x.png`,
		`${DUMMY_IMAGES_DIR}/probe-large.png`,
	]);
	t.is(result.presentCount, 4);

	t.like(
		await sharp(path.join(projectDir, DUMMY_IMAGES_DIR, 'probe-medium@2x.png')).metadata(),
		{format : 'png', width : 80, height : 60}
	);
	t.like(
		await sharp(path.join(projectDir, DUMMY_IMAGES_DIR, 'probe-large.png')).metadata(),
		{format : 'png', width : 160, height : 90}
	);
});



test('fails on a config without a viewport, before rendering anything', async t => {
	const projectDir = prepareCopy(t, {
		configs : [{name : 'probe', small : {width : 10, height : 10, text : 'probe'}}],
	});

	await t.throwsAsync(renderInCopy(projectDir), {message : /config "probe" has no "medium" viewport/});
	t.false(fs.existsSync(path.join(projectDir, DUMMY_IMAGES_DIR, 'probe-small.png')));
});



test('fails on a config without a name', async t => {
	const projectDir = prepareCopy(t, {configs : [{small : {width : 10, height : 10, text : 'probe'}}]});

	await t.throwsAsync(renderInCopy(projectDir), {message : /a config in patternlab-config\.json has no "name"/});
});



test('fails on an aspect ratio it cannot read', async t => {
	const
		viewport = {width : 20, ar : 'wide', text : 'probe'},
		projectDir = prepareCopy(t, {configs : [{name : 'probe', small : viewport, medium : viewport, large : viewport}]})
	;

	await t.throwsAsync(renderInCopy(projectDir), {message : /aspect ratio "wide" is no "width\/height"/});
});
