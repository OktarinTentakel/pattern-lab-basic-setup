Pattern Lab Basic Setup
=======================
by Sebastian Schlapkohl

> a blueprint implementation of a complete Pattern Lab setup to be used
> when starting a new project using ES6, SCSS and Twig (and, sadly, a little bit PHP)



What is this?
-------------
Starting a new Pattern Lab is tedious. It seemingly involves 321 steps, starting with docker setup, getting
the dependencies together, thinking about a task runner, source compilation, watchers, a dev server, logging,
and so on and so forth. Not even mentioning reading docs for a day to find sane default configs for everything.

This project aims to provide you with a complete setup, bundling all necessary things for modern static web
development, aiming at industry standard CMS, while also providing some demo content to use as a starting point
for your own project.



What is a Pattern Lab?
----------------------
A [Pattern Lab](https://patternlab.io/) is a browsable collection of UI components, which can be used to build a
website or web application.

Usually a Pattern Lab is built according to [atomic design](http://atomicdesign.bradfrost.com/) principles and consists
of atoms, molecules, organisms, which, in turn, are used to build templates and pages.

These categories are presented as such in the Pattern Lab, and thereby describe a way of building a website
using reusable and recombinable elements of rising complexity. Additionally, the Pattern Lab is a place for
documentation, manual as well as automatically generated things like an element hierarchy.

Originally, the Pattern Lab was never meant to produce production-ready code, but in practice, at least the compiled
JS and CSS are written for production use, while the templates remain a blueprint for CMS-implementations. To stay
close to most industry standards, we chose Twig as the templating engine here since this dialect is
widespread in many implementations.

Data is represented as JSON files in Pattern Lab, allowing for modeling pattern-consumable data in a way
that backend developers can easily understand and adapt, while also offering the possibility to easily define
pattern variants in the Pattern Lab, by just defining different data files, using the same template.

Style and script languages are not really part of the Pattern Lab idea, but since we aim to provide
production-ready code in this regard, we decided on ES6 and SCSS as dialects using
[Esbuild](https://esbuild.github.io/) and [Dart-Sass](https://sass-lang.com/), which can easily be switched to
TypeScript and indented Syntax if needed (or removed).



How do I start my own Pattern Lab based on this?
------------------------------------------------

Copy or fork this repository, run `make setup` (see below), then let the wizard do the chores:

```bash
make setup-new-pattern-lab
```

It asks for your project's names and whether to keep the handoff frame, the Pages workflow and the demo, shows the
current values as defaults, and changes nothing before you confirm. Afterwards it lists what is left to do by hand.
Run it again whenever you like, it starts from what the files say now.

Breakpoints, the browserslist and this readme stay yours to adapt (steps 3 and 7, and the browserslist in step 2).
If you'd rather do everything by hand, these are the steps:

1. Copy or fork this repository.
2. Rename the project:
   - `compose.yml`: container and image names, `PROJECT` (the start-up banner draws it) and `DEVDOMAIN`
   - `project/package.json`: name, description, author, license (and the `LICENSE` file), and the browserslist
   - `project/source/app/env/defines.js`: `PROJECT_NAME`, and `PROJECT_NAMESPACE`, lower snake-case, for everything
     that must be globally unique; the config global in `project/source/_meta/_head.twig` follows it in upper case
3. Set your breakpoints in `ishViewportRange` in `project/patternlab-config.json`, and other options as
   [Pattern Lab's documentation](https://patternlab.io/docs/editing-the-configuration-options/) describes.
4. Delete `HANDOFF.md`, which only this template's key decrypts, and keep or drop its encryption as "Handoffs in Your
   Own Project" in `AGENTS.md` describes; drop the rules marked as template only there.
5. Keep `.github/workflows/pages.yml` and enable GitHub Pages with "GitHub Actions" as source, or delete it.
6. Replace the demo patterns and their dummy images in `project/patternlab-config.json` with your own; keep the
   `//###[ PATTERNS ]` header in `project/source/styles/index.scss`, `make create-pattern` lists stylesheets below it.
7. Make this readme your project's.



Development environment
-----------------------

### Setup

To get the project up and running, you'll need Docker with the `docker compose`-CLI-tool, Make and git. That's it,
everything else runs inside the container.

[Docker Versions](https://www.docker.com/community-edition#/download)

To create the dev environment, switch to the root folder of the project (where the `Makefile` is located) and run

```bash
make setup
```

This checks your Docker installation, activates the repository's git hooks, builds our image and installs all
packages defined in `package.json` into the project's `node_modules`. Strictly speaking, you'll never have to install
dependencies by hand afterward, because starting and building install whatever is missing on their own.

Every routine action is a make target; to see them all, just run

```bash
make
```

The repo consists of two code levels:
- the "host" level, which is everything above `/project`, which defines the IDE and host context
- and the "project" level, which is everything inside `/project`, which gets mounted into the container and
  contains all the actual project files and code; this is where you write code and docker does its thing



### Start

To start the development environment, use

```bash
make start
```

which should start the container via `docker compose` providing a built Pattern Lab with a running dev server
and file watchers being active, that trigger reloads on file changes.

If port 443 is already taken on your machine, pick another one with `make start PORT=8443` and add the port to the
URL below. Tired of waving the certificate warning through? `make start PROTOCOL=http` serves plain http on port 80
(or on your `PORT`) instead.

The Pattern Lab is automatically started in "incremental" mode, which means that everything gets built cleanly
once on startup, and from then on, we only try to build things that actually changed.

After startup, the Pattern Lab should be available at

```
https://pattern-lab-basic-setup.local-development.com
```

(replace the domain with your respective development domain)

Make sure to add this domain to your hosts file

```
127.0.0.1    pattern-lab-basic-setup.local-development.com
```

and restart your browser afterward to make this change take effect.

Hint: since we are using a *self-signed certificate*, you will see a warning screen on first access, which you have
to skip to load the Pattern Lab.



### Managing the Docker container

Terminate execution with `CTRL+C` in the terminal window, where the container is running.

Sometimes using `CTRL+C` might result in an "abort" error message, in that case, to really
stop the process, use `make stop`.

If you'd rather keep your terminal, `make start-detached` runs the dev server in the background, `make show-logs`
follows its output, and `make stop` ends it.

To get a shell on the running container, execute

```bash
make attach-shell
```

in a separate terminal window.

To start a fresh container and enter the shell thereafter, use

```bash
make open-shell
```

The container runs as your own user, so everything it writes into `project/` belongs to you, not to root.



### Creating patterns

No need to copy and rename a pattern's files by hand:

```bash
make create-pattern PATTERN=molecules/forms/search-field
```

creates a new pattern's files in the format of the engine in use, named alike and wired up, with its stylesheet
listed in `source/styles/index.scss`. Nothing that exists is ever overwritten. A pattern without a group works too:
`PATTERN=templates/article`. Scripts are yours to add where a pattern needs one.



### Make targets

We have prepared all basic project actions as make targets in the `Makefile`, `make` lists them with a short
description each. You may add a `/local` folder for testing things locally. This folder will not be checked in.



### Managing dependencies

To add a dependency, use either `make attach-shell` or `make open-shell` to open a bash in the app container and
simply add the dependency directly with npm:

```bash
npm install --save-dev mypackagename
```

This will automatically update `node_modules`, `package.json` and `package-lock.json`.

Heads-up: npm writes `package.json` back in its own format, dropping the spacing and order the file has. If you care
about that as much as we do, copy the file before, restore it after, and add the one new line by hand.

If other people have added dependencies, don't worry, starting or building the project automatically checks
dependencies and installs if necessary. If you'd like to trigger an install manually, use

```bash
make install
```

`make list-outdated` shows what has newer versions, `make upgrade` updates everything within the version ranges, and
`make update-browserslist` refreshes the browser data behind the browserslist.

Always check and adapt your version definition strings in `package.json` after adding a dependency:
- `^` is for minor updates, which might break things in edge cases, so use this only for runtime packages
  of the development environment, such as logging and file system tool
- `~` is for patch updates, which should not break anything, so use this for dev packages, which generated code
  which gets shipped to the client, such as postcss, terser, esbuild, etc.
- use fixed versions for client packages, that are delivered to the client directly, these should not change in any
  way if you did not plan for it, because this might break your app on the client side
  (it might also be a good idea to use fixed versions for things that are central to the project and are not
  easily tested or might include client code somewhere hidden, such as the Pattern Lab packages themselves)



### @client package separation

It may be a good idea to generally split node and client packages up.

Why?

Client packages are delivered directly to the client and are executed and interpreted on the user's machine.
So, these packages have a different set of rules applying to them.

For example, it is not really clever to give client packages an approximate version, like a normal node dependency
using `^` or `~`, because every minor change in a client package may affect all receiving clients after a reevaluation
of NPM versions. This is a nightmare because this means that, at undetermined points in time, all cross-browser
tests you did may be invalid, and since you are not seeing everything while developing all the time, your app may
fall apart on certain devices, without you knowing.

Another problem is the sharing of packages between dev/build/hosting and frontend/client.

Let's say both use lodash or q promises: both have to agree on the exact same version, that should not be changed
frequently because of the aforementioned problems. That is very unpractical for both usages, and each should be able to
use the version fitting its purpose, since they are used for different things on very different machines, even if it is
the same package under the hood.

So I generally propose separating all npm packages, that are delivered to the client directly in any way into a specific
`@client` package in `node_modules` using fixed versioning for these (I originally got the idea when I transitioned)
from Bower to NPM, reading the Bower team's [ideas](https://bower.io/blog/2017/how-to-migrate-away-from-bower/) about
this.

So, I propose to generally use an alias location for client packages, such as this:

```json
{
    "dependencies": {
        "@client/dompurify": "npm:dompurify@3.0.5",
        "@client/lodash-es": "lodash/lodash#4.17.21-es"
    }
}
```



### Dummy Images

To create self-documenting pattern images, we automatically create dummy images to use in patterns in a default format.
These are discernible per breakpoint by their background color and should contain all necessary information about their
size (dimensions) and aspect ratio as text on the image itself. By doing this every element tells all interested parties
how to produce a content image for a specific location.

To use dummy images, they have to be rendered beforehand. This happens locally in the container (sharp does the
drawing), so no network and no third-party service are involved, and the same config always renders the same files.

To add a new image type, define the new type in `patternlab-config.json` under `additions.dummyImages.configs`.

For example:

```
"configs" : [
    {
        "name" : "asset",
        "small" : {
            "width" : 100,
            "height" : 100,
            "text" : "100 x 100 - 1:1"
       },
       "medium" : {
           "width" : 400,
           "height" : 300,
           "text" : "400 x 300 - 4:3"
       },
       "large" : {
           "width" : 1600,
           "ar" : "16/9",
           "text" : "1600 x 900 - 16:9"
       }
    }
]
```

After this you can render the missing images by executing

```bash
make render-dummy-images
```

Now your new dummy image type is ready to use in a template. Existing images are left alone, so to re-render one after
changing its config, delete the file first.

Based on these pattern variant JSON data examples

```json
{
    "image" : "asset"
}
```

or manually

```json
{
    "image" : {
        "alt": "asset",
        "image": {
            "small": "/img/dummy-images/asset-small.png",
            "small2x": "/img/dummy-images/asset-small@2x.png",
            "medium": "/img/dummy-images/asset-medium.png",
            "medium2x": "/img/dummy-images/asset-medium@2x.png",
            "large": "/img/dummy-images/asset-large.png",
            "large2x": "/img/dummy-images/asset-large@2x.png"
        }
    }
}
```

we can use dummy images transparently in our templates like this:

```twig
{{ pattern('atoms/content-image', {image : content_image('asset')}) }}
```

What we did here:

We wrote twig helpers to automatically handle dummy images transparently.

Both JSONs are valid, but if the helper function gets a string as the parameter, it automatically builds a JSON
of the second type with the standard format for dummy images and returns this, whereas if the parameter is not a
string, it will be used as-is.

By doing this, we can define a dummy image type using a unique name and afterward just reference the image
by name, while also keeping the possibility to actually use content images and manually defined images at the same place
without having to alter the template.

To make it even more comfortable, we added this behavior automatically to the "content image" atom as well as to the
"image" molecule, so you could also just do

```twig
{{ pattern('atoms/content-image', image) }}
```



### Extending the render engine

You may add new functionality to the render engines by adding stuff to the extension files inside the
`project/render-engines` folder:

- `render-engines/twing/twing-extensions.cjs` for Twing, the Node-based Twig engine (default)
- `render-engines/twig/twig-extensions.php` for Twig itself, in PHP
- `render-engines/handlebars/handlebars-extensions.cjs` for Pattern Lab's own Handlebars engine

The engines offer the same helpers under the same names, so patterns keep working when you switch. If you add one,
add it to the others as well, or your patterns are bound to a single engine from then on.



### Using other template engines

By default, this project uses a Twig renderer based on Node, called ["Twing"](https://twing.nightlycommit.com/),
but if you'd rather go with the original Twig in PHP or with Handlebars, that's one command:

```bash
make use-engine ENGINE=twig
```

The engines are `twing`, `twig` and `handlebars`. Without `ENGINE`, `make use-engine` lists them and marks the one in
use. The choice lives in `compose.yml` (`ENGINE`), so it travels with your project when you commit it. Only Twig
needs PHP, so switching to or from it rebuilds the Docker image. A running dev server picks up the new engine after
`make stop` and `make start`.

Every folder in `project/render-engines` with a `patternlab-config.json` is an engine: that file holds the engine's
`patternExtension` and its one entry under `engines`, with paths relative to `project/`, and gets merged into the
project's `patternlab-config.json` on every run (see `tasks/engine.js`).


#### Twig

Renders the same templates with Twig itself, in PHP, through a small PHP server the engine starts on its own.
Nothing to convert, the demo patterns render the same as with Twing. Heads-up: `@pattern-lab/engine-twig-php` is
deprecated on npm, just like Pattern Lab itself, and only accepts its config under the key `twig-php`, which is why
`render-engines/twig/patternlab-config.json` still uses that name.


#### Handlebars

Pattern Lab's own engine. The demo patterns are Twig only, so Handlebars renders nothing until your patterns and the
meta templates (`_head`, `_foot`) exist as `.hbs`, and both the switch and every build remind you of that. On its
first run, Pattern Lab writes its default `.hbs` meta templates into `source/_meta`: replace them with your own, since
the defaults lack this project's styles and scripts.



Building and deployment
-----------------------

### For the Pattern Lab itself

To generate the static artifact of the Pattern Lab itself in `/public`, which can be statically hosted anywhere
and contains the complete Pattern Lab as a website, use

```bash
make build
```



### For production

To generate production-ready assets for a CMS in `/public`, use

```bash
make build-prod
```



### Serving from a subfolder

Both builds link their static files (styles, scripts, fonts, images) root-absolute, as `/css/app.css`. If they are
served from a folder instead, say the Pattern Lab on a project page, or the production assets wherever your CMS puts
them, tell the build where:

```bash
make build STATIC_PATH=/pattern-lab-basic-setup
make build-prod STATIC_PATH=/static/pattern-lab
```

The path is baked in at build time, one build per target folder, and goes everywhere a static file is linked:

- **Templates:** `static_url('/img/photo.jpg')` (Twig) or `{{static_url "/img/photo.jpg"}}` (Handlebars) puts a
  root-absolute path below it; relative paths and full URLs stay as they are. Data keeps its paths root-absolute,
  the template wraps them, so nothing is prefixed twice. A CMS rendering these templates itself needs a `static_url`
  of its own that does the same.
- **Styles:** `url('#{urls.static-url('/fnt/hack/hack-regular.woff2')}')` (`styles/mixins/urls.scss`), the same
  rules as in the templates. Interpolated in quotes, since editors take a bare call inside `url()` for a file name.
  Keep URLs in stylesheets root-absolute, never relative.
- **Scripts:** `Config.get('staticPath')`, ending in a slash as well.

The dev server always serves at the root and refuses a `STATIC_PATH`.



### Published demo

`.github/workflows/pages.yml` builds the Pattern Lab on every push to `main` (or when started by hand in the
Actions tab) and publishes it on GitHub Pages, below the repository's name as `STATIC_PATH`. Pages has to be enabled
once, with "GitHub Actions" as its source; with a custom domain, the site lives at the root, so set `STATIC_PATH` to
an empty value in the workflow.



### Before committing

To build every environment in one go and run the tests, making sure nothing breaks, use

```bash
make compile
```

It builds the production assets first and the Pattern Lab last, so the Pattern Lab is what stays in `/public`. The
tests alone run with `make run-tests`; they build in temporary copies of the project, so your `/public` stays as it
is. The Twig engine's tests need PHP and only run on an image built for it (`make use-engine ENGINE=twig`).
