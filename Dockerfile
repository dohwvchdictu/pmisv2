# PMISv2 production image (Linux containers; Docker Desktop on the server).
# One image runs the web (Apache + mod_php), the queue worker and the scheduler;
# deploy/docker/compose.yaml picks the role. See deploy/README.md.

# ---------------------------------------------------------------------------
# base: PHP 8.5 + Apache with the extensions the app needs
# ---------------------------------------------------------------------------
FROM php:8.5-apache AS base

COPY --from=mlocati/php-extension-installer:latest /usr/bin/install-php-extensions /usr/local/bin/
# opcache is built into PHP 8.5. The first build compiles these (about 20 min
# on a slow connection); later builds reuse the layer.
RUN install-php-extensions pdo_mysql intl zip gd bcmath exif pcntl

# ---------------------------------------------------------------------------
# build: Composer + Node. The Wayfinder Vite plugin runs `php artisan`, so the
# front end is built where PHP and vendor\ exist.
# ---------------------------------------------------------------------------
FROM base AS build

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY --from=node:24-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:24-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

WORKDIR /app

COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN mkdir -p storage/app/private storage/app/public storage/framework/cache/data \
        storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && composer dump-autoload --optimize --classmap-authoritative --no-dev

# Baked into the JS bundle at build time (there is no .env in the image).
ENV VITE_APP_NAME=PMIS
RUN npm run build && rm -rf node_modules

# ---------------------------------------------------------------------------
# runtime
# ---------------------------------------------------------------------------
FROM base AS runtime

COPY deploy/docker/php.ini /usr/local/etc/php/conf.d/zz-pmisv2.ini
COPY deploy/docker/apache-vhost.conf /etc/apache2/sites-available/000-default.conf
RUN a2enmod rewrite headers ssl \
    && { echo 'ServerName localhost'; echo 'ServerTokens Prod'; echo 'ServerSignature Off'; } > /etc/apache2/conf-enabled/zz-pmisv2.conf

WORKDIR /var/www/html
COPY --from=build --chown=www-data:www-data /app /var/www/html
RUN ln -sfn ../storage/app/public public/storage

COPY deploy/docker/entrypoint.sh /usr/local/bin/pmisv2-entrypoint
RUN chmod +x /usr/local/bin/pmisv2-entrypoint

ENTRYPOINT ["pmisv2-entrypoint"]
CMD ["apache2-foreground"]
