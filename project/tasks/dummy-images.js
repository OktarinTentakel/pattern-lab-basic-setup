/*
 * ~DUMMY IMAGES~
 *
 * Renders the placeholder images the patterns show until real ones exist, as configured under
 * `additions.dummyImages` in patternlab-config.json: per config one image per viewport (small, medium, large), each
 * at 1x and 2x, a flat background with its size written on it. They land in source/images/dummy-images/ as
 * `<name>-<viewport>[@2x].<extension>`, the names the engines' content_image helpers expect.
 *
 * Drawn as SVG and rendered by sharp, with Open Sans Light from the Docker image. Existing files are kept, delete one
 * to render it again; the same config renders the same bytes.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

import {IMAGES_DIR, toProjectPath} from './paths.js';

import patternLabConfig from '../patternlab-config.json' with {type : 'json'};



//###[ CONSTANTS ]######################################################################################################

const
	DUMMY_IMAGES_DIR = path.join(IMAGES_DIR, 'dummy-images'),
	VIEWPORTS = ['small', 'medium', 'large'],
	DENSITIES = [
		{factor : 1, suffix : ''},
		{factor : 2, suffix : '@2x'},
	],
	FONT_FAMILY = 'Open Sans',
	FONT_WEIGHT = 300,
	// lets the text take about three quarters of the width; capped by the height, kept legible on tiny images
	FONT_SIZE_PER_WIDTH_PER_CHARACTER = 1.7,
	MAX_FONT_SIZE_PER_HEIGHT = 0.5,
	MIN_FONT_SIZE = 5,
	// flat colors and text need no more, and keep the files small
	PALETTE_COLORS = 16
;



//###[ HELPERS ]########################################################################################################

// "16/9" or "16:9" to the factor from width to height, 0.5625
function parseHeightPerWidth(aspectRatio){
	const [width, height] = `${aspectRatio}`.split(/[/:]/).map(value => parseFloat(value));
	if( !(width > 0) || !(height > 0) ){
		throw new Error(`dummy-images | aspect ratio "${aspectRatio}" is no "width/height" or "width:height"`);
	}

	return height / width;
}



function defineDummyImages(config){
	const
		{extension, colors} = patternLabConfig.additions.dummyImages,
		dummyImages = []
	;

	if( `${config.name ?? ''}`.trim() === '' ){
		throw new Error('dummy-images | a config in patternlab-config.json has no "name"');
	}

	VIEWPORTS.forEach(viewport => {
		const viewportConfig = config[viewport];
		if( !viewportConfig ){
			throw new Error(`dummy-images | config "${config.name}" has no "${viewport}" viewport`);
		}

		const baseHeight = viewportConfig.height
			?? Math.round(viewportConfig.width * parseHeightPerWidth(viewportConfig.ar))
		;

		DENSITIES.forEach(density => {
			const fileName = `${config.name}-${viewport}${density.suffix}.${extension}`;

			dummyImages.push({
				fileName,
				filePath : path.join(DUMMY_IMAGES_DIR, fileName),
				width : viewportConfig.width * density.factor,
				height : baseHeight * density.factor,
				text : `${viewportConfig.text} - @${density.factor}x`,
				background : colors.background[viewport],
				foreground : colors.foreground[viewport],
			});
		});
	});

	return dummyImages;
}



function escapeXml(text){
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
	;
}



function drawDummyImage(dummyImage){
	const fontSize = Math.round(Math.max(
		Math.min(
			dummyImage.width / dummyImage.text.length * FONT_SIZE_PER_WIDTH_PER_CHARACTER,
			dummyImage.height * MAX_FONT_SIZE_PER_HEIGHT
		),
		MIN_FONT_SIZE
	));

	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${dummyImage.width}" height="${dummyImage.height}">`,
		`<rect width="100%" height="100%" fill="#${dummyImage.background}"/>`,
		'<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central"',
		` font-family="${FONT_FAMILY}" font-weight="${FONT_WEIGHT}" font-size="${fontSize}"`,
		` fill="#${dummyImage.foreground}">${escapeXml(dummyImage.text)}</text>`,
		'</svg>',
	].join('');
}



//###[ EXPORTS ]########################################################################################################

/**
 * Renders every configured dummy image that does not exist yet.
 *
 * @throws {Error} for an incomplete config, before anything is rendered, or when rendering fails, naming the image
 * @returns {Promise<{renderedPaths : String[], presentCount : Number}>} the rendered files, relative to the project
 * root, and how many were there already
 */
export async function renderMissingDummyImages(){
	const
		dummyImages = patternLabConfig.additions.dummyImages.configs.flatMap(config => defineDummyImages(config)),
		missingDummyImages = dummyImages.filter(dummyImage => !fs.existsSync(dummyImage.filePath))
	;

	fs.mkdirSync(DUMMY_IMAGES_DIR, {recursive : true});

	for( const dummyImage of missingDummyImages ){
		try {
			await sharp(Buffer.from(drawDummyImage(dummyImage)))
				.png({palette : true, colors : PALETTE_COLORS})
				.toFile(dummyImage.filePath)
			;
		} catch(error){
			// a half-written file would count as present on the next run
			fs.rmSync(dummyImage.filePath, {force : true});
			throw new Error(`dummy-images | rendering ${dummyImage.fileName} failed\n${error.message}`);
		}
	}

	return {
		renderedPaths : missingDummyImages.map(dummyImage => toProjectPath(dummyImage.filePath)),
		presentCount : dummyImages.length - missingDummyImages.length,
	};
}
