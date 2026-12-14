/*
 * ~TESTS: NEW PATTERN LAB~
 *
 * The wizard behind `make setup-new-pattern-lab`, in copies of the repository: what it reads, asks and changes, and
 * that the project still builds afterwards. Its questions run against a scripted prompter, the prompts themselves
 * against streams.
 */



//###[ IMPORTS ]########################################################################################################

import fs from 'node:fs';
import path from 'node:path';
import {PassThrough} from 'node:stream';

import test from 'ava';

import {createPrompter} from '../tasks/prompt.js';
import {IS_REPOSITORY_AVAILABLE, isInRepository, createRepositoryCopy, importFromCopy, runTasks} from './helpers.js';



//###[ CONSTANTS ]######################################################################################################

const
	GIT_CRYPT_HEADER = '\0GITCRYPT\0',
	RENAME = {
		name : 'Probe Patterns',
		slug : 'probe-patterns',
		namespace : 'probe_patterns',
		description : 'a probe',
		author : 'Probe Author',
		license : 'MIT',
		devDomain : 'probe-patterns.local-development.com',
	}
;

// a project that took the handoff frame or the Pages workflow out skips their tests
const
	fTest = IS_REPOSITORY_AVAILABLE ? test : test.skip,
	fTestWithHandoffFrame = isInRepository('.githooks') ? test : test.skip,
	fTestWithPagesWorkflow = isInRepository(path.join('.github', 'workflows', 'pages.yml')) ? test : test.skip
;



//###[ HELPERS ]########################################################################################################

async function prepareCopy(t, {handoff='encrypted'}={}){
	const {repositoryDir, projectDir} = createRepositoryCopy(t);

	const handoffPath = path.join(repositoryDir, 'HANDOFF.md');
	if( handoff === 'encrypted' ){
		fs.writeFileSync(handoffPath, `${GIT_CRYPT_HEADER}probe`);
	} else if( handoff === 'plain' ){
		fs.writeFileSync(handoffPath, 'Handoff\n');
	} else {
		fs.rmSync(handoffPath, {force : true});
	}

	return {
		repositoryDir,
		projectDir,
		wizard : await importFromCopy(projectDir, 'tasks/new-pattern-lab.js'),
		fRead : relativePath => fs.readFileSync(path.join(repositoryDir, relativePath), 'utf8'),
		fExists : relativePath => fs.existsSync(path.join(repositoryDir, relativePath)),
	};
}



// answers in order; an answer of undefined takes the default, as Enter does
function createScriptedPrompter(answers){
	const questions = [];

	return {
		questions,
		async ask(question, {defaultValue='', validate=() => null}={}){
			questions.push(question);
			const answer = answers.shift() ?? defaultValue;
			const problem = validate(answer);
			if( problem ) throw new Error(`scripted answer "${answer}" refused: ${problem}`);
			return answer;
		},
		async confirm(question, {defaultValue=true}={}){
			questions.push(question);
			return answers.shift() ?? defaultValue;
		},
	};
}



// A terminal typing each answer once its question is asked: readline drops a line that arrives with no question open.
function createTypist(answers){
	const input = new PassThrough(), output = new PassThrough();
	let written = '';

	output.on('data', chunk => {
		written += chunk;
		if( /[:\]] $/.test(`${chunk}`) && (answers.length > 0) ){
			input.write(`${answers.shift()}\n`);
		}
	});

	return {input, output, fWritten : () => written};
}



//###[ PROMPTS ]########################################################################################################

test('ask takes the default on Enter and asks again while the answer is refused', async t => {
	const typist = createTypist(['', 'Not Valid', 'valid']);
	const prompter = createPrompter(typist);
	t.teardown(() => prompter.close());

	t.is(await prompter.ask('Name', {defaultValue : 'probe'}), 'probe');
	t.is(await prompter.ask('Slug', {validate : value => /^[a-z]+$/.test(value) ? null : 'letters only'}), 'valid');
	t.regex(typist.fWritten(), /letters only/);
});



