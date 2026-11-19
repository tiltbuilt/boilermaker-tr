<?php

namespace modules\iconvolumesvg\icons;

use Craft;

/**
 * FONT AWESOME SVG LOOKUP: returns one Font Awesome icon's SVG markup from the packed per-style data files
 * -----------------------------------------------------------------------------------------------------------------
 * WHY: Font Awesome icons are output as inline SVG (gMacros.faIcon) instead of webfonts, so a page only carries the
 * icons it shows. The build packs each style's SVGs into a single file, web/dist/fa/<style>.json (fontAwesomeSvgs()
 * in vite.config.js), instead of ~7,100 separate SVG files in the deploy. This class reads those files.
 *
 * PERFORMANCE: each icon's markup is kept in Craft's data cache, so a style's file (Free: up to ~1.2MB) is only read and decoded
 * when an icon isn't cached yet, and then at most once per request. The cache key includes the data file's modified
 * time, so a new build (e.g. after a Font Awesome update) is picked up automatically. In production Blitz caches whole
 * pages on top of this.
 *
 * Used from Twig through the faSvg() function (FontAwesomeTwigExtension), registered in IconVolumeSvg.php.
 */
class FontAwesomeSvgs
{
    /** Where the build writes the packed data files. */
    private const DATA_PATH = '@webroot/dist/fa';

    /** Styles tried after the requested one: solid covers most icons, brands covers brand logos. */
    private const FALLBACK_STYLES = ['solid', 'brands'];

    /** @var array<string,array<string,string>|null> Decoded data files, per style, for this request. */
    private static array $styles = [];

    /**
     * The SVG markup for an icon, trying the requested style, then solid, then brands. Empty string if not found.
     */
    public static function svg(string $name, string $style = 'solid'): string
    {
        // Plain Font Awesome names/styles only (letters, digits, dashes), so input can't reach other files.
        if (!preg_match('/^[a-z0-9-]+$/', $name) || !preg_match('/^[a-z0-9-]+$/', $style)) {
            return '';
        }

        foreach (array_unique(array_merge([$style], self::FALLBACK_STYLES)) as $tryStyle) {
            $svg = self::lookup($name, $tryStyle);
            if ($svg !== '') {
                return $svg;
            }
        }

        return '';
    }

    /**
     * One style's markup for an icon, from the data cache, falling back to the style's data file.
     */
    private static function lookup(string $name, string $style): string
    {
        $file = Craft::getAlias(self::DATA_PATH) . "/$style.json";
        $modified = @filemtime($file);
        if ($modified === false) {
            // Style not in this build (not listed in FA_STYLES in vite.config.js), or no build yet.
            return '';
        }

        $cacheKey = "fa-svg:$style:$name:$modified";
        $svg = Craft::$app->getCache()->getOrSet($cacheKey, function() use ($file, $style, $name) {
            // An icon that isn't in this style is cached as '' too, so the fallbacks stay cheap.
            return self::styleData($file, $style)[$name] ?? '';
        });

        return is_string($svg) ? $svg : '';
    }

    /**
     * A style's decoded data file, loaded at most once per request.
     *
     * @return array<string,string>
     */
    private static function styleData(string $file, string $style): array
    {
        if (!array_key_exists($style, self::$styles)) {
            $data = json_decode((string)@file_get_contents($file), true);
            if (!is_array($data)) {
                Craft::warning("Could not read Font Awesome data file $file", __METHOD__);
                $data = [];
            }
            self::$styles[$style] = $data;
        }

        return self::$styles[$style] ?? [];
    }
}
