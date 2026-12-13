<?php

// ~TWIG RENDERER~
//
// Renders one template with Twig in PHP and the project's extensions, set up as Pattern Lab's Twig engine does it
// (basalt's defaults: no autoescaping, debug on), for test/helpers.js. Reads {template, data, patterns} as JSON from
// stdin and takes the project root as its argument; patterns are named as the pattern tag and function take them,
// e.g. "atoms/heading".



$projectDir = $argv[1];

require "{$projectDir}/node_modules/@basalt/twig-renderer/vendor/autoload.php";
require "{$projectDir}/render-engines/twig/twig-extensions.php";

$input = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);

$templates = ['main' => $input['template']];
foreach( $input['patterns'] as $name => $source ){
	$templates["@{$name}.twig"] = $source;
}

$env = new \Twig\Environment(new \Twig\Loader\ArrayLoader($templates), ['autoescape' => false, 'debug' => true]);
addCustomExtension($env, ['relativeFrom' => $projectDir]);

echo $env->render('main', $input['data']);
