<?php

namespace modules\iconvolumesvg;

use Craft;
use yii\base\Module as BaseModule;
use craft\elements\Asset;
use craft\events\ModelEvent; // Changed to ModelEvent
use craft\events\GenerateTransformEvent; // Import the transform event class
use craft\events\RegisterIconSetsEvent; // ICONS: for registering the Uploaded Icons set
use craft\services\Icons; // ICONS: the service that collects icon sets for the Icon field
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
    }

}
