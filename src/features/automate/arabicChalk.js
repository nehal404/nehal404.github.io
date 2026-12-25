// The chalk hand for Arabic: Caveat has no Arabic letters, so they come from Playpen Sans Arabic
// (SIL Open Font License). Its files are only fetched for a design that is written in Arabic.
import w500 from '@fontsource/playpen-sans-arabic/files/playpen-sans-arabic-arabic-500-normal.woff2?url';
import w600 from '@fontsource/playpen-sans-arabic/files/playpen-sans-arabic-arabic-600-normal.woff2?url';
import w700 from '@fontsource/playpen-sans-arabic/files/playpen-sans-arabic-arabic-700-normal.woff2?url';

export const ARABIC_CHALK = 'Halo Arabic';
let loading = null;
export function loadArabicChalk() {
  loading ||= Promise.all(
    [[500, w500], [600, w600], [700, w700]].map(([weight, url]) => {
      const face = new FontFace(ARABIC_CHALK, `url(${url}) format('woff2')`, { weight: String(weight), unicodeRange: 'U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF, U+200C-200F' });
      document.fonts.add(face);
      return face.load();
    }),
  ).catch(() => {});
  return loading;
}
