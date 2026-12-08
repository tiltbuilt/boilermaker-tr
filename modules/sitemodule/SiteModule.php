<?php

namespace modules\sitemodule;

use Craft;
use craft\events\RegisterComponentTypesEvent;
use craft\services\Fields;
use modules\sitemodule\fields\ColumnLayout;
use modules\sitemodule\fields\RowLayout;
use yii\base\Event;
use yii\base\Module as BaseModule;

/**
 * Site module: project-specific extensions that aren't tied to one plugin.
 *
 * Loaded on every request through config/app.php (`modules` + `bootstrap`), so init() runs early enough for its
 * event listeners to be in place before Craft needs them.
 *
 * Currently registers:
 * - the Column Layout field type (fields/ColumnLayout.php): a column's width, order and alignment per breakpoint,
 *   edited visually. It replaces the per-breakpoint rows of the old columnLayout Matrix on the column entry type.
 * - the Row Layout field type (fields/RowLayout.php): a layout row's column alignment and gutter per breakpoint,
 *   built the same way. It replaces the Layout Settings Matrix on the layout entry type.
 */
class SiteModule extends BaseModule
{
    public function init(): void
    {
        Craft::setAlias('@modules/sitemodule', __DIR__);

        parent::init();

        // FIELD TYPES: makes "Column Layout" available under Settings → Fields → Field Type. Without this listener the
        // class exists but Craft never offers it, and fields of this type (columnLayoutVisual) can't load.
        Event::on(
            Fields::class,
            Fields::EVENT_REGISTER_FIELD_TYPES,
            function (RegisterComponentTypesEvent $event) {
                $event->types[] = ColumnLayout::class;
                // ROW LAYOUT: a layout row's column alignment and gutter per breakpoint (replaces the Layout entry
                // type's Layout Settings Matrix). See fields/RowLayout.php.
                $event->types[] = RowLayout::class;
            }
        );
    }
}
