/**
 * T-PHOTO4a: choose how a picked source photo becomes an 800x533 plate.
 *
 * - Round space objects stay center-padded on black, never cropped.
 * - Narrow photos and wide animal/dinosaur photos (source wider than 1.6)
 *   are fitted whole, never side-cropped.
 * - Fitted photos get an automatic background: the photo's own plain edge
 *   color when the edges are one color, otherwise a blurred, darker copy of
 *   the same photo (never flat parchment bars).
 */

/** Round space objects are center-padded onto black, never cropped (CONTENT_RULES section 8). */
export const ROUND_SPACE_IDS = new Set([
  'sun',
  'planet-earth',
  'solar-eclipse',
  'jupiter-red-spot',
  'neptune-diamond-rain',
  'europa-ocean',
  'black-holes',
  'saturn-rings',
]);

/** Source photos wider than this for animals/dinosaurs are fitted whole. */
export const WIDE_FIT_RATIO = 1.6;

/**
 * Close-up body photos that fill the frame (T-CU2a): skin lines and texture
 * are the subject, with no face or whole body to crop off.
 */
export const COVER_CROP_IDS = new Set(['skin', 'goosebumps']);

/** Animals and dinosaurs wider than 1.6 are never side-cropped. */
export function isWholeAnimalPhoto(article, aspect) {
  if (article?.category !== 'animals' && article?.category !== 'dinosaurs') {
    return false;
  }
  return Number(aspect) > WIDE_FIT_RATIO;
}

/**
 * Returns the plate render choice for one article and candidate.
 * `mode: 'contain'` fits the whole photo; `mode: 'cover'` center-crops it.
 * `fill: 'solid'` uses `background`; `fill: 'auto'` picks plain edge color
 * or a blurred copy of the photo in the canvas step.
 */
export function renderModeFor(article, candidate) {
  if (ROUND_SPACE_IDS.has(article?.id)) {
    return {
      mode: 'contain',
      background: '#000000',
      fill: 'solid',
      anchorY: 0.5,
    };
  }
  const aspect = candidate?.aspect || 1;
  if (!COVER_CROP_IDS.has(article?.id) && (aspect < 1.25 || isWholeAnimalPhoto(article, aspect))) {
    return {
      mode: 'contain',
      background: 'auto',
      fill: 'auto',
      anchorY: 0.2,
    };
  }
  const anchorY =
    article?.category === 'animals' || article?.category === 'dinosaurs'
      ? 0.18
      : article?.category === 'history'
        ? 0.15
        : 0.25;
  return { mode: 'cover', background: '#000000', fill: 'solid', anchorY };
}

/** Builds the attribution `notes` sentence for one rendered plate. */
export function photoNotesFor(renderInfo) {
  if (renderInfo?.mode === 'contain') {
    let widthNote = 'center-padded whole photo, 800x533 WebP';
    if (renderInfo.fill === 'auto') {
      widthNote =
        renderInfo.backgroundKind === 'plain'
          ? 'whole photo on matching plain background, 800x533 WebP'
          : 'whole photo on blurred background, 800x533 WebP';
    } else if (renderInfo.background === '#000000') {
      widthNote = 'whole photo on black background, 800x533 WebP';
    } else if (renderInfo.background === '#FFFFFF') {
      widthNote = 'whole photo on white background, 800x533 WebP';
    }
    return `Real photograph, ${widthNote}, EXIF stripped.`;
  }
  const quality = Math.round((renderInfo?.quality ?? 0.78) * 100);
  return `Real photograph, cropped to 800x533 WebP (quality ${quality}), EXIF stripped.`;
}
