<?php

return [
	'contentImage' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'contentImage-webp' => [
		'transforms' => 'contentImage',
		'defaults' => [
			'format' => 'webp',
		]
	],
	// CONTENT IMAGE 2400: uncropped like contentImage, but up to 2400px wide (contentImage stops at 1600). For any image
	// that can be drawn wider than ~1600px on high-density screens: large full-width images, or images scaled to COVER
	// a frame, which are drawn wider than their box when the frame is squarer than the photo. First used by the Side by
	// Side Media section (a 16:9 photo in a 390px square frame on a 3x phone needs ~2080px).
	// Steps of 160px keep the number of generated sizes (14) close to contentImage's 13.
	// With allowUpscale off (imager-x.php) an image is never enlarged past its original width, so the larger sizes
	// only apply to images uploaded at that size or bigger.
	// Usage: craft.imagerx.transformImage(asset, 'contentImage-2400' ~ (useWebp ? '-webp' : ''))
	'contentImage-2400' => [
		'transforms' => [
			['width' => 320],
			['width' => 2400],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 160,
		]
	],
	'contentImage-2400-webp' => [
		'transforms' => 'contentImage-2400',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-video' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 16/9			
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-video-webp' => [
		'transforms' => 'image-video',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-4/3' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 4/3			
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-4/3-webp' => [
		'transforms' => 'image-4/3',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-3/2' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 3/2			
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-3/2-webp' => [
		'transforms' => 'image-3/2',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-2/1' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 2/1			
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-2/1-webp' => [
		'transforms' => 'image-2/1',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-3/1' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 3/1
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-3/1-webp' => [
		'transforms' => 'image-3/1',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-4/1' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 4/1
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-4/1-webp' => [
		'transforms' => 'image-4/1',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'image-square' => [
		'transforms' => [
			['width' => 320],			
			['width' => 1600],
		],
		'defaults' => [
			'webpQuality' => 70,
			'jpegQuality' => 70,
			'ratio' => 1/1
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'image-square-webp' => [
		'transforms' => 'image-square',
		'defaults' => [
			'format' => 'webp',
		]
	],
	'thumbnail' => [
		'transforms' => [
			['width' => 200],			
			['width' => 640],			
		],
		'defaults' => [
			'ratio' => 3/2
		],
		'configOverrides' => [
			'fillTransforms' => true,
			'fillInterval' => 100,
		]
	],
	'thumbnailWebp' => [
		'transforms' => 'thumbnail',
		'defaults' => [
			'format' => 'webp',
		]
	],	
	'seoGenericImage' => [
		'transforms' => [
			['width' => 200],
			['width' => 400],
			['width' => 600],
		],
		'defaults' => [
			'ratio' => 16/9,			
		],		
	],
	'seoFacebookImage' => [
		'transforms' => [
			['width' => 300],
			['width' => 600],
			['width' => 1200],
		],
		'defaults' => [
			'ratio' => 300/157,			
		]
	],
	'seoTwitterImage' => [
		'transforms' => [
			['width' => 300],
			['width' => 600],
			['width' => 1200],			
		],
		'defaults' => [
			'ratio' => 2/1,			
		]
	]
];