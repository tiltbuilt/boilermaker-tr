<?php

  use craft\helpers\App;

  return [
	'*' => [
		'jpegQuality' => 70,
		'webpQuality' => 70,
		'avifQuality' => 70,
		// PERF ("Properly size images" in Lighthouse): Turn off upscaling. Imager's default (true) enlarged
		// images past their original size to fill every width in the named transforms (320–1600px). An 810px
		// upload was served and advertised in srcset at up to 1600w, as files that were heavier but had no extra
		// detail, so browsers picked them and Lighthouse flagged them as oversized. With this off, transforms
		// stop at the original width, and craft.imager.srcset() drops the duplicate widths
		// (e.g. "... 720w, 810w"; tested locally). Width/height attributes in templates still come from the
		// asset, so layout and aspect ratios don't change.
		'allowUpscale' => false,
	],
	'production' => [
		'transformer' => 'servd'		
	],
	'staging' => [
		'transformer' => 'servd'
	],
  ];