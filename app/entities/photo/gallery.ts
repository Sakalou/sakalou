import type PhotoSwipe from 'photoswipe';
import type { PublicPhoto } from '#shared/types/photo';
import type { LegacyPhotoNode } from '#shared/content/doc';
import { getPhotoVariant } from './lib/sources';

type Source = PublicPhoto | (LegacyPhotoNode['attrs'] & { category: Category; slug: string });
export function slide(source: Source, caption?: string) {
  if ('id' in source) {
    const variant = getPhotoVariant(source);
    return {
      src: mediaUrl(variant.storageKey),
      width: variant.width,
      height: variant.height,
      alt: source.alt,
      caption
    };
  }
  const [w, h] = source.ratio;
  const scale = 2048 / Math.max(w, h);
  return {
    src: photoUrl(source.category, source.slug, source.file),
    width: Math.round(w * scale),
    height: Math.round(h * scale),
    alt: source.alt,
    caption
  };
}
export type Slide = ReturnType<typeof slide>;

export function useGallery() {
  let current: PhotoSwipe | undefined;
  let disposed = false;
  onBeforeUnmount(() => {
    disposed = true;
    current?.destroy();
  });
  return async (pictures: Slide[], dialog?: HTMLDialogElement) => {
    if (!pictures.length || current) return;
    const [{ default: PhotoSwipe }] = await Promise.all([
      import('photoswipe'),
      import('photoswipe/style.css')
    ]);
    if (disposed || current || (dialog && !dialog.open)) return;
    const captionHeight = 52;
    const gallery = new PhotoSwipe({
      dataSource: pictures,
      appendToEl: dialog,
      mainClass: 'not-prose',
      closeTitle: 'Закрыть фотографию',
      zoomTitle: 'Изменить масштаб',
      arrowPrevTitle: 'Предыдущее фото',
      arrowNextTitle: 'Следующее фото',
      errorMsg: 'Не удалось загрузить фотографию',
      showHideAnimationType: 'fade',
      paddingFn: (_, __, index) => ({
        top: 0,
        bottom: pictures[index]?.caption?.trim() ? captionHeight : 0,
        left: 0,
        right: 0
      })
    });
    current = gallery;
    function cancel(event: Event) {
      event.preventDefault();
      gallery.close();
    }
    dialog?.addEventListener('cancel', cancel);
    gallery.on('destroy', () => {
      dialog?.removeEventListener('cancel', cancel);
      current = undefined;
    });
    gallery.on('uiRegister', () =>
      gallery.ui?.registerElement({
        name: 'caption',
        order: 9,
        isButton: false,
        appendTo: 'root',
        onInit(el) {
          el.className =
            'pointer-events-none absolute inset-x-0 bottom-0 mx-auto grid max-w-3xl items-center px-4 text-center text-sm text-white';
          const text = document.createElement('span');
          text.className = 'line-clamp-2';
          el.append(text);
          function alignCaption() {
            const slide = gallery.currSlide;
            if (!slide || !text.textContent) return;
            const bottom = slide.pan.y + slide.height * slide.currZoomLevel;
            el.style.height = Math.max(captionHeight, gallery.viewportSize.y - bottom) + 'px';
          }
          gallery.on('change', () => {
            text.textContent = pictures[gallery.currIndex]?.caption?.trim() ?? '';
            alignCaption();
          });
          gallery.on('zoomPanUpdate', alignCaption);
          gallery.on('resize', alignCaption);
        }
      })
    );
    gallery.init();
  };
}
