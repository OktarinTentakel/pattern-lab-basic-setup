/*
 * ~TWIG ENGINE~
 *
 * Pattern Lab's Twig engine (@pattern-lab/engine-twig-php), taught the project's pattern tag and function, so the
 * lineage ("used in", "uses") lists patterns linked through `{% pattern 'molecules/form-field' %}` and
 * `{{ pattern('atoms/text-input') }}`, as Twing's does. Rendering stays the package's; the tag and function
 * themselves live in twig-extensions.php.
 *
 * The package's own lookup cannot place a pattern in a subfolder of its group (it drops the group from the path), so
 * names in a pattern group are resolved here, the way twing/twing-engine.cjs does it; all others go to the package.
 */



//###[ IMPORTS ]########################################################################################################

const
	fs = require('node:fs'),
	path = require('node:path'),
	engine = require('@pattern-lab/engine-twig-php')
;



//###[ CONSTANTS ]######################################################################################################

// the package's own expression, plus "pattern", as in twing/twing-engine.cjs
const FIND_PARTIALS_RE = /{[%{]\s*.*?(?:extends|include|embed|from|import|use|pattern)\(?\s*['"](.+?)['"][\s\S]*?\)?\s*[%}]}/g;



//###[ DATA ]###########################################################################################################

// the absolute patterns folder, set from Pattern Lab's config in usePatternLabConfig()
let patternsDir = null;



//###[ HELPERS ]########################################################################################################

// "molecules/form-field", as the pattern tag and function take it, to the namespaced file the engine resolves
function toNamespacedName(partial){
	if( partial.startsWith('@') || !partial.includes('/') || partial.endsWith('.twig') ) return partial;

	return `@${partial}.twig`;
}



function findFile(dir, fileName){
	for( const entry of fs.readdirSync(dir, {withFileTypes : true}) ){
		const entryPath = path.join(dir, entry.name);

		if( entry.isDirectory() ){
			const file = findFile(entryPath, fileName);
			if( file !== null ) return file;
		} else if( entry.name === fileName ){
			return entryPath;
		}
	}

	return null;
}



//###[ ENGINE ]#########################################################################################################

const
	usePackagePatternLabConfig = engine.usePatternLabConfig,
	findPackagePartial = engine.findPartial
;

engine.findPartialsRE = FIND_PARTIALS_RE;

engine.usePatternLabConfig = function(config){
	patternsDir = path.resolve(config.paths.source.patterns);

	return usePackagePatternLabConfig.call(this, config);
};

// "@atoms/input-label.twig" to "atoms/forms/input-label.twig", the path Pattern Lab knows the pattern by
engine.findPartial = function(partialString){
	const
		partial = toNamespacedName(partialString.replace(FIND_PARTIALS_RE, '$1')),
		[, group, name] = partial.match(/^@([^/]+)\/(.+)$/) ?? [],
		groupDir = (group !== undefined) ? path.join(patternsDir, group) : null
	;

	if( (groupDir !== null) && fs.existsSync(groupDir) ){
		const file = findFile(groupDir, path.basename(name));
		if( file !== null ) return path.relative(patternsDir, file).split(path.sep).join('/');
	}

	return findPackagePartial.call(this, partialString);
};

module.exports = engine;
