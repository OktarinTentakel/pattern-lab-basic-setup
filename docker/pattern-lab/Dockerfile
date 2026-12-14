FROM node:26.15

# npm follows the Node line it ships with, so its notices about newer majors are only noise
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

# the render engine, from compose.yml through the Makefile (`make use-engine`); Twig renders in PHP
ARG ENGINE=twing

# pciutils lets synth-shell's prompt show the OS logo; fonts-open-sans is the dummy images' font
RUN apt-get update \
	&& apt-get upgrade -y \
	&& apt-get install -y bc ed nano fonts-powerline pciutils fonts-open-sans \
	&& if [ "$ENGINE" = 'twig' ]; then apt-get install -y php-cli; fi \
	&& apt-get clean \
	&& rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

# system-wide (/etc/bash.bashrc, /etc/synth-shell), since the container runs as the host user, whatever its id
WORKDIR /root
RUN git clone --recursive https://github.com/andresgongora/synth-shell.git \
	&& chmod +x synth-shell/setup.sh \
	&& yes | synth-shell/setup.sh install

WORKDIR /project
