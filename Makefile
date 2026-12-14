#
# ~MAKEFILE~
#
# Every routine action is one target, everything runs in the Docker container,
# so the host only needs Docker, Make and git. `make` alone lists all targets.
#



###[ HELP ]#############################################################################################################

# lists every target with a `## description`, grouped by the section header above it
.PHONY: help
help: ## shows this help
	@printf '\n%s ___ _     %s\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@printf '%s| _ \\ |    %s\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@printf '%s|  _/ |__  %s  $(BOLD)%s$(RESET)\n' "$(CYAN)$(BOLD)" "$(RESET)" "$(PROJECT)"
	@printf '%s|_| |____| %s  $(DIM)pattern lab, rendered with $(ENGINE_IN_USE)$(RESET)\n' "$(CYAN)$(BOLD)" "$(RESET)"
	@awk 'BEGIN {FS = ":.*## "} \
		/^###\[ .* \]/ {section = $$0; gsub(/^###\[ | \]#*$$/, "", section); next} \
		/^[a-zA-Z_-]+:.*## / { \
			if( section != "" ){ printf "\n$(YELLOW)$(BOLD)%s$(RESET)\n", section; section = "" } \
			printf "  $(CYAN)make %-22s$(RESET)%s\n", $$1, $$2 \
		}' $(MAKEFILE_LIST)
	@printf '\n$(DIM)Starting, building and testing install missing dependencies on their own.$(RESET)\n\n'



###[ VARIABLES ]########################################################################################################

.DEFAULT_GOAL := help
SHELL := /bin/sh

SERVICE := dev

# the project's name for the help header, from the one place it is set
PROJECT := $(shell sed -n 's/^ *- PROJECT=//p' compose.yml)

