<?php

namespace modules\sitemodule\web\assets\splitlayout;

use craft\web\AssetBundle;
use craft\web\assets\cp\CpAsset;
use modules\sitemodule\web\assets\columnlayout\ColumnLayoutAsset;

/**
 * Control panel assets for the Split Layout field (fields/SplitLayout.php).
 *
 * Depends on ColumnLayoutAsset for column-layout.css, the shared look of the layout fields (tabs, panel, buttons,
 * width ruler, set / inherited states, dark mode). split-layout.css only adds what this control has that the others
 * don't (the frame buttons and the 3×3 media position grid).
 */
class SplitLayoutAsset extends AssetBundle
{
    public function init(): void
    {
        $this->sourcePath = __DIR__ . '/dist';
        $this->depends = [CpAsset::class, ColumnLayoutAsset::class];
        $this->js = ['split-layout.js'];
        $this->css = ['split-layout.css'];

        parent::init();
    }
}
