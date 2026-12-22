---
name: unsplash-asset-images
description: "Pick high-quality Unsplash photos for product and design assets (avatars, headshots, portraits, hero backgrounds, abstract wallpapers) and embed them directly in Yuika design files as image shapes via the Unsplash download URL (any width), with the right aspect ratios (1:1, 4:5, 3:4, 16:9, 9:16)."
version: 0.1.0
author: "Meng To (adapted for Yuika)"
license: MIT
metadata:
  yui:
    category: design
    personas: [yui-designer]
    tags: [images, assets, unsplash, stock, stok, foto-stok]
    when_to_use: "finding stock photos for mockups and presentations"
---

# Unsplash Asset Images

Curated Unsplash picks plus a working recipe for using them inside Yuika
design files and mockups. Goal: right image, right ratio, real URL.

## Using in a Yuika design file (the fast path)

Image shapes accept an http(s) `src`. The Unsplash photo page URL does not
work as an image source, but the download endpoint does, at any width:

```
https://unsplash.com/photos/<ID>/download?w=1600
```

`<ID>` is the trailing token of the photo page URL (e.g.
`unsplash.com/photos/landscape-photography-of-mountains-twukN12EN7c` ->
`twukN12EN7c`). It redirects to the Unsplash CDN, which is CORS-friendly,
so canvas renders and PNG exports stay clean.

- design canvas: `image` shape with `src` = download URL, `fit: "cover"`,
  and `width/height` set to the target ratio (e.g. 1600x900 for a 16:9
  hero). Backgrounds: frame fill `image` (cover) works the same way.
- any width from 240 to 3840; pick ~2x the display size for crisp export.
- portraits/avatars: keep the face centered; `circle` clip for avatars.
- HTML mockups (code/): same URL in an `<img>` tag or CSS background.

If you need to explore beyond the curated picks, browse
unsplash.com with the browser tools and copy the photo page URL, then
convert to the download URL as above.

## Ratio cheatsheet

- Avatar: 1:1 (256, 512, 1024)
- Headshot card: 4:5 (800x1000) or 3:4 (900x1200)
- Website hero: 16:9 (1920x1080)
- Mobile wallpaper / story: 9:16 (1080x1920)

## License / safety

- Unsplash images are free to use commercially; no attribution required,
  but including the photographer is good practice.
- Avoid Unsplash+ (premium) images unless the user asks for them.
- Keep only photo page or download URLs; do not link secondary CDNs.

## Curated picks (5 each)

### Avatars (1:1, clean face framing)

1. https://unsplash.com/photos/man-wearing-black-shirt-aoEwuEH7YAs
2. https://unsplash.com/photos/grayscale-photography-of-man-wearing-crew-neck-shirt-jmURdhtm7Ng
3. https://unsplash.com/photos/grayscale-photography-of-woman-with-two-hands-on-her-face--Keh6vLM7w0
4. https://unsplash.com/photos/man-in-black-crew-neck-shirt-QWa0TIUW638
5. https://unsplash.com/photos/man-wearing-black-denim-jacket-near-building-2RFwLL-YX44

### Headshots (4:5 / 3:4, shoulders-up)

1. https://unsplash.com/photos/mans-grey-and-black-shirt-ILip77SbmOE
2. https://unsplash.com/photos/man-facing-on-left-side-co2Nn11OP3k
3. https://unsplash.com/photos/woman-with-blue-eyes-and-black-hair-VLJV46hPLSM
4. https://unsplash.com/photos/woman-with-blonde-hair-and-red-lipstick-8f3yvMdkWJI
5. https://unsplash.com/photos/a-young-woman-poses-with-hands-near-her-face-bF6wuOivk2M

### Editorial portraits (3:4)

1. https://unsplash.com/photos/woman-holding-vintage-camera-to-take-a-picture-O_UK4X6ekgI
2. https://unsplash.com/photos/man-wearing-a-straw-hat-and-maroon-shirt-Rd2UXAg8Zc0
3. https://unsplash.com/photos/brPuA0a0Uuk
4. https://unsplash.com/photos/Plii16U9bOU
5. https://unsplash.com/photos/man-leaning-on-wall-silhouette-2trSyEqR0pA

### Large backgrounds (16:9, wide shots with negative space)

1. https://unsplash.com/photos/landscape-photography-of-mountains-twukN12EN7c
2. https://unsplash.com/photos/a-black-landscape-with-mountains-in-the-background-X93tlrlx5kI
3. https://unsplash.com/photos/a-landscape-with-trees-and-mountains-in-the-background-96mTBTH9MEw
4. https://unsplash.com/photos/mountains-and-a-blue-sky-create-a-picturesque-landscape-fgCR4Yj3CLs
5. https://unsplash.com/photos/landscape-with-milky-way-night-sky-with-stars-on-the-mountain-long-exposure-photograph-with-grain-Vt7Se0uqEpA

### Abstract wallpapers (brand-safe)

1. https://unsplash.com/photos/an-abstract-purple-background-with-a-black-background-5Q9Gf0WSyLk
2. https://unsplash.com/photos/abstract-layered-shapes-with-a-gradient-orange-color-5q4zsTaVN4I
3. https://unsplash.com/photos/abstract-organic-shapes-with-blue-and-yellow-gradients-c0B1HYG6ZK4
4. https://unsplash.com/photos/blue-waves-form-a-soft-abstract-gradient-dYksH3vHorc
5. https://unsplash.com/photos/abstract-purple-waves-on-a-dark-background-ZQSPIiFEMoU

## Choosing well

- prefer clean negative space (room for text overlay)
- avoid busy backgrounds for hero sections
- faces centered, never awkwardly cropped
- one focal image per screen; more becomes noise
