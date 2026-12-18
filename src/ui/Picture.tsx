import { ROOT } from '../site';

/*
 * A picture made by scripts/optimize-images.py: AVIF first, WebP as the
 * fallback, each with a phone copy, so the browser fetches the smallest file
 * that is sharp at the size shown. Always lazy: nothing that uses this is on
 * the first screen.
 */
export function Picture({
  base,
  alt,
  width,
  height,
  phoneWidth,
  sizes,
}: {
  /** Path under public/ without the extension, e.g. "home/warehouse-floor". */
  base: string;
  alt: string;
  width: number;
  height: number;
  phoneWidth: number;
  sizes: string;
}) {
  const set = (ext: string) => `${ROOT}${base}-phone.${ext} ${phoneWidth}w, ${ROOT}${base}.${ext} ${width}w`;
  return (
    <picture>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img src={`${ROOT}${base}.webp`} alt={alt} loading="lazy" decoding="async" width={width} height={height} />
    </picture>
  );
}