test('confirm reads yes and no, and takes the default on Enter', async t => {
	const prompter = createPrompter(createTypist(['y', 'no', '']));
	t.teardown(() => prompter.close());

	t.true(await prompter.confirm('Sure?', {defaultValue : false}));
	t.false(await prompter.confirm('Sure?', {defaultValue : true}));
	t.false(await prompter.confirm('Sure?', {defaultValue : false}));
});



//###[ READING AND ASKING ]#############################################################################################

fTest('reads the current setup from the files', async t => {
	const {wizard, repositoryDir, fRead, fExists} = await prepareCopy(t);
	const setup = wizard.readSetup(repositoryDir);

	t.is(setup.slug, JSON.parse(fRead('project/package.json')).name);
	t.true(fRead('project/source/app/env/defines.js').includes(`PROJECT_NAMESPACE = '${setup.namespace}'`));
	t.true(fRead('compose.yml').includes(`- DEVDOMAIN=${setup.devDomain}`));
	t.is(setup.handoff, 'encrypted');
	t.is(setup.hasHandoffFrame, fExists('.githooks'));
	t.is(setup.hasPagesWorkflow, fExists('.github/workflows/pages.yml'));
	t.true(setup.demoPaths.every(demoPath => demoPath.startsWith(path.join('project', 'source', '_patterns'))));
});



fTest('tells a readable handoff from the template\'s encrypted one', async t => {
	const {wizard, repositoryDir} = await prepareCopy(t, {handoff : 'plain'});

	t.is(wizard.readSetup(repositoryDir).handoff, 'plain');
});



fTest('finds the repository root through REPOSITORY_DIR', async t => {
	const {wizard, repositoryDir} = await prepareCopy(t);
	const before = process.env.REPOSITORY_DIR;
	process.env.REPOSITORY_DIR = repositoryDir;
	t.teardown(() => {
		if( before === undefined ){
			delete process.env.REPOSITORY_DIR;
		} else {
			process.env.REPOSITORY_DIR = before;
		}
	});

	t.is(wizard.findRepositoryDir(), repositoryDir);
});



fTest('changes nothing when every answer is the default', async t => {
	const {wizard, repositoryDir} = await prepareCopy(t, {handoff : 'none'});
	const setup = wizard.readSetup(repositoryDir);

	t.is(await wizard.askForPlan(setup, createScriptedPrompter([])), null);
});



fTest('plans what was answered, offering the namespace and domain of a new name', async t => {
	const {wizard, repositoryDir} = await prepareCopy(t);
	// every question asked, whatever the project took out already
	const setup = {
		...wizard.readSetup(repositoryDir),
		hasHandoffFrame : true,
		hasPagesWorkflow : true,
		demoPaths : ['probe'],
	};

	const plan = await wizard.askForPlan(setup, createScriptedPrompter([
		RENAME.name,
		RENAME.slug,
		undefined,
		RENAME.description,
		RENAME.author,
		RENAME.license,
		undefined,
		true,
		false,
		false,
		true,
		true,
	]));

	t.deepEqual(plan.rename, {
		...RENAME,
		devDomain : setup.devDomain.replace(setup.slug, RENAME.slug),
	});
	t.true(plan.isRenaming);
	t.true(plan.isDeletingHandoff);
	t.true(plan.isDroppingHandoffFrame);
	t.true(plan.isDeletingPagesWorkflow);
	t.true(plan.isRemovingDemo);
});



fTest('leaves out questions about what is gone already', async t => {
	const {wizard, repositoryDir} = await prepareCopy(t, {handoff : 'plain'});
	const setup = {...wizard.readSetup(repositoryDir), hasHandoffFrame : false, hasPagesWorkflow : false, demoPaths : []};
	const prompter = createScriptedPrompter([]);

	await wizard.askForPlan(setup, prompter);

	t.false(prompter.questions.some(question => /HANDOFF|frame|Pages|demo/.test(question)));
});



