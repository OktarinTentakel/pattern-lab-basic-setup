/*
 * ~APP~
 */



//###[ IMPORTS ]########################################################################################################

// Polyfills come first, so every module below finds them in place. esbuild lowers new syntax for the browserslist,
// but never adds missing APIs: import exactly the core-js module for each API the oldest listed browser lacks, and
// drop the import once the browserslist moves past it. This one is an example: Promise.withResolvers() arrived in
// Chrome 119, Firefox 121 and Safari 17.4.
import '@client/core-js/stable/promise/with-resolvers';

import {Config} from 'env/config.js';
import {Context} from 'env/context';
import {PROJECT_NAME} from 'env/defines';

import {init as initMoleculeFormField} from 'molecules/forms/form-field';



//###[ PATTERN INITIALIZATION ]#########################################################################################

function initPatterns(app){
	initMoleculeFormField(app);
}



//###[ CLASS ]##########################################################################################################

class App {

	#eHtml;

	constructor(){
		Context.detectPatternlab();

		this.#eHtml = document.querySelector('html');


		// ready/loaded

		const fSetLoaded = () => {
			this.#eHtml.classList.add('is__loaded');
		};

		this.#eHtml.classList.add('is__ready');
		if( document.readyState === 'complete' ){
			fSetLoaded();
		} else {
			window.addEventListener('load', fSetLoaded, {once: true});
		}


		// touch

		const fSetTouch = () => {
			this.#eHtml.classList.add('has__touch');
		};

		if( Context.get('isTouchDevice') ){
			fSetTouch();
		}
		window.addEventListener('touchstart', fSetTouch, {once: true});


		// running in iframe

		if( Context.get('runningInIframe') ){
			this.#eHtml.classList.add('is__in-iframe');
		}


		// running in pattern lab

		if( Context.get('runningInPatternLab') ){
			this.#eHtml.classList.add('is__in-pattern-lab');
		}

		if( Context.get('runningInPatternLabList') ){
			this.#eHtml.classList.add('is__in-pattern-lab-list');
		}

		if( Context.get('runningInPatternLabDetails') ){
			this.#eHtml.classList.add('is__in-pattern-lab-details');
		}

		if( Context.get('runningInPatternLabTemplateOrPage') ){
			this.#eHtml.classList.add('is__in-pattern-lab-template-or-page');
		}

		if( !Config.get('debug') && !Config.get('explicitlyAllowConsoleLogging') ){
			// Deactivate console logging in production
			//setLogLevel('warn');
		} else {
			console.info(`###( ${PROJECT_NAME} started )###`);
			console.info('###> Environment:', C__ENVIRONMENT__);
			console.info('###> Config:');
			console.info(`${JSON.stringify(
				Array.from(Config.get().entries()).reduce(
					(obj, entry) => {
						obj[entry[0]] = entry[1];
						return obj;
					},
					{}
				)
			, null, 4)}`);
			console.info('###> Context:');
			console.info(`${JSON.stringify(
				Array.from(Context.get().entries()).reduce(
					(obj, entry) => {
						obj[entry[0]] = entry[1];
						return obj;
					},
					{}
				)
			, null, 4)}`);
		}

		this.#initPatterns();
	}



	#initPatterns(){
		const scaffolded = new Promise(resolve => {
			if( C__ENVIRONMENT__ === 'prod' ){
				resolve();
			} else {
				import('pattern-lab/pattern-scaffolding').then(() => { resolve(); });
			}
		});

		scaffolded
			.then(() => {
				initPatterns(this);
			})
			.catch(error => {
				console.error(error);
			})
		;
	}

}

new App();
