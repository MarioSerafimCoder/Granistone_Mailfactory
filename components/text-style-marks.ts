import { Mark } from '@tiptap/core';
import { emailFontFamilies } from '@/lib/safety';

export const fontSizeValue = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 8 && value <= 72 ? value : undefined;
export const fontFamilyValue = (value: unknown) =>
  typeof value === 'string' && Object.hasOwn(emailFontFamilies, value) ? value : undefined;

const FontSize = Mark.create({
  name: 'fontSize',
  addAttributes() {
    return { size: {
      default: null,
      parseHTML: (element: HTMLElement) => fontSizeValue(Number.parseInt(element.style.fontSize, 10)),
      renderHTML: ({ size }: { size?: unknown }) => fontSizeValue(size) ? { style: `font-size:${size}px` } : {},
    } };
  },
  parseHTML() { return [{ tag: 'span[style*="font-size"]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', HTMLAttributes, 0]; },
});

const FontFamily = Mark.create({
  name: 'fontFamily',
  addAttributes() {
    return { family: {
      default: null,
      parseHTML: (element: HTMLElement) => fontFamilyValue(element.getAttribute('data-font-family')),
      renderHTML: (attributes: { family?: unknown }) => {
        const family = fontFamilyValue(attributes.family);
        return family ? { 'data-font-family': family, style: `font-family:${emailFontFamilies[family]}` } : {};
      },
    } };
  },
  parseHTML() { return [{ tag: 'span[data-font-family]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', HTMLAttributes, 0]; },
});

const LineHeight = Mark.create({
  name: 'lineHeight',
  addAttributes() {
    return { height: {
      default: null,
      parseHTML: (element: HTMLElement) => Number(element.style.lineHeight) || null,
      renderHTML: (attributes: { height?: unknown }) => {
        const height = Number(attributes.height);
        return height >= 1 && height <= 2.5 ? { style: `line-height:${height}` } : {};
      },
    } };
  },
  parseHTML() { return [{ tag: 'span[style*="line-height"]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', HTMLAttributes, 0]; },
});

export const textStyleMarks = [FontSize, FontFamily, LineHeight];
