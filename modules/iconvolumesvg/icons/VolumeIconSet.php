<?php

namespace modules\iconvolumesvg\icons;

use Craft;
use craft\elements\Asset;
use craft\icons\IconSet;

/**
 * VOLUME ICON SET: SVGs uploaded to an asset volume, offered in Craft's native Icon field
 * -----------------------------------------------------------------------------------------------------------------
 * WHY: Craft's built-in custom icon set (customIconPath) reads a folder on the server's disk. Editor uploads live in
 * the Icons asset volume, which on Servd (and most hosts) is cloud storage, so that set can't see them. This set
 * reads the volume through Craft's asset/filesystem layer instead, so it works the same locally and in production.
 * Editors upload an SVG to the Icons volume (the module only allows .svg there), then pick it in any Icon field
 * alongside the Font Awesome and Custom sets. Registered in IconVolumeSvg.php.
 *
 * HOW VALUES ARE STORED: like Craft's own custom set, by name: `<set handle>:<file name without .svg>`, e.g.
 * `uploads:client-logo`. Renaming or deleting the file in the volume makes the icon disappear where it was used
 * (the template outputs nothing). If two files in different folders share a name, the first one found is used.
 *
 * PERFORMANCE: the list of SVGs in the volume is looked up once per request (one asset query). Each file's markup is
 * read from the volume once and then kept in Craft's data cache, keyed by the asset ID and its modified date, so a
 * replaced file is picked up automatically and remote storage isn't hit on every page.
 *
 * SECURITY: the markup is returned as-is here; Craft sanitizes it (strips scripts/event handlers) and namespaces its
 * IDs when it outputs icon SVGs (Cp::iconSvg → Html::svg), and Craft also sanitizes SVG uploads by default.
 */
class VolumeIconSet extends IconSet
{
    /** @var string The handle of the asset volume to read SVGs from. */
    public string $volumeHandle = 'icons';

    /** @var array<string,Asset>|null Icon name => asset, built once per request. */
    private ?array $_assets = null;

    /**
     * @inheritdoc
     */
    public function getIcons(): array
    {
        return array_map('strval', array_keys($this->assets()));
    }

    /**
     * @inheritdoc
     */
    public function getSvg(string $icon): ?string
    {
        $asset = $this->assets()[$icon] ?? null;
        if (!$asset) {
            return null;
        }

        $modified = $asset->dateModified?->getTimestamp() ?? 0;
        $cacheKey = sprintf('volume-icon-set:%s:%d:%d', $this->handle, $asset->id, $modified);

        $svg = Craft::$app->getCache()->getOrSet($cacheKey, function() use ($asset) {
            try {
                return $asset->getContents();
            } catch (\Throwable $e) {
                // A missing file shouldn't break the page; log it and render no icon. Returning false skips caching.
                Craft::warning("Could not read icon file {$asset->filename}: {$e->getMessage()}", __METHOD__);
                return false;
            }
        });

        return $svg === false ? null : $svg;
    }

    /**
     * @inheritdoc
     * Lets editors search the picker by the asset's title as well as its file name.
     */
    public function getKeywords(string $icon): array
    {
        $asset = $this->assets()[$icon] ?? null;
        return $asset ? preg_split('/\s+/', strtolower((string)$asset->title), -1, PREG_SPLIT_NO_EMPTY) : [];
    }

    /**
     * All SVG assets in the volume, keyed by file name without the extension (the icon name).
     *
     * @return array<string,Asset>
     */
    private function assets(): array
    {
        if ($this->_assets !== null) {
            return $this->_assets;
        }

        $this->_assets = [];
        $assets = Asset::find()
            ->volume($this->volumeHandle)
            ->status(null)
            ->orderBy(['filename' => SORT_ASC])
            ->all();

        foreach ($assets as $asset) {
            if (strtolower($asset->getExtension()) !== 'svg') {
                continue;
            }
            $name = pathinfo($asset->filename, PATHINFO_FILENAME);
            // Icon names can't contain ":" or slashes (see craft\services\Icons::parse()); skip any that would.
            if ($name === '' || preg_match('/[\/\\\\<>:]/', $name)) {
                continue;
            }
            $this->_assets[$name] ??= $asset;
        }

        return $this->_assets;
    }
}
