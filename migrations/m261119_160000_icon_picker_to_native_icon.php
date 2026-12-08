<?php

namespace craft\contentmigrations;

use Craft;
use craft\db\Migration;
use craft\db\Query;
use craft\db\Table;
use craft\helpers\Json;

/**
 * ICON PICKER → NATIVE CRAFT ICON FIELD: content conversion
 * -----------------------------------------------------------------------------------------------------------------
 * WHY: The boilerplate is replacing the Icon Picker plugin (verbb/icon-picker) with Craft's built-in Icon field.
 * The two store their values differently, and Craft does NOT convert content when a field's type changes:
 *   Icon Picker:  {"type":"css","value":"fas fa-cart-plus","label":"…","iconSet":…,"iconSetHandle":…,"keywords":…}
 *   Craft Icon:   "cart-plus"   (just the Font Awesome icon name; no style)
 * The native field ignores anything that isn't a string, so without this migration every icon would come up empty.
 *
 * WHAT IT DOES
 * 1. Finds every Icon Picker field (by field TYPE in project config, so it works unchanged on other projects whose
 *    field handles/UIDs differ), then every place those fields sit in a field layout (including fields added more
 *    than once under different handles, e.g. sliderPreviousIcon / sliderNextIcon in the global settings).
 * 2. Content is stored per element in elements_sites.content, keyed by the layout element's UID. For each stored
 *    Icon Picker value it writes the plain icon name instead. Drafts, revisions, nested entries and globals all live
 *    in the same table, so they are all covered.
 * 3. Checks every result against Craft's own Font Awesome index (the icons the native field's picker offers). Names
 *    it can't match, and non-Font-Awesome icons (SVG uploads/sprites), are cleared and LISTED in the output so an
 *    editor can re-pick them.
 *
 * ORDER: Run this BEFORE the field type changes (on deploy, `craft up` runs migrations before applying project
 * config, which is the right order). It only touches values that are still in the Icon Picker format, so running it
 * again, or after the type change, does nothing.
 *
 * NOT REVERSIBLE: safeDown() returns false. Take a database backup first (the DDEV pre-stop hook makes one too).
 */
class m261119_160000_icon_picker_to_native_icon extends Migration
{
    /** The Icon Picker field class, as stored in project config. */
    private const ICON_PICKER_TYPE = 'verbb\\iconpicker\\fields\\IconPickerField';

    /**
     * Font Awesome style prefixes (v5 and v6 forms) and helper classes. These are skipped when picking the icon
     * name out of a class string like "fa-solid fa-fw fa-house".
     */
    private const NON_NAME_CLASSES = [
        'fa', 'fas', 'far', 'fal', 'fat', 'fad', 'fab', 'fass', 'fasr', 'fasl', 'fast', 'fak',
        'fa-solid', 'fa-regular', 'fa-light', 'fa-thin', 'fa-duotone', 'fa-brands', 'fa-sharp', 'fa-sharp-duotone',
        'fa-kit', 'fa-fw', 'fa-xs', 'fa-sm', 'fa-lg', 'fa-xl', 'fa-2xl', 'fa-spin', 'fa-pulse', 'fa-inverse',
    ];

    /**
     * Common Font Awesome 5 names that were renamed in Font Awesome 6 (the version Craft's picker uses).
     * Older projects may have stored v5 names. Every target is checked against Craft's index before it's used, and
     * any v5 name not listed here is reported rather than guessed.
     */
    private const V5_RENAMES = [
        'home' => 'house',
        'times' => 'xmark',
        'times-circle' => 'circle-xmark',
        'search' => 'magnifying-glass',
        'cog' => 'gear',
        'cogs' => 'gears',
        'map-marker-alt' => 'location-dot',
        'map-marker' => 'location-pin',
        'phone-alt' => 'phone-flip',
        'external-link' => 'arrow-up-right-from-square',
        'external-link-alt' => 'up-right-from-square',
        'long-arrow-alt-right' => 'right-long',
        'long-arrow-alt-left' => 'left-long',
        'angle-double-right' => 'angles-right',
        'angle-double-left' => 'angles-left',
        'chevron-circle-right' => 'circle-chevron-right',
        'check-circle' => 'circle-check',
        'info-circle' => 'circle-info',
        'exclamation-triangle' => 'triangle-exclamation',
        'exclamation-circle' => 'circle-exclamation',
        'question-circle' => 'circle-question',
        'user-circle' => 'circle-user',
        'play-circle' => 'circle-play',
        'shopping-cart' => 'cart-shopping',
        'sign-out-alt' => 'right-from-bracket',
        'sign-in-alt' => 'right-to-bracket',
        'calendar-alt' => 'calendar-days',
        'file-alt' => 'file-lines',
        'edit' => 'pen-to-square',
        'trash-alt' => 'trash-can',
    ];

    /** @var array<string,mixed>|null Craft's Font Awesome index (name => data), loaded once. */
    private ?array $faIndex = null;

