<?php

namespace modules\sitemodule\web\assets\rowlayout;

use craft\web\AssetBundle;
use craft\web\assets\cp\CpAsset;
use modules\sitemodule\web\assets\columnlayout\ColumnLayoutAsset;

/**
 * Control panel assets for the Row Layout field (fields/RowLayout.php).
 *
 * Depends on ColumnLayoutAsset for column-layout.css, the shared look of both fields (tabs, panel, buttons, set /
 * inherited states, dark mode). row-layout.css only adds what the Row Layout control has that Column Layout doesn't
 * (the gutter buttons and preview, the tabs' gutter indicator).
 */
class RowLayoutAsset extends AssetBundle
{
    public function init(): void
    {
        $this->sourcePath = __DIR__ . '/dist';
        $this->depends = [CpAsset::class, ColumnLayoutAsset::class];
        $this->js = ['row-layout.js'];
        $this->css = ['row-layout.css'];

        parent::init();
    }
}
