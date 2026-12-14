/*
 * ~FAVICON~
 *
 * The Pattern Lab's tab icon. source/favicon.svg is the icon, source/favicon.ico its fallback for browsers without
 * SVG favicons (older Safari among them) and for anything asking for /favicon.ico; renderFavicon() renders the one from the
 * other, so a new icon only needs a new SVG.
 *
 * Pattern Lab copies favicon.ico on its own, but its viewer page (public/index.html, from the UI kit) links no icon,
 * so a browser asks the origin's root for /favicon.ico, which misses below a STATIC_PATH. publishFavicon() adds both
 * icons and links them from that page, relative to it, so they work wherever the Pattern Lab is served from. Pattern
 * pages link them in _meta/_head.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

import {SOURCE_DIR, PUBLIC_DIR, toProjectPath} from './paths.js';



//###[ CONSTANTS ]######################################################################################################

const
	SVG_FILE_NAME = 'favicon.svg',
	ICO_FILE_NAME = 'favicon.ico',
	// what browsers and the OS pick from for tabs, bookmarks and shortcuts
	ICO_SIZES = [16, 32, 48],
	ICO_HEADER_BYTES = 6,
	ICO_ENTRY_BYTES = 16,
	// matches the links publishFavicon() writes, and any other the page may have
	ICON_LINK_PATTERN = /<link\b[^>]*\brel="icon"/,
	HEAD_END = '</head>'
;



//###[ HELPERS ]########################################################################################################

async function exists(filePath){
	try {
		await fs.access(filePath);
		return true;
	} catch {
		return false;
	}
}



// an ICO file holding PNG images, which browsers read: a header, one directory entry
// per image, then the images; 0 stands for 256 in an entry's width and height
function packIco(pngs){
	const
		header = Buffer.alloc(ICO_HEADER_BYTES),
		entries = Buffer.alloc(ICO_ENTRY_BYTES * pngs.length)
	;

	header.writeUInt16LE(0, 0);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(pngs.length, 4);

	let offset = header.length + entries.length;
	pngs.forEach(({size, data}, index) => {
		const entryStart = index * ICO_ENTRY_BYTES;

		entries.writeUInt8(size % 256, entryStart);
		entries.writeUInt8(size % 256, entryStart + 1);
		entries.writeUInt8(0, entryStart + 2);
		entries.writeUInt8(0, entryStart + 3);
		entries.writeUInt16LE(1, entryStart + 4);
		entries.writeUInt16LE(32, entryStart + 6);
		entries.writeUInt32LE(data.length, entryStart + 8);
		entries.writeUInt32LE(offset, entryStart + 12);

		offset += data.length;
	});

	return Buffer.concat([header, entries, ...pngs.map(({data}) => data)]);
}



//###[ EXPORTS ]########################################################################################################

/**
 * Renders source/favicon.ico from source/favicon.svg, at the sizes tabs, bookmarks and shortcuts use. Overwrites the
 * ICO; the same SVG renders the same bytes.
 *
 * @throws {Error} when the SVG is missing or does not render
 * @returns {Promise<{filePath : String, sizes : Number[]}>} the ICO, relative to the project root, and its sizes
 */
export async function renderFavicon(){
	const
		svgFile = path.join(SOURCE_DIR, SVG_FILE_NAME),
		icoFile = path.join(SOURCE_DIR, ICO_FILE_NAME)
	;

	if( !(await exists(svgFile)) ){
		throw new Error(`favicon | ${toProjectPath(svgFile)} is missing, it is what the ICO is rendered from`);
	}

	const svg = await fs.readFile(svgFile);

	let pngs;
	try {
		pngs = await Promise.all(ICO_SIZES.map(async size => ({
			size,
			data : await sharp(svg, {density : 300}).resize(size, size).png().toBuffer(),
		})));
	} catch(error){
		throw new Error(`favicon | rendering ${toProjectPath(svgFile)} failed\n${error.message}`);
	}

	await fs.writeFile(icoFile, packIco(pngs));

	return {
		filePath : toProjectPath(icoFile),
		sizes : ICO_SIZES,
	};
}



/**
 * Puts favicon.svg next to the favicon.ico Pattern Lab copies, and links both from the viewer page, relative to it.
 * Links only the icons source/ has, and leaves a page alone that links an icon already. Call it after every build:
 * each one writes the viewer page anew.
 *
 * @returns {Promise<Boolean>} whether the viewer page got the links
 */
export async function publishFavicon(){
	const
		svgFile = path.join(SOURCE_DIR, SVG_FILE_NAME),
		viewerFile = path.join(PUBLIC_DIR, 'index.html'),
		hasSvg = await exists(svgFile),
		hasIco = await exists(path.join(SOURCE_DIR, ICO_FILE_NAME))
	;

	if( hasSvg ){
		await fs.copyFile(svgFile, path.join(PUBLIC_DIR, SVG_FILE_NAME));
	}

	if( !(await exists(viewerFile)) ){
		return false;
	}

	const viewer = await fs.readFile(viewerFile, 'utf8');
	if( ICON_LINK_PATTERN.test(viewer) || !viewer.includes(HEAD_END) ){
		return false;
	}

	// the ICO first and sized, so browsers that read SVG take the SVG
	const links = [
		hasIco ? `<link rel="icon" href="${ICO_FILE_NAME}" sizes="32x32">` : '',
		hasSvg ? `<link rel="icon" href="${SVG_FILE_NAME}" type="image/svg+xml">` : '',
	].join('');

	if( links === '' ){
		return false;
	}

	await fs.writeFile(viewerFile, viewer.replace(HEAD_END, `${links}${HEAD_END}`));

	return true;
}
