<?php

namespace modules\sitemodule\web\assets\columnlayout;

use craft\web\AssetBundle;
use craft\web\assets\cp\CpAsset;

class ColumnLayoutAsset extends AssetBundle
{
    public function init(): void
    {
        $this->sourcePath = __DIR__ . '/dist';
        $this->depends = [CpAsset::class];
        $this->js = ['column-layout.js'];
        $this->css = ['column-layout.css'];

        parent::init();
    }
}
