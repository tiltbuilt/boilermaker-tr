<?php

namespace modules\sitemodule\fields;

use Craft;
use craft\base\ElementInterface;
use craft\base\Field;
use craft\base\PreviewableFieldInterface;
use craft\helpers\Cp;
use craft\helpers\Html;
use craft\helpers\Json;
use modules\sitemodule\fields\data\SplitLayoutData;
use modules\sitemodule\web\assets\splitlayout\SplitLayoutAsset;
use yii\db\Schema;

/**
 * Layout of a split section (Side by Side Media: content on one side, full-bleed media on the other), per breakpoint,
 * edited visually.
 *
 * Replaces the Side by Side Media section's Content Position - Small Devices lightswitch, Content Column Layout
 * matrix, Image/Video Settings matrices and its Frame Aspect Ratio / Media Aspect Ratio / Media Position fields with
 * one control, built like the Column Layout and Row Layout fields: a tab per breakpoint (Phone, then Tablet and up),
 * values inherited from smaller breakpoints, reset with undo. The value object (SplitLayoutData) documents what each
 * setting does. UI: web/assets/splitlayout/dist/split-layout.js, styled by the shared column-layout.css.
 */
class SplitLayout extends Field implements PreviewableFieldInterface
{
    /** Icons for the alignment and side buttons. */
    private const UI_ICONS = [
        'start' => 'objects-align-top',
        'center' => 'objects-align-center-vertical',
        'end' => 'objects-align-bottom',
        'left' => 'arrow-left',
        'right' => 'arrow-right',
    ];

    public static function displayName(): string
    {
        return Craft::t('site', 'Split Layout');
    }

    public static function icon(): string
    {
        return 'table-columns';
    }

    public static function phpType(): string
    {
        return SplitLayoutData::class;
    }

    public static function dbType(): string
    {
        return Schema::TYPE_JSON;
    }

    public function normalizeValue(mixed $value, ?ElementInterface $element): mixed
    {
        if ($value instanceof SplitLayoutData) {
            return $value;
        }

        if (is_string($value)) {
            $value = Json::decodeIfJson($value);
        }

        return new SplitLayoutData(is_array($value) ? $value : []);
    }

    public function serializeValue(mixed $value, ?ElementInterface $element): mixed
    {
        return $value instanceof SplitLayoutData && !$value->isEmpty() ? $value->toArray() : null;
    }

    public function isValueEmpty(mixed $value, ElementInterface $element): bool
    {
        return !$value instanceof SplitLayoutData || $value->isEmpty();
    }

    protected function inputHtml(mixed $value, ?ElementInterface $element, bool $inline): string
    {
        /** @var SplitLayoutData $value */
        $view = Craft::$app->getView();
        $view->registerAssetBundle(SplitLayoutAsset::class);

        $id = $this->getInputId();
        $devices = [];

        foreach (SplitLayoutData::BREAKPOINTS as $bp) {
            $device = ColumnLayout::DEVICES[$bp];
            $devices[$bp] = [
                'icon' => Cp::iconSvg($bp === 'df' ? 'mobile-screen' : $device['icon']),
                // The default breakpoint is phones here: the only size where the two sides stack
                'name' => Craft::t('site', $bp === 'df' ? 'Phone' : $device['name']),
                'min' => $bp === 'df' ? Craft::t('site', 'stacked') : $device['min'],
                'label' => Craft::t('site', $bp === 'df' ? 'Phones: content and media stacked' : $device['label']),
                'rotate' => false,
            ];
        }

        $config = [
            'breakpoints' => SplitLayoutData::BREAKPOINTS,
            'devices' => $devices,
            'frames' => SplitLayoutData::FRAMES,
            'positions' => SplitLayoutData::POSITIONS,
            'minWidth' => SplitLayoutData::MIN_WIDTH,
            'maxWidth' => SplitLayoutData::MAX_WIDTH,
            'defaults' => SplitLayoutData::DEFAULTS,
            'icons' => array_map(fn(string $icon) => Cp::iconSvg($icon), self::UI_ICONS),
        ];

        $view->registerJs(sprintf(
            'new Craft.SplitLayoutField(%s, %s);',
            Json::encode($view->namespaceInputId($id)),
            Json::encode($config),
        ));

        // `column-layout-field` too, so the shared Column Layout styles (tabs, panel, buttons) apply
        return Html::tag('div',
            Html::hiddenInput($this->handle, Json::encode((object)$value->toArray()), ['class' => 'split-layout-field__value']) .
            Html::tag('div', '', ['class' => 'split-layout-field__ui']),
            ['id' => $id, 'class' => 'column-layout-field split-layout-field']
        );
    }

    public function getStaticHtml(mixed $value, ElementInterface $element): string
    {
        return $this->getPreviewHtml($value, $element) ?: Html::tag('p', Craft::t('site', 'Default layout'), ['class' => 'light']);
    }

    public function getPreviewHtml(mixed $value, ElementInterface $element): string
    {
        return $value instanceof SplitLayoutData && !$value->isEmpty() ? Html::encode($value->getSummary()) : '';
    }
}
