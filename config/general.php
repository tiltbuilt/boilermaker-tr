<?php
/**
 * General Configuration
 *
 * All of your system's general configuration settings go in here. You can see a
 * list of the available settings in vendor/craftcms/cms/src/config/GeneralConfig.php.
 *
 * @see \craft\config\GeneralConfig
 */

use craft\config\GeneralConfig;
use craft\helpers\App;

return GeneralConfig::create()
    // Set the default week start day for date pickers (0 = Sunday, 1 = Monday, etc.)
    ->defaultWeekStartDay(1)
    // Prevent generated URLs from including "index.php"
    ->omitScriptNameInUrls()
    // Enable Dev Mode (see https://craftcms.com/guides/what-dev-mode-does)
    ->devMode(App::env('DEV_MODE') ?? false)
    // Preload Single entries as Twig variables
    ->preloadSingles()
    // Allow administrative changes
    ->allowAdminChanges(App::env('ALLOW_ADMIN_CHANGES') ?? false)
    // Disallow robots
    ->disallowRobots(App::env('DISALLOW_ROBOTS') ?? false)
    // Prevent user enumeration attacks
    //DISABLE GRAPHQL
    ->enableGql(false)

    ->preventUserEnumeration()
    // Set the @webroot alias so the clear-caches command knows where to find CP resources
    ->aliases([
        '@webroot' => dirname(__DIR__) . '/web',
    ])
    ->partialTemplatesPath('_blocks')
    // SET SVG as option in file type selector lists
    ->extraFileKinds([
        'svg' => [
            'label' => 'SVG',
            'extensions' => ['svg'],
        ],
    ])
    // ICONS: Project-specific SVG icons become a "Custom" set in the native Icon field's picker, next to Font Awesome.
    // Add an SVG to src/public/svg; its file name (without .svg) is the icon name, stored as `custom:<name>`.
    // Craft reads the BUILT copy: Vite copies src/public/* into web/dist on every build (publicDir in vite.config.js),
    // so the files land in web/dist/svg. This keeps Craft reading only from the deployed build output.
    // Because web/dist is build output (gitignored), a new or changed icon appears only after a build:
    // `npm run build` / `ddev perf` locally (the Vite dev server does NOT copy files into web/dist), and on deploy
    // Servd's build step handles it. If web/dist/svg doesn't exist yet, the Custom set is just empty (no error).
    // Only the folder's top level is read (no subfolders). Can be overridden per environment with
    // CRAFT_CUSTOM_ICON_PATH.
    ->customIconPath('@webroot/dist/svg')
;
