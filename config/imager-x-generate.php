<?php

return [
   'volumes' => [
	   // PERF/CONFIG FIX: Three names here didn't match the named transforms in imager-x-transforms.php, so those
	   // transforms were never pre-generated on upload: 'contentImageWebp' (actual name 'contentImage-webp'),
	   // 'immage-4/1' (typo for 'image-4/1') and 'thumbnailWebp' (this one does exist, unchanged). The two
	   // mismatches are corrected below.
	   'images' => ['contentImage', 'contentImage-webp', 'image-video', 'image-video-webp', 'image-square', 'image-square-webp', 'image-4/3', 'image-4/3-webp', 'image-3/2', 'image-3/2-webp', 'image-2/1', 'image-2/1-webp', 'image-3/1', 'image-3/1-webp', 'image-4/1', 'image-4/1-webp', 'thumbnail', 'thumbnailWebp'],
   ],

   // SEO: the 'seoImage' entry that was here pre-generated seoGenericImage/seoFacebookImage/seoTwitterImage for the
   // old "SEO - Image" field on Pages. That field was removed in favour of the SEOmatic "SEO" field, which makes its
   // own social image transforms, so there's nothing left for Imager to pre-generate for SEO.
   'fields' => []
];
