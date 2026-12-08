<?php

namespace modules\sitemodule\fields;

use Craft;
use craft\base\ElementInterface;
use craft\base\Field;
use craft\base\PreviewableFieldInterface;
use craft\helpers\Cp;
use craft\helpers\Html;
use craft\helpers\Json;
use modules\sitemodule\fields\data\RowLayoutData;
use modules\sitemodule\web\assets\rowlayout\RowLayoutAsset;
use yii\db\Schema;

/**
 * A layout row's column alignment and gutter per breakpoint, edited visually.
 *
 * Replaces the Layout entry type's Layout Settings Matrix (Device Size / Vertical Alignment / Gutter Size rows) with
 * one control, built like the Column Layout field (ColumnLayout.php): a tab per breakpoint, values inherited from
 * smaller breakpoints, reset with undo. The editor UI is web/assets/rowlayout/dist/row-layout.js; it reuses the
 * Column Layout field's styles (column-layout.css) so the two controls look the same.
 */
class RowLayout extends Field implements PreviewableFieldInterface
{
    /** Icons for the alignment buttons. Same as the Column Layout field's. */
    private const UI_ICONS = [
        'start' => 'objects-align-top',
        'center' => 'objects-align-center-vertical',
        'end' => 'objects-align-bottom',
        'stretch' => 'arrows-up-down',
    ];

    /** Breakpoints shown in the editor, besides the default. */
    public array $breakpoints = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];

    public static function displayName(): string
    {
        return Craft::t('site', 'Row Layout');
    }

    public static function icon(): string
    {
        return 'grip-lines-vertical';
    }

    public static function phpType(): string
    {
        return RowLayoutData::class;
    }

    public static function dbType(): string
    {
        return Schema::TYPE_JSON;
    }

    public function __construct($config = [])
    {
        // Keep only known breakpoints, in breakpoint order
        if (isset($config['breakpoints']) && is_array($config['breakpoints'])) {
            $config['breakpoints'] = array_values(array_intersect(RowLayoutData::BREAKPOINTS, $config['breakpoints']));
        }

        parent::__construct($config);
    }

    public function getSettingsHtml(): ?string
    {
        $options = [];

        foreach (array_slice(RowLayoutData::BREAKPOINTS, 1) as $bp) {
            $options[] = ['label' => Craft::t('site', ColumnLayout::DEVICES[$bp]['label']), 'value' => $bp];
        }

        return Cp::checkboxSelectFieldHtml([
            'label' => Craft::t('site', 'Breakpoints'),
            'instructions' => Craft::t('site', 'Breakpoints editors can set. The default (no prefix) is always shown.'),
            'id' => 'breakpoints',
            'name' => 'breakpoints',
            'options' => $options,
            'values' => $this->breakpoints,
        ]);
    }

    public function normalizeValue(mixed $value, ?ElementInterface $element): mixed
    {
        if ($value instanceof RowLayoutData) {
            return $value;
        }

        if (is_string($value)) {
            $value = Json::decodeIfJson($value);
        }

        return new RowLayoutData(is_array($value) ? $value : []);
    }

    public function serializeValue(mixed $value, ?ElementInterface $element): mixed
    {
        return $value instanceof RowLayoutData && !$value->isEmpty() ? $value->toArray() : null;
    }

    public function isValueEmpty(mixed $value, ElementInterface $element): bool
    {
        return !$value instanceof RowLayoutData || $value->isEmpty();
    }

    protected function inputHtml(mixed $value, ?ElementInterface $element, bool $inline): string
    {
        /** @var RowLayoutData $value */
        $view = Craft::$app->getView();
        $view->registerAssetBundle(RowLayoutAsset::class);

        $id = $this->getInputId();
        $breakpoints = array_merge(['df'], $this->breakpoints);
        $devices = [];

        foreach ($breakpoints as $bp) {
            $device = ColumnLayout::DEVICES[$bp];
            $devices[$bp] = [
                'icon' => Cp::iconSvg($device['icon']),
                'name' => Craft::t('site', $device['name']),
                'min' => $device['min'],
                'label' => Craft::t('site', $device['label']),
                'rotate' => $device['rotate'] ?? false,
            ];
        }

        $config = [
            'breakpoints' => $breakpoints,
            'devices' => $devices,
            'alignments' => RowLayoutData::ALIGNMENTS,
            'gutters' => RowLayoutData::GUTTERS,
            'defaults' => ['a' => RowLayoutData::DEFAULT_ALIGNMENT, 'g' => RowLayoutData::DEFAULT_GUTTER],
            'icons' => array_map(fn(string $icon) => Cp::iconSvg($icon), self::UI_ICONS),
        ];

        $view->registerJs(sprintf(
            'new Craft.RowLayoutField(%s, %s);',
            Json::encode($view->namespaceInputId($id)),
            Json::encode($config),
        ));

        // `column-layout-field` too, so the shared Column Layout styles (tabs, panel, buttons) apply
        return Html::tag('div',
            Html::hiddenInput($this->handle, Json::encode((object)$value->toArray()), ['class' => 'row-layout-field__value']) .
            Html::tag('div', '', ['class' => 'row-layout-field__ui']),
            ['id' => $id, 'class' => 'column-layout-field row-layout-field']
        );
    }

    public function getStaticHtml(mixed $value, ElementInterface $element): string
    {
        return $this->getPreviewHtml($value, $element) ?: Html::tag('p', Craft::t('site', 'Default layout'), ['class' => 'light']);
    }

    public function getPreviewHtml(mixed $value, ElementInterface $element): string
    {
        return $value instanceof RowLayoutData && !$value->isEmpty() ? Html::encode($value->getSummary()) : '';
    }
}
