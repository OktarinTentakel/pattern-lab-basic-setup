/*
 * ~AVA CONFIG~
 *
 * Every `*.test.js` in test/ is a test file, everything else there is support code. The timeout covers the build
 * tests, which run complete builds in a copy of the project.
 */



export default {
	files : ['test/**/*.test.js'],
	verbose : true,
	timeout : '3m',
};
