Agents
======

Guidance for coding agents (and humans who like checklists) working on this project. Read `README.md` for what it is
and how to start your own project from it, and `HANDOFF.md` for where things stand.

This file comes along when someone starts their own project from this template, and its rules are meant to hold there
as well. Parts that only concern the template itself say so.



First Rule: Nothing Private in Agent Files
------------------------------------------

Treat this repository as public. Never put anything secret, private or machine-bound into `AGENTS.md`, `CLAUDE.md` or
any other agent or tool file that is committed: no credentials, tokens or keys, no personal names beyond the author
already in `package.json`, no email addresses, no absolute paths, hostnames, usernames, local ports of other projects
or anything else that only holds on one machine. Write rules so they hold for every contributor on every machine.

`HANDOFF.md` is the one place for session notes. It is encrypted in the repository (see Handoff below), and still
gets no secrets, because encryption is defense in depth, not permission.



What This Is
------------

A blueprint for new [Pattern Lab](https://patternlab.io) projects: a complete development environment in Docker, a
build for scripts and styles, a Twig render engine, and demo patterns as a starting point. People copy it and turn it
into their own project, so everything has to stay easy to find, rename and delete.

The repository has two code levels, and keeps them apart on purpose:

- **Host level (the repository root):** everything about the environment: `compose.yml`, `docker/`, the
  scripts that drive Docker, git hooks, agent files, the readme. Nothing in here runs inside the container.
- **Project level (`project/`):** everything that runs, mounted into the container at `/project`: `package.json`,
  `tasks.js` (the task runner, built on tasuku), `patternlab-config.json`, `render-engines/` and `source/`.

Inside `project/`:

- **`source/_patterns/`:** the patterns, grouped by Atomic Design level. A pattern is a set of files with one base
  name: `.twig` (template), `.json` (data; variants as `name~variant.json`), `.md` (front matter with `title`, `order`,
  `state`, plus its description), `.scss`, and `.js` where it has behavior. `make create-pattern` writes the first
  four and lists the stylesheet (`tasks/pattern-scaffold.js`); keep what it writes in step with the demo patterns.
- **`source/_meta/`:** the head and foot wrapped around every pattern page. **`source/_data/`:** global data for all
  templates.
- **`source/app/`:** the client-side entry (`index.js`), environment singletons (`env/`) and Pattern Lab helpers
  (`pattern-lab/`). **`source/styles/`:** the stylesheet entry (`index.scss`), defines and globals; every pattern
  stylesheet is listed there with one `@use`.
- **`render-engines/`:** one folder per engine, each with a `patternlab-config.json` (its `patternExtension` and
  `engines` entry, paths relative to `project/`) that `tasks/engine.js` merges into the main config at runtime, and
  its extensions. `twing/` is the default (Twig in Node); `twig/` (Twig itself, PHP in the image; its config key
  stays `twig-php`, the only one its Pattern Lab engine accepts) and `handlebars/`. `ENGINE` in `compose.yml` picks
  one; `make use-engine` switches it.
- **`tasks.js` and `tasks/`:** `tasks.js` defines the tasks and draws them (tasuku), the modules in `tasks/` do the
  work (Pattern Lab, scripts, styles, dummy images) and know nothing of tasuku. Log through `tasks/log.js`, never
  to stdout directly, or the task list tears.
- **`test/`:** the AVA suite (`*.test.js`, support code beside it): the task modules, the engine extensions with the
  same cases in every engine, and complete builds. Tests that change files or build work in a temporary copy of the
  project (`createProjectCopy()` in `test/helpers.js`), never in the project itself. Twig's cases need PHP and skip
  without it.
- **`patches/`:** fixes for dependencies, applied by patch-package after every install. Each is named for one
  version; an update that no longer matches fails the install loudly, so check whether the fix is still needed.
- **`public/`:** build output, ignored, never edited.

Three environments, set once and injected into JS and SCSS as `C__ENVIRONMENT__`; code branches on that constant
only:

- **`dev`:** local development with the dev server and watchers.
- **`pl`:** the static Pattern Lab build, hostable anywhere.
- **`prod`:** production assets for a CMS, without Pattern Lab helpers.



Commands
--------

Everything runs in Docker through `make`, from the repository root; the host needs Docker, Make and git, nothing
else. `make` alone lists all targets. The container runs as the host user, so its output belongs to whoever called
make.

- **`make setup`:** prepares a fresh clone: checks Docker, activates the git hooks, builds the image, installs
  dependencies.
- **`make start`:** builds everything and serves the Pattern Lab with watchers and live reload (`PORT=8443` if 443
  is taken, `PROTOCOL=http` for plain http on port 80, without the certificate warning, e.g. for automated checks).
  **`make start-detached`**, **`make show-logs`** and **`make stop`** do the same in the background.
- **`make restart`:** restarts the dev server, e.g. after a dependency update.
- **`make build`:** builds the static Pattern Lab (`pl`) into `project/public/`.
- **`make build-prod`:** builds the production assets (`prod`) into `project/public/`.
- **`make run-tests`:** runs the test suite; Twig's cases only run on an image with PHP (`make use-engine
  ENGINE=twig`), CI runs them too.
- **`make compile`:** builds every environment and runs the tests in one go; the Pattern Lab build is what stays in
  `project/public/`.
- **`make render-dummy-images`:** renders missing dummy images configured in `patternlab-config.json`, locally.
- **`make render-favicon`:** renders `source/favicon.ico` from `source/favicon.svg`, after the icon changed; builds
  copy both and link them from the viewer page (`tasks/favicon.js`).
- **`make create-pattern PATTERN=level/group/name`:** creates a pattern's template (in the active engine's format),
  data, docs and stylesheet, and lists the stylesheet in `source/styles/index.scss`; never overwrites.
- **`make use-engine ENGINE=twing|twig|handlebars`:** switches the render engine (sets `ENGINE` in `compose.yml`,
  rebuilds the image when PHP comes or goes); without `ENGINE`, lists the engines.
- **`make install`, `make upgrade`, `make list-outdated`, `make update-browserslist`:** dependencies. Starting and
  building install missing ones on their own.
- **`make open-shell`:** a shell in a fresh container; **`make attach-shell`:** in the running one.
- **`make teardown`:** removes container, image and `node_modules`; `make setup` restores them.
- **`make setup-new-pattern-lab`:** the wizard that turns the template into a project (`tasks/new-pattern-lab.js`),
  re-runnable; mounts the repository root, since it changes files on both levels. Keep it in step with the readme's
  "start your own project" steps.

Commit on the host, never inside the container: git-crypt lives on the host, and its filter is required, so commits in
the container fail.

Run `make compile` before every commit; every environment must build and every test pass. A change to an engine's
extensions also runs the tests on the Twig image, so all three engines are checked.



Rules for Changes
-----------------

- **Stay forkable:** whatever a new project has to rename, replace or delete belongs in the readme's "start your own
  project" checklist, and where it can be automated, in `make setup-new-pattern-lab` as well. A change that adds such
  a thing updates both in the same commit.
- **Engines stay in step:** a function or tag added to one engine's extensions (`render-engines/*/`) gets the same
  name, arguments and output in the others, or a note in the readme why it cannot, and a case in
  `test/extensions.test.js` that holds them to it.
- **One environment switch:** branch on `C__ENVIRONMENT__`, never on guessed signals. Pattern Lab-only code is fenced
  by it and stays out of `prod`.
- **Static files root-absolute, below `STATIC_PATH`:** link them through `static_url()` in templates,
  `urls.static-url()` (`styles/mixins/urls.scss`) in styles and `Config.get('staticPath')` in scripts, never relative
  and never with a bare `/`; data keeps plain root-absolute paths. `STATIC_PATH` is baked in at build time
  (`make build STATIC_PATH=/x`, same for `build-prod`), empty for the root.
- **Generated files are never edited by hand:** `project/public/` and `project/dependencyGraph.json`.
- **Dependencies:** development tooling on `~` patch ranges; packages delivered to the browser exact and aliased under
  `@client/` (see the readme). Security fixes for packages Pattern Lab pins go into the commented `overrides`, within
  the same major only.
- **npm never writes `package.json`:** it has its own layout (`"key" : value`, blank lines between groups, comments as
  `__comment_on_<key>`), which npm would flatten. Copy the file, run npm, restore the copy, change the line by hand.
- **Ask before touching the demo patterns' design:** they are the example implementation; tidy and document them,
  but do not redesign them unasked. *(Template only.)*



Comments and Documentation
--------------------------

- **Follow the existing style:** a `~NAME~` banner at the top of each file, section headers as
  `//###[ TITLE ]###…` padded to column 120 and `//###( TITLE )###` for sub-sections, three blank lines between
  top-level units.
- **Doc blocks:** public functions and classes get a JSDoc-style doc block; pattern `.md` files describe what the
  pattern is for.
- **Tone:** concise, friendly and useful to a dev in a hurry; a little jovial is welcome. Say why, not just what.
- **No history in comments:** describe how things are, never how they were.
- **Readme:** setext headings, prose wrapped at 120 characters.



Handoff
-------

`HANDOFF.md` carries goal, decisions, status and next actions between sessions. Update it at the end of every step of
work, so a session that ends abruptly loses nothing.

It is encrypted with git-crypt via `.gitattributes`. In an unlocked clone it is plain text; in a fresh clone it is
binary until `git-crypt unlock <key file>` runs. Ask the maintainer for the key, it never goes into the repository.

Only an unlocked clone encrypts: everywhere else git stores whatever is in the file, as it is. So in a locked clone,
never write to `HANDOFF.md`. These checks back this up, all built on `.githooks/check-handoff-encryption`:

- **`pre-commit` hook:** refuses a commit whose staged `HANDOFF.md` is not encrypted.
- **`pre-push` hook:** refuses a push containing any such commit, including ones made with `--no-verify`.
- **CI (`handoff` job):** fails if any commit on the pushed branch holds plain text. Too late to keep it private, so
  treat its content as public then.

`make setup` activates the hooks; in an existing clone, `make enable-hooks` does. Never skip them with `--no-verify`.
`make check-handoff` runs the same check on the staged version and every commit of the current branch.


### Handoffs in Your Own Project

A project started from this template inherits an encrypted `HANDOFF.md` it cannot read, and the frame around it.
Delete `HANDOFF.md` first, then pick one:

- **Keep the frame:** `git-crypt init` in your project, export your key and keep it outside the repository; from then
  on your `HANDOFF.md` is encrypted like this one.
- **Drop the frame:** remove the `HANDOFF.md` line and its comment from `.gitattributes` (delete the file if nothing
  is left), delete `.githooks/` and the `handoff` job in `.github/workflows/test.yml`, run `git config --unset
  core.hooksPath`, remove the `REPOSITORY` targets and the hooks and handoff lines of `setup` from the `Makefile`
  (its help text included), drop the Handoff sections from this file and `CLAUDE.md`, and reword what still mentions
  `HANDOFF.md`, git-crypt or the git hooks here and in the readme. `make setup-new-pattern-lab` makes these edits and
  lists the rest.
