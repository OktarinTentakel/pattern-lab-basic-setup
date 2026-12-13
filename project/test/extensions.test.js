/*
 * ~TESTS: ENGINE EXTENSIONS~
 *
 * The functions and tags of render-engines/*, with the same name, arguments and output in every engine (AGENTS.md:
 * "Engines stay in step"). Each case renders once per engine; Twing and Twig share the Twig template, Handlebars has
 * its own, and cases without one test what only Twig syntax has (hash literals, the pattern tag). Twig needs PHP and is
 * skipped without it.
 */



//###[ IMPORTS ]########################################################################################################

import test from 'ava';

import {IS_PHP_AVAILABLE, renderTwing, renderTwig, renderHandlebars} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	ENGINES = [
		{name : 'twing', syntax : 'twig', render : renderTwing, isAvailable : true},
		{name : 'twig', syntax : 'twig', render : renderTwig, isAvailable : IS_PHP_AVAILABLE},
		{name : 'handlebars', syntax : 'handlebars', render : renderHandlebars, isAvailable : true},
	],

	PATTERNS = {
		twig : {
			'atoms/heading' : '<h1>{{ text }}{{ _default_ }}</h1>',
			'atoms/box' : '<div class="{{ name }}">{{ outer }}{% block content %}default{% endblock %}</div>',
		},
		handlebars : {
			'atoms/heading' : '<h1>{{text}}{{_default_}}</h1>',
		},
	},

	CASES = [
		{
			title : 'debug writes a value as indented JSON',
			twig : '{{ debug(item) }}',
			handlebars : '{{{debug item}}}',
			data : {item : {name : 'teaser', sizes : [1, 2]}},
			expected : [
				'{',
				'    "name": "teaser",',
				'    "sizes": [',
				'        1,',
				'        2',
				'    ]',
				'}',
			].join('\n'),
		},
		{
			title : 'get_type names the types of data',
			twig : [
				'{{ get_type(nothing) }} {{ get_type(yes) }} {{ get_type(integer) }} {{ get_type(float) }}',
				'{{ get_type(text) }} {{ get_type(list) }} {{ get_type(hash) }} {{ get_type(missing) }}',
			].join(' '),
			handlebars : [
				'{{get_type nothing}} {{get_type yes}} {{get_type integer}} {{get_type float}}',
				'{{get_type text}} {{get_type list}} {{get_type hash}} {{get_type missing}}',
			].join(' '),
			data : {nothing : null, yes : true, integer : 1, float : 1.5, text : 'x', list : [1], hash : {a : 1}},
			expected : 'null boolean number number string array object null',
		},
		{
			title : 'get_type names the types of literals',
			twig : '{{ get_type({a : 1}) }} {{ get_type([1]) }} {{ get_type("x") }}',
			expected : 'object array string',
		},
		{
			title : 'merge combines data, later keys winning',
			twig : '{% set merged = merge(base, extension) %}{{ merged.a }}{{ merged.b }}{{ merged.c }}',
			handlebars : '{{#with (merge base extension)}}{{a}}{{b}}{{c}}{{/with}}',
			data : {base : {a : 1, b : 1}, extension : {b : 2, c : 3}},
			expected : '123',
		},
		{
			title : 'merge combines data with a literal',
			twig : '{% set merged = merge(base, {b : 2}) %}{{ merged.a }}{{ merged.b }}',
			data : {base : {a : 1, b : 1}},
			expected : '12',
		},
		{
			title : 'merge combines literals',
			twig : '{% set merged = merge({a : 1, b : 1}, {b : 2}) %}{{ merged.a }}{{ merged.b }}',
			expected : '12',
		},
		{
			title : 'style_modifier adds the modifier after a space',
			twig : '<p class="text{{ style_modifier() }}">',
			handlebars : '<p class="text{{style_modifier}}">',
			data : {style_modifier : 'is-large'},
			expected : '<p class="text is-large">',
		},
		{
			title : 'style_modifier adds nothing without a modifier',
			twig : '<p class="text{{ style_modifier() }}">',
			handlebars : '<p class="text{{style_modifier}}">',
			expected : '<p class="text">',
		},
		{
			title : 'content_image turns a dummy image name into its sources',
			twig : '{% set image = content_image("asset") %}{{ image.alt }} {{ image.sources.small }} '
				+ '{{ image.sources.medium2x }} {{ image.sources.large }}',
			handlebars : '{{#with (content_image "asset")}}{{alt}} {{sources.small}} {{sources.medium2x}} '
				+ '{{sources.large}}{{/with}}',
			expected : 'asset /img/dummy-images/asset-small.png /img/dummy-images/asset-medium@2x.png '
				+ '/img/dummy-images/asset-large.png',
		},
		{
			title : 'content_image passes an image definition through',
			twig : '{% set image = content_image(definition) %}{{ image.alt }} {{ image.sources.small }}',
			handlebars : '{{#with (content_image definition)}}{{alt}} {{sources.small}}{{/with}}',
			data : {definition : {alt : 'photo', sources : {small : 'photo.jpg'}}},
			expected : 'photo photo.jpg',
		},
		{
			title : 'static_url keeps paths as they are without a static path',
			twig : '{{ static_url("/css/app.css") }} {{ static_url(image) }}',
			handlebars : '{{static_url "/css/app.css"}} {{static_url image}}',
			data : {image : '/img/photo.jpg'},
			env : {STATIC_PATH : ''},
			expected : '/css/app.css /img/photo.jpg',
		},
		{
			title : 'static_url puts root-absolute paths below the static path',
			twig : '{{ static_url("/css/app.css") }} {{ static_url(image) }}',
			handlebars : '{{static_url "/css/app.css"}} {{static_url image}}',
			data : {image : '/img/photo.jpg'},
			env : {STATIC_PATH : '/demo/'},
			expected : '/demo/css/app.css /demo/img/photo.jpg',
		},
		{
			title : 'static_url leaves relative, protocol-relative and full URLs alone',
			twig : [
				'{{ static_url("img/a.jpg") }}',
				'{{ static_url("//cdn.test/b.jpg") }}',
				'{{ static_url("https://c.test/c.jpg") }}',
			].join(' '),
			handlebars : [
				'{{static_url "img/a.jpg"}}',
				'{{static_url "//cdn.test/b.jpg"}}',
				'{{static_url "https://c.test/c.jpg"}}',
			].join(' '),
			env : {STATIC_PATH : '/demo'},
			expected : 'img/a.jpg //cdn.test/b.jpg https://c.test/c.jpg',
		},
		{
			title : 'pattern renders a pattern with variables',
			twig : '{{ pattern("atoms/heading", heading) }}',
			handlebars : '{{pattern "atoms/heading" heading}}',
			data : {heading : {text : 'Hello'}},
			expected : '<h1>Hello</h1>',
		},
		{
			title : 'pattern passes a plain value as _default_',
			twig : '{{ pattern("atoms/heading", "Hello") }}',
			handlebars : '{{pattern "atoms/heading" "Hello"}}',
			expected : '<h1>Hello</h1>',
		},
		{
			title : 'the pattern tag embeds a pattern, its blocks overridable',
			twig : '{% pattern "atoms/box" with {name : "box"} %}{% block content %}inner{% endblock %}{% endpattern %}',
			expected : '<div class="box">inner</div>',
		},
		{
			title : 'the pattern tag keeps a block it does not override',
			twig : '{% pattern "atoms/box" with {name : "box"} %}{% endpattern %}',
			expected : '<div class="box">default</div>',
		},
		{
			title : 'the pattern tag shares the outer variables, unless only',
			twig : [
				'{% set outer = "outer " %}',
				'{% pattern "atoms/box" with {name : "a"} %}{% endpattern %}',
				'{% pattern "atoms/box" with {name : "b"} only %}{% endpattern %}',
			].join(''),
			expected : '<div class="a">outer default</div><div class="b">default</div>',
		},
	]
;



//###[ TESTS ]##########################################################################################################

ENGINES.forEach(engine => {
	CASES
		.filter(testCase => testCase[engine.syntax] !== undefined)
		.forEach(testCase => {
			// the engines read the environment while rendering, so cases that set it run one after another
			const fTest = !engine.isAvailable
				? test.skip
				: ((testCase.env !== undefined) ? test.serial : test)
			;

			fTest(`${engine.name}: ${testCase.title}`, async t => {
				const environmentBefore = {...process.env};
				Object.assign(process.env, testCase.env ?? {});

				try {
					const output = await engine.render(
						testCase[engine.syntax],
						testCase.data ?? {},
						PATTERNS[engine.syntax]
					);

					t.is(output, testCase.expected);
				} finally {
					Object.keys(testCase.env ?? {}).forEach(name => {
						if( name in environmentBefore ){
							process.env[name] = environmentBefore[name];
						} else {
							delete process.env[name];
						}
					});
				}
			});
		})
	;
});



test('handlebars: pattern names a missing pattern', async t => {
	await t.throwsAsync(renderHandlebars('{{pattern "atoms/missing"}}'), {message : /no pattern "atoms\/missing"/});
});