//###[ CHANGING ]#######################################################################################################

fTest('renames the project wherever its names are written, and runs again without changes', async t => {
	const {wizard, repositoryDir, fRead} = await prepareCopy(t);
	const setup = wizard.readSetup(repositoryDir);
	const packageBefore = fRead('project/package.json');
	const hasCopyrightLine = /^Copyright \(c\) /m.test(fRead('LICENSE.md'));

	const {changedPaths, manualSteps} = wizard.renameProject(repositoryDir, setup, RENAME);

	t.true(changedPaths.includes('compose.yml'));
	t.regex(fRead('compose.yml'), /container_name: probe-patterns__dev\n/);
	t.regex(fRead('compose.yml'), /image: probe-patterns\n/);
	t.regex(fRead('compose.yml'), /- PROJECT=Probe Patterns\n/);
	t.regex(fRead('compose.yml'), /- DEVDOMAIN=probe-patterns\.local-development\.com\n/);

	// the renamed values change, everything else and the file's layout stay
	const
		packageAfter = fRead('project/package.json'),
		renamedKeys = ['name', 'description', 'author', 'license'],
		fPick = (source, isRenamed) => Object.fromEntries(
			Object.entries(JSON.parse(source)).filter(([key]) => renamedKeys.includes(key) === isRenamed)
		)
	;
	t.deepEqual(fPick(packageAfter, true), {
		name : 'probe-patterns',
		description : 'a probe',
		author : 'Probe Author',
		license : 'MIT',
	});
	t.deepEqual(fPick(packageAfter, false), fPick(packageBefore, false));
	t.is(packageAfter.split('\n').length, packageBefore.split('\n').length);

	const lock = JSON.parse(fRead('project/package-lock.json'));
	t.is(lock.name, 'probe-patterns');
	t.is(lock.packages[''].name, 'probe-patterns');

	t.regex(fRead('project/source/app/env/defines.js'), /PROJECT_NAME = 'Probe Patterns'/);
	t.regex(fRead('project/source/app/env/defines.js'), /PROJECT_NAMESPACE = 'probe_patterns'/);
	t.true(fRead('project/source/_meta/_head.twig').includes('__PROBE_PATTERNS__CONFIG'));
	if( hasCopyrightLine ){
		t.regex(fRead('LICENSE.md'), new RegExp(`^Copyright \\(c\\) ${new Date().getFullYear()} Probe Author$`, 'm'));
	}
	t.true(manualSteps.some(step => step.includes('make create')));

	const again = wizard.renameProject(repositoryDir, wizard.readSetup(repositoryDir), RENAME);
	t.deepEqual(again.changedPaths, []);
});



fTest('leaves the license text to do by hand for a license other than MIT', async t => {
	const {wizard, repositoryDir, fRead} = await prepareCopy(t);
	const licenseBefore = fRead('LICENSE.md');

	const {manualSteps} = wizard.renameProject(repositoryDir, wizard.readSetup(repositoryDir), {
		...RENAME,
		license : 'UNLICENSED',
	});

	t.is(fRead('LICENSE.md'), licenseBefore);
	t.true(manualSteps.some(step => step.includes('UNLICENSED')));
	t.is(JSON.parse(fRead('project/package.json')).license, 'UNLICENSED');
});



