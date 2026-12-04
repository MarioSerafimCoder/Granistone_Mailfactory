import bundledLogo from '@/public/brand/granistone-logo.png';

export function recoverPreviewLogo(image: HTMLImageElement | null) {
  if (image?.complete && !image.naturalWidth && image.getAttribute('src') !== bundledLogo.src) {
    image.src = bundledLogo.src;
  }
}
