//###[ IMPORTS ]########################################################################################################

import {PROJECT_NAMESPACE} from 'env/defines';
import {AbstractEnvSingleton}  from 'env/abstract-env-singleton';



//###[ CLASS ]##########################################################################################################

class ConfigSingleton extends AbstractEnvSingleton {

	constructor(){
		super('Config');

		super.initData(
			{
				debug : false,
				explicitlyAllowConsoleLogging : false,
				staticBase : '/',
			},
			globalThis[`__${PROJECT_NAMESPACE.toUpperCase()}__CONFIG`]
		);
	}

}

export const Config = new ConfigSingleton();
