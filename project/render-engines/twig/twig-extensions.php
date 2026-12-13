<?php

use Twig\Environment;
use Twig\Extension\AbstractExtension;
use Twig\Node\EmbedNode;
use Twig\Node\Expression\ConstantExpression;
use Twig\Node\Expression\Variable\ContextVariable;
use Twig\Node\Node;
use Twig\Token;
use Twig\TokenParser\IncludeTokenParser;
use Twig\TwigFunction;



// paths.source.data in patternlab-config.json, relative to the project root; PHP never sees Pattern Lab's config
const GLOBAL_DATA_FILE = 'source/_data/data.json';



// {% pattern 'molecules/form-field' with {…} only %}…{% endpattern %}: an embed of "@molecules/form-field.twig",
// blocks overridable inside, as the Twing extension has it; Twig's own EmbedTokenParser is final, so this follows it,
// with the include parser's arguments ("ignore missing" is read, but a missing pattern always fails, as in Twing)
class PatternTokenParser extends IncludeTokenParser {

	public function parse(Token $token): Node {
		$stream = $this->parser->getStream();
		$line = $token->getLine();

		$parent = $this->parser->parseExpression();
		[$variables, $only] = $this->parseArguments();

		$parentToken = $fakeParentToken = new Token(Token::STRING_TYPE, '__parent__', $line);
		if( $parent instanceof ConstantExpression ){
			$parentToken = new Token(Token::STRING_TYPE, "@{$parent->getAttribute('value')}.twig", $line);
		} elseif( $parent instanceof ContextVariable ){
			$parentToken = new Token(Token::NAME_TYPE, $parent->getAttribute('name'), $line);
		}

		// a fake parent, so parent() works in the blocks
		$stream->injectTokens([
			new Token(Token::BLOCK_START_TYPE, '', $line),
			new Token(Token::NAME_TYPE, 'extends', $line),
			$parentToken,
			new Token(Token::BLOCK_END_TYPE, '', $line),
		]);

		$module = $this->parser->parse($stream, [$this, 'decideBlockEnd'], true);
		if( $fakeParentToken === $parentToken ){
			$module->setNode('parent', $parent);
		}

		$this->parser->embedTemplate($module);
		$stream->expect(Token::BLOCK_END_TYPE);

		return new EmbedNode(
			$module->getTemplateName(),
			$module->getAttribute('index'),
			$variables,
			$only,
			false,
			$line
		);
	}

	public function decideBlockEnd(Token $token): bool {
		return $token->test('endpattern');
	}

	public function getTag(): string {
		return 'pattern';
	}

}



class PatternExtension extends AbstractExtension {

	public function getTokenParsers(): array {
		return [new PatternTokenParser()];
	}

}



function addCustomExtension(Environment &$env, $config) {
	// activate this to enable the debug extension, to use the {{ dump() }} function
	// $env->addExtension(new Twig\Extension\DebugExtension());

	// data.json as globals, as the Twing engine has it, so patterns embedded with "only" still see e.g. BREAKPOINTS;
	// the renderer resolves relativeFrom to the project root
	$globalDataFile = ($config['relativeFrom'] ?? getcwd()).'/'.GLOBAL_DATA_FILE;
	if( is_file($globalDataFile) ){
		foreach( json_decode(file_get_contents($globalDataFile), true) ?? [] as $name => $value ){
			$env->addGlobal($name, $value);
		}
	}

	$env->addFunction(new TwigFunction('debug', function($target){
		$json = json_encode($target, JSON_PRETTY_PRINT);
		return ($json === false) ? 'debug: target not serializable' : $json;
	}));

	// the type names of the Node engines: arrays with keys are objects, integers and floats are numbers
	$env->addFunction(new TwigFunction('get_type', function($value){
		if( is_null($value) ) return 'null';
		if( is_bool($value) ) return 'boolean';
		if( is_int($value) || is_float($value) ) return 'number';
		if( is_string($value) ) return 'string';
		if( is_array($value) ) return array_is_list($value) ? 'array' : 'object';
		return 'object';
	}));

	$env->addFunction(new TwigFunction('merge', function(){
		$args = func_get_args();
		return call_user_func_array('array_replace', $args);
	}));

	$env->addFunction(new TwigFunction('style_modifier', function($context){
		if( isset($context['style_modifier']) ){
			return " {$context['style_modifier']}";
		} else {
			return '';
		}
	}, ['needs_context' => true]));

	$env->addFunction(new TwigFunction('content_image', function($imageDefinitionOrDummyImageName){
		if( is_string($imageDefinitionOrDummyImageName) ){
			return [
				'alt' => $imageDefinitionOrDummyImageName,
				'sources' => [
					'small' => "/img/dummy-images/{$imageDefinitionOrDummyImageName}-small.png",
					'small2x' => "/img/dummy-images/{$imageDefinitionOrDummyImageName}-small@2x.png",
					'medium' => "/img/dummy-images/{$imageDefinitionOrDummyImageName}-medium.png",
					'medium2x' => "/img/dummy-images/{$imageDefinitionOrDummyImageName}-medium@2x.png",
					'large' => "/img/dummy-images/{$imageDefinitionOrDummyImageName}-large.png",
					'large2x' => "/img/dummy-images/{$imageDefinitionOrDummyImageName}-large@2x.png",
				]
			];
		} else {
			return $imageDefinitionOrDummyImageName;
		}
	}));

	// a root-absolute path ("/css/app.css") below STATIC_PATH, for a build served from a subfolder; the PHP server
	// inherits the environment of the tasks; everything else as it is
	$env->addFunction(new TwigFunction('static_url', function($filePath){
		if( !is_string($filePath) || !preg_match('#^/(?!/)#', $filePath) ) return $filePath;
		return rtrim(getenv('STATIC_PATH') ?: '', '/').$filePath;
	}));

	$env->addExtension(new PatternExtension());

	$env->addFunction(new TwigFunction('pattern', function($patternName, $variables = []) use ($env){
		if( !is_array($variables) ){
			$variables = ['_default_' => $variables];
		}
		return $env->render("@{$patternName}.twig", $variables);
	}));
}
