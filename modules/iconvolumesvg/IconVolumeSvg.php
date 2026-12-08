<?php

namespace modules\iconvolumesvg;

use Craft;
use yii\base\Module as BaseModule;
use craft\elements\Asset;
use craft\events\ModelEvent; // Changed to ModelEvent
use craft\events\GenerateTransformEvent; // Import the transform event class
use craft\events\RegisterIconSetsEvent; // ICONS: for registering the Uploaded Icons set
use craft\services\Icons; // ICONS: the service that collects icon sets for the Icon field
use craft\web\View; // CONTROL PANEL: registers the Button Box swatch CSS fix
use modules\iconvolumesvg\icons\VolumeIconSet; // ICONS: icon set backed by the Icons volume
use modules\iconvolumesvg\twig\FontAwesomeTwigExtension; // ICONS: faSvg() Twig function for inline Font Awesome SVGs
use yii\base\Event;

/**
 * IconVolumeSvg module
 *
 * @method static IconVolumeSvg getInstance()
 */
class IconVolumeSvg extends BaseModule
{
    public function init(): void
    {
        Craft::setAlias('@modules/iconvolumesvg', __DIR__);

        // Set the controllerNamespace based on whether this is a console or web request
        if (Craft::$app->request->isConsoleRequest) {
            $this->controllerNamespace = 'modules\\iconvolumesvg\\console\\controllers';
        } else {
            $this->controllerNamespace = 'modules\\iconvolumesvg\\controllers';
        }

        parent::init();

        Event::on(
            Asset::class,
            Asset::EVENT_BEFORE_SAVE,
            function (ModelEvent $event) { // Use ModelEvent typehint
                /** @var Asset $asset */
                $asset = $event->sender;

                // 1. Specify the volume handle you want to target
                $targetVolumeHandle = 'icons'; 

                // 2. Specify allowed extensions (lowercase)
                $allowedExtensions = ['svg'];

                // Fetch the asset's volume to check its handle
                $volume = $asset->getVolume();

                if ($volume && $volume->handle === $targetVolumeHandle) {
                    $extension = strtolower($asset->getExtension());

                    if (!in_array($extension, $allowedExtensions, true)) {
                        // Attach the validation error directly to the element
                        $asset->addError('filename', 'This file extension is not allowed in this volume.');
                        
                        // Cancel the save operation cleanly in Craft 5
                        $event->isValid = false;
                    }
                }
            }
        );

        // ICONS: faSvg(name, style) for Twig: inline Font Awesome SVG markup from the packed per-style data files the
        // build writes to web/dist/fa (see icons/FontAwesomeSvgs.php). gMacros.faIcon uses it.
        Craft::$app->getView()->registerTwigExtension(new FontAwesomeTwigExtension());

        // ICONS: Offer the SVGs uploaded to the Icons volume as an "Uploaded Icons" set in Craft's native Icon field,
        // next to Font Awesome and the "Custom" set (src/public/svg). Stored values look like `uploads:client-logo`.
        // The set reads the volume through Craft's filesystem layer, so it works with cloud storage (Servd) too.
        // How it works is explained in icons/VolumeIconSet.php. To offer it in a field, tick "Uploaded Icons"
        // under the field's Icon Sets setting (the boilerplate's Icon field has it on).
        Event::on(
            Icons::class,
            Icons::EVENT_REGISTER_ICON_SETS,
            function (RegisterIconSetsEvent $event) {
                $event->iconSets[] = new VolumeIconSet([
                    'handle' => 'uploads',
                    'name' => 'Uploaded Icons',
                    'volumeHandle' => 'icons', // same volume the SVG-only upload rule above targets
                ]);
            }
        );

        Event::on(
            Asset::class,
            Asset::EVENT_BEFORE_GENERATE_TRANSFORM,
            function (GenerateTransformEvent $event) {
                /** @var Asset $asset */
                $asset = $event->asset; // The asset requested
                $targetVolumeHandle = 'icons'; 

                if ($asset) {
                    $volume = $asset->getVolume();
                    
                    if ($volume && $volume->handle === $targetVolumeHandle) {
                        // Point the transform URL straight to the original file path
                        // This instructs Craft to skip generation and use the source file instead
                        $event->url = $asset->getUrl();
                    }
                }
            }
        );

        // CONTROL PANEL: Button Box swatch fix. In a Visual Choice field shown as swatches, Button Box draws colour
        // options as 48×32px boxes (.buttonbox-visual__surface) but image options as squares
        // (.buttonbox-visual__image-wrap, 48×48 at the default "auto" image size), and there's no setting for a
        // 48×32 image. So an image option, like the checkerboard "Transparent" option in the Color Picker field,
        // looked bigger than the colour swatches and pushed its label down.
        // This sizes image options in swatch view exactly like the colour swatches (same box, hairline border and
        // corners), so they line up. It only applies at the "auto" image size, so choosing Small/Medium/Large in a
        // field's settings still works. Control panel requests only; nothing is added to the front end.
        // SCOPE: only fields that ALSO have solid colour swatches (:has(.buttonbox-visual__surface--solid)), i.e. the
        // Color Picker field in every layout placement (bgColor, textColor, headlineColor…) and any field cloned from
        // it. Image-only swatch fields such as Color Scheme (one preview image per scheme) are not affected, so they
        // keep Button Box's own image sizing. (It can't target the field by handle: Craft only puts the placement's
        // handle on the wrapper, e.g. #bgColor-field, not the underlying field.)
        if (!Craft::$app->getRequest()->getIsConsoleRequest() && Craft::$app->getRequest()->getIsCpRequest()) {
            Event::on(
                View::class,
                View::EVENT_BEFORE_RENDER_PAGE_TEMPLATE,
                function () {
                    Craft::$app->getView()->registerCss(
                        '.buttonbox-visual--swatch.buttonbox-visual--images-auto:has(.buttonbox-visual__surface--solid) .buttonbox-visual__image-wrap {' .
                        ' inline-size: 48px; block-size: 32px; border: 1px solid var(--border-hairline); }'
                    );
                }
            );
        }
    }

}
