<?php

namespace modules\sitemodule\fields;

use Craft;
use craft\base\ElementInterface;
use craft\base\Field;
use craft\base\PreviewableFieldInterface;
use craft\helpers\Cp;
use craft\helpers\Html;
use craft\helpers\Json;
use modules\sitemodule\fields\data\ColumnLayoutData;
use modules\sitemodule\web\assets\columnlayout\ColumnLayoutAsset;
use yii\db\Schema;

/**
 * A column's width (out of 12), order and vertical alignment, per breakpoint, edited visually.
 * Replaces the per-breakpoint rows of the columnLayout Matrix with one compact control.
 */
class ColumnLayout extends Field implements PreviewableFieldInterface
{
    /**
     * Tab content per breakpoint: Craft (Font Awesome) icon, name, minimum width and the longer label
     * used in tooltips and settings. Widths match --breakpoint-* in src/css/app-theme-global.css.
     * `rotate` turns the icon sideways (a phone in landscape).
     * ROW LAYOUT: public (was private) so the Row Layout field (RowLayout.php) shows the same tabs; one list to edit
     * if a project's breakpoints differ.
     */
    public const DEVICES = [
        'df' => ['icon' => 'laptop-mobile', 'name' => 'All sizes', 'min' => 'base', 'label' => 'Default: all screen sizes'],
        'xs' => ['icon' => 'mobile-screen', 'name' => 'Phone', 'min' => '320+', 'label' => 'xs: 320px and up'],
        'sm' => ['icon' => 'mobile-screen', 'name' => 'Large phone', 'min' => '640+', 'label' => 'sm: 640px and up', 'rotate' => true],
        'md' => ['icon' => 'tablet-screen', 'name' => 'Tablet', 'min' => '768+', 'label' => 'md: 768px and up'],
        'lg' => ['icon' => 'laptop', 'name' => 'Laptop', 'min' => '1024+', 'label' => 'lg: 1024px and up'],
        'xl' => ['icon' => 'display', 'name' => 'Desktop', 'min' => '1280+', 'label' => 'xl: 1280px and up'],
        '2xl' => ['icon' => 'tv', 'name' => 'Large screen', 'min' => '1536+', 'label' => '2xl: 1536px and up'],
    ];

    /** Icons for the alignment buttons and the order controls. */
    private const UI_ICONS = [
        'start' => 'objects-align-top',
        'center' => 'objects-align-center-vertical',
        'end' => 'objects-align-bottom',
        'stretch' => 'arrows-up-down',
        'minus' => 'minus',
        'plus' => 'plus',
        'clear' => 'xmark',
    ];

    /** Breakpoints shown in the editor, besides the default. */
    public array $breakpoints = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];

    public static function displayName(): string
    {
        return Craft::t('site', 'Column Layout');
    }

    public static function icon(): string
    {
        return 'table-columns';
    }

    public static function phpType(): string
    {
        return ColumnLayoutData::class;
    }

    public static function dbType(): string
    {
        return Schema::TYPE_JSON;
    }

    public function __construct($config = [])
    {
        // Keep only known breakpoints, in breakpoint order
        if (isset($config['breakpoints']) && is_array($config['breakpoints'])) {
            $config['breakpoints'] = array_values(array_intersect(ColumnLayoutData::BREAKPOINTS, $config['breakpoints']));
        }

        parent::__construct($config);
    }

    public function getSettingsHtml(): ?string
    {
        $options = [];

        foreach (array_slice(ColumnLayoutData::BREAKPOINTS, 1) as $bp) {
            $options[] = ['label' => Craft::t('site', self::DEVICES[$bp]['label']), 'value' => $bp];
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
        if ($value instanceof ColumnLayoutData) {
            return $value;
        }

        if (is_string($value)) {
            $value = Json::decodeIfJson($value);
        }

        return new ColumnLayoutData(is_array($value) ? $value : []);
    }

    public function serializeValue(mixed $value, ?ElementInterface $element): mixed
    {
        return $value instanceof ColumnLayoutData && !$value->isEmpty() ? $value->toArray() : null;
    }

    public function isValueEmpty(mixed $value, ElementInterface $element): bool
    {
        return !$value instanceof ColumnLayoutData || $value->isEmpty();
    }

    protected function inputHtml(mixed $value, ?ElementInterface $element, bool $inline): string
    {
        /** @var ColumnLayoutData $value */
        $view = Craft::$app->getView();
        $view->registerAssetBundle(ColumnLayoutAsset::class);

        $id = $this->getInputId();
        $breakpoints = array_merge(['df'], $this->breakpoints);
        $devices = [];

        foreach ($breakpoints as $bp) {
            $device = self::DEVICES[$bp];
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
            'maxOrder' => $this->orderLimit($value, $element),
            'alignments' => ColumnLayoutData::ALIGNMENTS,
            'icons' => array_map(fn(string $icon) => Cp::iconSvg($icon), self::UI_ICONS),
        ];

        $view->registerJs(sprintf(
            'new Craft.ColumnLayoutField(%s, %s);',
            Json::encode($view->namespaceInputId($id)),
            Json::encode($config),
        ));

        return Html::tag('div',
            Html::hiddenInput($this->handle, Json::encode((object)$value->toArray()), ['class' => 'column-layout-field__value']) .
            Html::tag('div', '', ['class' => 'column-layout-field__ui']),
            ['id' => $id, 'class' => 'column-layout-field']
        );
    }

    /**
     * Highest number the order stepper allows (First and Last are always available). It's the Max
     * Entries of the Matrix holding this column (the row's Columns field), so there's a position for
     * every column the row can have. Without a limit it falls back to ColumnLayoutData::MAX_ORDER.
     * A saved value above the limit raises it, so the value isn't clamped away if the limit drops.
     */
    private function orderLimit(ColumnLayoutData $value, ?ElementInterface $element): int
    {
        $container = $element && method_exists($element, 'getField') ? $element->getField() : null;
        $max = $container?->maxEntries ?? null;
        $max = $max ? min((int)$max, ColumnLayoutData::MAX_ORDER) : ColumnLayoutData::MAX_ORDER;

        foreach ($value->toArray() as $set) {
            if (isset($set['o']) && ctype_digit($set['o'])) {
                $max = max($max, (int)$set['o']);
            }
        }

        return $max;
    }

    public function getStaticHtml(mixed $value, ElementInterface $element): string
    {
        return $this->getPreviewHtml($value, $element) ?: Html::tag('p', Craft::t('site', 'Full width'), ['class' => 'light']);
    }

    public function getPreviewHtml(mixed $value, ElementInterface $element): string
    {
        return $value instanceof ColumnLayoutData && !$value->isEmpty() ? Html::encode($value->getSummary()) : '';
    }
}