    public function safeUp(): bool
    {
        // 1) Icon Picker field UIDs, found by type so this works on any project.
        $fieldUids = [];
        foreach (Craft::$app->getProjectConfig()->get('fields') ?? [] as $uid => $config) {
            if (($config['type'] ?? null) === self::ICON_PICKER_TYPE) {
                $fieldUids[] = $uid;
            }
        }
        if (!$fieldUids) {
            echo "    > No Icon Picker fields found; nothing to convert.\n";
            return true;
        }

        // 2) Every layout placement of those fields. Content is keyed by the layout element UID, not the field UID.
        $layoutElementUids = [];
        foreach (Craft::$app->getFields()->getAllLayouts() as $layout) {
            foreach ($layout->getCustomFieldElements() as $element) {
                if (in_array($element->getFieldUid(), $fieldUids, true)) {
                    $layoutElementUids[] = $element->uid;
                }
            }
        }
        echo sprintf("    > %d Icon Picker field(s) in %d layout placement(s).\n", count($fieldUids), count($layoutElementUids));

        // 3) Convert the stored values. The LIKE filter only narrows the scan (every Icon Picker value contains this
        //    key); each row is still decoded and only the matching placements are changed.
        $converted = 0;
        $cleared = 0;
        $problems = [];
        $nonSolid = [];

        $rows = (new Query())
            ->select(['id', 'elementId', 'content'])
            ->from(Table::ELEMENTS_SITES)
            ->where(['like', 'content', 'iconSetHandle']);

        foreach ($rows->each(200, $this->db) as $row) {
            $content = Json::decodeIfJson($row['content']);
            if (!is_array($content)) {
                continue;
            }

            $changed = false;
            foreach ($layoutElementUids as $key) {
                // Only Icon Picker-format values (arrays). Strings are already converted, so re-runs are safe.
                if (!isset($content[$key]) || !is_array($content[$key])) {
                    continue;
                }

                $old = $content[$key];
                $name = $this->convert($old);

                if ($name === null && !empty($old['value'])) {
                    $cleared++;
                    $problems[] = sprintf('element %d: %s "%s"', $row['elementId'], $old['type'] ?? '?', $old['value']);
                } elseif ($name !== null) {
                    $converted++;
                    // The native field has no style; templates default to solid (brands are detected). Note any
                    // regular/light/etc. picks so someone can decide whether a template needs a style override.
                    $style = $this->styleOf((string)$old['value']);
                    if ($style !== null && $style !== 'solid' && $style !== 'brands') {
                        $nonSolid[] = sprintf('element %d: "%s" was %s', $row['elementId'], $name, $style);
                    }
                }

                // Empty Icon Picker values ({"type":null,…}) become null, which the native field treats as "no icon".
                $content[$key] = $name;
                $changed = true;
            }

            if ($changed) {
                // Pass the ARRAY, not a JSON string: `content` is a JSON column, and Yii encodes values for JSON
                // columns itself. A pre-encoded string gets encoded a second time and is stored as a JSON *string*
                // instead of an object, which breaks the element's content (this happened during testing).
                // updateTimestamp false: a storage-format change shouldn't look like an editor edit.
                $this->update(Table::ELEMENTS_SITES, ['content' => $content], ['id' => $row['id']], [], false);
            }
        }

        echo sprintf("    > Converted %d icon value(s).\n", $converted);
        if ($problems) {
            echo sprintf("    > %d value(s) could not be matched to a Font Awesome icon and were cleared (re-pick these):\n", $cleared);
            foreach ($problems as $problem) {
                echo "      - $problem\n";
            }
        }
        if ($nonSolid) {
            echo "    > These were a non-solid style; the native field stores no style, so they render solid by default:\n";
            foreach ($nonSolid as $line) {
                echo "      - $line\n";
            }
        }

        return true;
    }

    public function safeDown(): bool
    {
        echo "    > m261119_160000_icon_picker_to_native_icon cannot be reverted (the old format held data the new one doesn't). Restore a database backup instead.\n";
        return false;
    }

    /**
     * Converts one Icon Picker value to a Font Awesome icon name Craft's picker knows, or null.
     */
    private function convert(array $value): ?string
    {
        // Only Font Awesome ("css") icons map to the native field. SVG uploads/folders and sprites have no
        // equivalent name, so they're reported for an editor to handle (see the Custom icon set note in the docs).
        if (($value['type'] ?? null) !== 'css' || empty($value['value'])) {
            return null;
        }

        // Pick the icon name out of the class string: the last "fa-*" class that isn't a style or helper class.
        $name = null;
        foreach (preg_split('/\s+/', trim((string)$value['value'])) as $class) {
            if (str_starts_with($class, 'fa-') && !in_array($class, self::NON_NAME_CLASSES, true)) {
                $name = substr($class, 3);
            }
        }
        if ($name === null) {
            return null;
        }

        $index = $this->faIndex();
        if (isset($index[$name])) {
            return $name;
        }
        $renamed = self::V5_RENAMES[$name] ?? null;
        return ($renamed !== null && isset($index[$renamed])) ? $renamed : null;
    }

    /**
     * The Font Awesome style a class string asked for (solid, regular, light, thin, duotone, brands), if any.
     */
    private function styleOf(string $classes): ?string
    {
        $map = [
            'fas' => 'solid', 'fa-solid' => 'solid',
            'far' => 'regular', 'fa-regular' => 'regular',
            'fal' => 'light', 'fa-light' => 'light',
            'fat' => 'thin', 'fa-thin' => 'thin',
            'fad' => 'duotone', 'fa-duotone' => 'duotone',
            'fab' => 'brands', 'fa-brands' => 'brands',
        ];
        foreach (preg_split('/\s+/', trim($classes)) as $class) {
            if (isset($map[$class])) {
                return $map[$class];
            }
        }
        return null;
    }

    /**
     * Craft's bundled Font Awesome index: the exact list of names the native Icon field's picker offers.
     */
    private function faIndex(): array
    {
        return $this->faIndex ??= require Craft::getAlias('@app/icons/index.php');
    }
}