fTestWithHandoffFrame('takes out the handoff frame, keeping the rest of each file', async t => {
	const {wizard, repositoryDir, fRead, fExists} = await prepareCopy(t);
	const fCountSections = source => source.split('\n').filter(line => /^-{3,}$/.test(line)).length;

	// prose about the frame outside its sections, which only gets pointed at
	fs.appendFileSync(path.join(repositoryDir, 'README.md'), '\nCommits need git-crypt.\n');
	const readmeProbeLine = fRead('README.md').split('\n').length - 1;
	const agentsBefore = fRead('AGENTS.md');

	const {manualSteps} = wizard.dropHandoffFrame(repositoryDir);

	t.false(fExists('.githooks'));
	t.false(fExists('.gitattributes') && fRead('.gitattributes').includes('HANDOFF.md'));

	const testWorkflow = fRead('.github/workflows/test.yml');
	t.false(testWorkflow.includes('handoff:'));
	t.regex(testWorkflow, /^jobs:\n[\s\S]*^ {3}test:$/m);

	const makefile = fRead('Makefile');
	t.notRegex(makefile, /enable-hooks|check-handoff|HANDOFF\.md|###\[ REPOSITORY \]/);
	t.regex(makefile, /^setup: .*## prepares a dev environment from scratch: image, dependencies$/m);
	t.regex(makefile, /^###\[ HELPERS \]/m);

	const agents = fRead('AGENTS.md');
	t.notRegex(agents, /^Handoff\n-+$/m);
	t.is(fCountSections(agents), fCountSections(agentsBefore) - 1);
	t.false(fRead('CLAUDE.md').includes('HANDOFF.md'));
	t.true(manualSteps.some(step => step.includes('core.hooksPath')));
	t.true(manualSteps.some(step => step.startsWith('README.md still mentions') && step.includes(`${readmeProbeLine}`)));
});



fTest('deletes the handoff', async t => {
	const {wizard, repositoryDir, fExists} = await prepareCopy(t);

	wizard.deleteHandoff(repositoryDir);

	t.false(fExists('HANDOFF.md'));
});



fTestWithPagesWorkflow('deletes the Pages workflow, naming what still mentions it', async t => {
	const {wizard, repositoryDir, fExists} = await prepareCopy(t);

	const {manualSteps} = wizard.deletePagesWorkflow(repositoryDir);

	t.false(fExists('.github/workflows/pages.yml'));
	t.true(manualSteps.every(step => step.startsWith('README.md still mentions the Pages workflow')));
});



fTest('removes the demo, and the project still builds and takes new patterns', async t => {
	const {wizard, repositoryDir, projectDir, fRead, fExists} = await prepareCopy(t);
	const levelDocs = fs.readdirSync(path.join(projectDir, 'source', '_patterns'))
		.map(level => path.join('project', 'source', '_patterns', level, `_${level}.md`))
	;

	const {manualSteps} = wizard.removeDemo(repositoryDir);

	t.deepEqual(manualSteps, []);
	t.deepEqual(wizard.readSetup(repositoryDir).demoPaths, []);
	t.true(levelDocs.every(levelDoc => fExists(levelDoc)));
	t.true(fExists('project/source/_patterns/ci'));
	t.regex(fRead('project/source/styles/index.scss'), /\/\/###\[ PATTERNS \]#*\n\n$/);
	t.notRegex(fRead('project/source/app/index.js'), /from '(atoms|molecules|organisms|templates|pages)\//);
	t.regex(fRead('project/patternlab-config.json'), /"configs" : \[\]/);
	JSON.parse(fRead('project/patternlab-config.json'));
	t.false(fExists('project/source/images/dummy-images'));

	const built = await runTasks(projectDir, ['--task=build', '--environment=pl', '--engine=twing']);
	t.is(built.exitCode, 0, built.output);

	const created = await runTasks(projectDir, [
		'--task=create-pattern',
		'--engine=twing',
		'--pattern=atoms/text/probe-text',
	]);
	t.is(created.exitCode, 0, created.output);
	t.regex(fRead('project/source/styles/index.scss'), /\/\/###\[ PATTERNS \]#*\n\n@use 'atoms\/text\/probe-text';\n$/);
});



fTest('refuses to run without a terminal to ask in', async t => {
	const {projectDir} = await prepareCopy(t);

	const {exitCode, output} = await runTasks(projectDir, ['--task=setup-new-pattern-lab']);

	t.is(exitCode, 1);
	t.regex(output, /needs a terminal/);
});
