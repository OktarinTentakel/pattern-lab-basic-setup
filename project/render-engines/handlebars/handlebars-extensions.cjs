/*
 * ~HANDLEBARS EXTENSIONS~
 *
 * The project's helpers for Handlebars, under the same names and with the same results as the Twig extensions, so
 * patterns move between the engines. Helpers that return values (content_image, merge) are meant for subexpressions:
 * `{{#with (content_image 'asset')}}…{{/with}}`.
 *
 * Twig's `{% pattern %}` tag has no helper here: Handlebars' partial blocks do the same, `{{#> atoms-heading}}`.
 */



//###[ HELPERS ]########################################################################################################

// Handlebars passes its options object as the last argument to every helper
function stripOptions(args){
	return args.slice(0, -1);
}



// a root-absolute path ("/css/app.css") below STATIC_PATH, as the Twig engines do it; everything else as it is
function toStaticUrl(filePath){
	if( (typeof filePath !== 'string') || !/^\/(?!\/)/.test(filePath) ) return filePath;

	const staticPath = `${process.env.STATIC_PATH ?? ''}`.replace(/\/+$/, '');

	return `${staticPath}${filePath}`;
}



// "atoms/text/heading" as the partial Pattern Lab registers, "atoms-heading", as the Twig engine maps names
function toPartialName(patternName){
	const nameParts = `${patternName}`.replace(/^@/, '').split('/');

	return (nameParts.length > 1) ? `${nameParts[0]}-${nameParts[nameParts.length - 1]}` : nameParts[0];
}



//###[ EXTENSIONS ]#####################################################################################################

module.exports = function(handlebars){
	handlebars.registerHelper('debug', function(target){
		try {
			return JSON.stringify(target, null, 4);
		} catch(ex){
			return 'debug: target not serializable';
		}
	});

	// a missing value is null, as the Twig engines see it
	handlebars.registerHelper('get_type', function(value){
		if( [null, undefined].includes(value) ) return 'null';
		return Object.prototype.toString.call(value).slice(8, -1).toLowerCase();
	});

	handlebars.registerHelper('merge', function(...args){
		return Object.assign({}, ...stripOptions(args).filter(extension => typeof extension === 'object'));
	});

	handlebars.registerHelper('style_modifier', function(){
		const styleModifier = this.style_modifier;

		return !!styleModifier ? ` ${styleModifier}` : '';
	});

	handlebars.registerHelper('content_image', function(imageDefinitionOrDummyImageName){
		if( typeof imageDefinitionOrDummyImageName === 'string' ){
			return {
				alt : imageDefinitionOrDummyImageName,
				sources : {
					small : `/img/dummy-images/${imageDefinitionOrDummyImageName}-small.png`,
					small2x : `/img/dummy-images/${imageDefinitionOrDummyImageName}-small@2x.png`,
					medium : `/img/dummy-images/${imageDefinitionOrDummyImageName}-medium.png`,
					medium2x : `/img/dummy-images/${imageDefinitionOrDummyImageName}-medium@2x.png`,
					large : `/img/dummy-images/${imageDefinitionOrDummyImageName}-large.png`,
					large2x : `/img/dummy-images/${imageDefinitionOrDummyImageName}-large@2x.png`,
				},
			};
		} else {
			return imageDefinitionOrDummyImageName;
		}
	});

	handlebars.registerHelper('static_url', function(filePath){
		return toStaticUrl(filePath);
	});

	handlebars.registerHelper('pattern', function(patternName, ...args){
		const partialName = toPartialName(patternName);

		let [variables = {}] = stripOptions(args);
		if( typeof variables !== 'object' ){
			variables = {_default_ : variables};
		}

		let partial = handlebars.partials[partialName];
		if( partial === undefined ){
			throw new Error(`pattern: no pattern "${patternName}" (partial "${partialName}")`);
		}
		if( typeof partial === 'string' ){
			partial = handlebars.compile(partial);
		}

		return new handlebars.SafeString(partial(variables));
	});

	handlebars.registerHelper('to_string', function(name){
		return `${name}`;
	});

	handlebars.registerHelper('assign', function(name, value){
		if( value ){
			this[`${name}`] = value;
		}
	});

	handlebars.registerHelper('range', function(from, to){
		let res = [];

		for(let i = parseInt(from, 10); i <= parseInt(to, 10); i++){
			res.push(i);
		}

		return res;
	});

	return handlebars;
};
