<?php

namespace modules\iconvolumesvg\twig;

use modules\iconvolumesvg\icons\FontAwesomeSvgs;
use Twig\Extension\AbstractExtension;
use Twig\TwigFunction;

/**
 * Adds faSvg(name, style) to Twig: the inline SVG markup for a Font Awesome icon, or '' if it doesn't exist.
 * gMacros.faIcon uses it; templates should normally call faIcon rather than this directly. See FontAwesomeSvgs.
 */
class FontAwesomeTwigExtension extends AbstractExtension
{
    public function getFunctions(): array
    {
        return [
            // is_safe html: the markup comes from Font Awesome's own SVG files (trusted, packed at build time)
            new TwigFunction('faSvg', [FontAwesomeSvgs::class, 'svg'], ['is_safe' => ['html']]),
        ];
    }
}