# the render engine in use, set in compose.yml by `make use-engine`; exported for the image's build argument there
# (ENGINE itself is the parameter of `make use-engine`)
export ENGINE_IN_USE := $(shell sed -n 's/^ *- ENGINE=//p' compose.yml)
# every folder in project/render-engines with a config is an engine
ENGINES := $(sort $(patsubst project/render-engines/%/patternlab-config.json,%,\
	$(wildcard project/render-engines/*/patternlab-config.json)))

# the dev server's protocol and host port, for compose.yml: https on 443, or plain http on 80 (`make start
# PROTOCOL=http`, no certificate warning); PORT picks another host port for either (`make start PORT=8443`)
export PROTOCOL ?= https
export PORT ?= $(if $(filter http,$(PROTOCOL)),80,443)

# Compose v2 ships as a Docker plugin, older setups only have the standalone binary
COMPOSE := $(shell \
	if docker compose version >/dev/null 2>&1; then echo 'docker compose'; else echo 'docker-compose'; fi \
)

# the container runs as the host user (see compose.yml), so generated files belong to whoever called make,
# which matters on Linux hosts and in deploy pipelines; HOME points somewhere writable, since that user has no home
# in the container
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
RUN := $(COMPOSE) run --rm
RUN_AS_HOST_USER := $(RUN) -u "$(HOST_UID):$(HOST_GID)" -e HOME=/tmp

# npm's own record of the installed tree, the marker for "dependencies installed" (see HELPERS)
DEPENDENCIES := project/node_modules/.package-lock.json

# colors only where the terminal supports them
BOLD := $(shell tput bold 2>/dev/null)
DIM := $(shell tput dim 2>/dev/null)
CYAN := $(shell tput setaf 6 2>/dev/null)
YELLOW := $(shell tput setaf 3 2>/dev/null)
RESET := $(shell tput sgr0 2>/dev/null)



###[ ENVIRONMENT ]######################################################################################################

# one step after the other through $(MAKE), so the order also holds under `make -j`
.PHONY: setup
setup: ## prepares a dev environment from scratch: hooks, image, dependencies
	@$(MAKE) --no-print-directory check-host-tools
	$(MAKE) --no-print-directory enable-hooks
	$(MAKE) --no-print-directory create
	$(MAKE) --no-print-directory install
	@if head -c 9 HANDOFF.md 2>/dev/null | grep -q 'GITCRYPT'; then \
		printf '$(YELLOW)HANDOFF.md is locked, unlock it with git-crypt (see "Handoff" in AGENTS.md)$(RESET)\n'; \
	fi
	@printf '$(CYAN)$(BOLD)Ready:$(RESET) `make start` serves the Pattern Lab, `make` lists every target.\n'

# The wizard changes files on both levels, so the repository root is mounted for it, which the container otherwise
# never sees. The dev server stops first, since a new name gives the container a new name too.
.PHONY: setup-new-pattern-lab
setup-new-pattern-lab: $(DEPENDENCIES) ## turns this template into your project, asking first; runs again any time
	@$(MAKE) --no-print-directory stop
	$(RUN_AS_HOST_USER) -v "$(CURDIR):/repository" -e REPOSITORY_DIR=/repository $(SERVICE) \
		npm run --silent setup-new-pattern-lab

# --rmi all, since --rmi local spares every image named in compose.yml, which ours is
.PHONY: teardown
teardown: ## removes the dev environment: container, image and node_modules (make setup restores it)
	$(COMPOSE) down --rmi all --remove-orphans
	rm -rf project/node_modules

.PHONY: create
create: ## rebuilds the Docker image from scratch
	$(COMPOSE) build --pull --no-cache

.PHONY: install
install: ## installs dependencies exactly as the lock file says
	$(RUN_AS_HOST_USER) $(SERVICE) npm ci
	@touch $(DEPENDENCIES)

.PHONY: upgrade
# only releases at least two days old: broken ones show up in the issue trackers by then, and a plain update would take
# whatever the ranges allow, however fresh
upgrade: ## updates dependencies within their ranges, skipping releases under 48 hours old
	$(RUN_AS_HOST_USER) $(SERVICE) npm update --min-release-age=2

.PHONY: list-outdated
list-outdated: ## lists dependencies with newer versions available
	-$(RUN_AS_HOST_USER) $(SERVICE) npm outdated

.PHONY: update-browserslist
update-browserslist: $(DEPENDENCIES) ## updates the browser data behind the browserslist (caniuse-lite)
	$(RUN_AS_HOST_USER) $(SERVICE) npx --yes update-browserslist-db@latest



###[ DEVELOPMENT ]######################################################################################################

.PHONY: start
start: $(DEPENDENCIES) ## serves the Pattern Lab with watchers and live reload (options: PORT=8443, PROTOCOL=http)
	$(COMPOSE) up

.PHONY: start-detached
start-detached: $(DEPENDENCIES) ## serves the Pattern Lab in the background (see `make show-logs`, `make stop`)
	$(COMPOSE) up --detach

.PHONY: show-logs
show-logs: ## follows the output of the dev container, e.g. rebuild errors (ctrl+c leaves it running)
	$(COMPOSE) logs --follow

.PHONY: stop
stop: ## stops the dev container
	$(COMPOSE) stop

# keeps the container and its settings, so a changed compose.yml, PORT or PROTOCOL needs `make stop` and a new start
.PHONY: restart
restart: $(DEPENDENCIES) ## restarts the dev container, e.g. after a dependency update
	$(COMPOSE) restart

.PHONY: build
build: $(DEPENDENCIES) ## builds the static Pattern Lab (pl) into project/public (STATIC_PATH=/folder for a subfolder)
	$(RUN_AS_HOST_USER) -e ENVIRONMENT=pl $(SERVICE) npm run --silent build

.PHONY: build-prod
build-prod: $(DEPENDENCIES) ## builds the production assets for a CMS (prod) into project/public
	$(RUN_AS_HOST_USER) -e ENVIRONMENT=prod $(SERVICE) npm run --silent build

# Twig's tests need PHP, so they only run on an image built for it (`make use-engine ENGINE=twig`) and skip elsewhere;
# the builds the tests run happen in temporary copies, project/public stays as it is; the wizard's tests copy the
# repository root, mounted read-only for them
.PHONY: run-tests
run-tests: $(DEPENDENCIES) ## runs the test suite: task modules, engine extensions, builds
	$(RUN_AS_HOST_USER) -v "$(CURDIR):/repository:ro" -e REPOSITORY_DIR=/repository $(SERVICE) npm test

# both builds write project/public, so prod goes first and the Pattern Lab build is what stays there
.PHONY: compile
compile: ## builds every environment and runs the tests in one go, before every commit
	$(MAKE) --no-print-directory build-prod
	$(MAKE) --no-print-directory build
	$(MAKE) --no-print-directory run-tests

.PHONY: render-dummy-images
render-dummy-images: $(DEPENDENCIES) ## renders the missing dummy images configured in patternlab-config.json
	$(RUN_AS_HOST_USER) $(SERVICE) npm run --silent render-dummy-images

.PHONY: render-favicon
render-favicon: $(DEPENDENCIES) ## renders project/source/favicon.ico from favicon.svg, after changing the icon
	$(RUN_AS_HOST_USER) $(SERVICE) npm run --silent render-favicon

# in the format of the engine in use
.PHONY: create-pattern
create-pattern: $(DEPENDENCIES) ## creates a new pattern, e.g. PATTERN=molecules/forms/search-field
ifeq ($(PATTERN),)
	@printf '$(YELLOW)$(BOLD)Which pattern?$(RESET) e.g. `make create-pattern PATTERN=molecules/forms/search-field`\n'
	@exit 1
else
	$(RUN_AS_HOST_USER) -e PATTERN='$(PATTERN)' $(SERVICE) npm run --silent create-pattern
endif



###[ RENDER ENGINES ]###################################################################################################

# Sets ENGINE in compose.yml, the one place the engine is chosen, and rebuilds the image when PHP comes or goes with
# Twig, which renders in PHP. Patterns are not converted: an engine without patterns in its format renders nothing,
# hence the warning.
.PHONY: use-engine
use-engine: ## switches the render engine, e.g. ENGINE=handlebars; without ENGINE, lists the engines
ifeq ($(ENGINE),)
	@printf 'Render engines in project/render-engines, switch with `make use-engine ENGINE=<engine>`:\n'
	@for engine in $(ENGINES); do \
		if [ "$$engine" = '$(ENGINE_IN_USE)' ]; then \
			printf '  $(CYAN)$(BOLD)%s$(RESET) (in use)\n' "$$engine"; \
		else \
			printf '  %s\n' "$$engine"; \
		fi; \
	done
else
	@case ' $(ENGINES) ' in \
		*' $(ENGINE) '*) ;; \
		*) printf '$(YELLOW)$(BOLD)Unknown engine "%s", choose one of: %s$(RESET)\n' '$(ENGINE)' '$(ENGINES)'; exit 1;; \
	esac
	sed -i.bak 's/^\( *- ENGINE=\).*$$/\1$(ENGINE)/' compose.yml && rm compose.yml.bak
	@if [ '$(ENGINE)' != '$(ENGINE_IN_USE)' ] \
		&& { [ '$(ENGINE)' = 'twig' ] || [ '$(ENGINE_IN_USE)' = 'twig' ]; }; \
	then \
		$(MAKE) --no-print-directory create ENGINE_IN_USE='$(ENGINE)'; \
	fi
	@extension="$$(sed -n 's/^[[:space:]]*"patternExtension" : "\(.*\)",*$$/\1/p' \
		project/render-engines/$(ENGINE)/patternlab-config.json)"; \
	if [ -z "$$(find project/source/_patterns -name "*.$$extension" | head -n 1)" ]; then \
		printf '$(YELLOW)$(BOLD)No .%s patterns in project/source/_patterns yet:$(RESET) ' "$$extension"; \
		printf '$(YELLOW)%s renders nothing until patterns and meta templates exist in its format$(RESET)\n' '$(ENGINE)'; \
	fi
	@printf '$(CYAN)$(BOLD)Rendering with $(ENGINE).$(RESET) '
	@printf 'A running dev server picks it up after `make stop` and `make start`.\n'
endif



###[ SHELLS ]###########################################################################################################

.PHONY: open-shell
open-shell: ## opens a shell in a fresh container
	$(RUN) $(SERVICE) bash

.PHONY: attach-shell
attach-shell: ## opens a shell in the running dev container (see `make start`)
	$(COMPOSE) exec $(SERVICE) bash



###[ REPOSITORY ]#######################################################################################################

# git never activates hooks from a clone on its own; these keep HANDOFF.md from being committed or pushed unencrypted
.PHONY: enable-hooks
enable-hooks: ## activates the repository's git hooks in .githooks (part of make setup)
	git config core.hooksPath .githooks

.PHONY: check-handoff
check-handoff: ## verifies HANDOFF.md is encrypted, staged and in every commit of the current branch
	@git cat-file -e :HANDOFF.md 2>/dev/null \
		|| { printf '$(YELLOW)$(BOLD)HANDOFF.md is not in the index (deleted or unstaged)$(RESET)\n'; exit 1; }
	@.githooks/check-handoff-encryption --staged
	@.githooks/check-handoff-encryption HEAD
	@printf '$(CYAN)HANDOFF.md is encrypted, staged and in every commit of the current branch$(RESET)\n'



###[ HELPERS ]##########################################################################################################

# fails early with a hint, instead of a less helpful error from deep inside a Docker build
.PHONY: check-host-tools
check-host-tools:
	@command -v docker >/dev/null 2>&1 \
		|| { echo 'Docker is missing, install Docker Desktop or Docker Engine first'; exit 1; }
	@docker info >/dev/null 2>&1 || { echo 'Docker is installed but not running, start it first'; exit 1; }
	@$(COMPOSE) version >/dev/null 2>&1 || { echo 'Docker Compose is missing, install the Compose plugin first'; exit 1; }

# Marks the dependencies as installed. Targets that need them depend on this file, so Make installs first whenever
# the file is missing or older than package.json or package-lock.json, and skips the install otherwise.
# npm writes the file only when it installs something, so the recipe touches it as well: otherwise a package.json
# change without a dependency change would leave it older for good, and every later run would install again.
$(DEPENDENCIES): project/package.json project/package-lock.json
	$(RUN_AS_HOST_USER) $(SERVICE) npm install
	@touch $@
