import { renderAsync } from '@react-email/render';
import { createElement, Fragment } from 'react';
import { Maily } from '@maily-to/render';
import { sanitizeRichText } from '@/lib/safety';
import type { RichNode } from '@/types/campaign';
import { emailTokens as t } from '@/lib/tokens/email';
const fontSize = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 8 && value <= 72 ? value : undefined;
export async function renderRichBody(body: RichNode, color: string = t.colors.text) {
  const clean = sanitizeRichText(body), markers: { open: string; close: string; size: number }[] = [];
  let prefix = 'GRANISTONE_FONT_SIZE_';
  while (JSON.stringify(clean).includes(prefix)) prefix += 'X';
  const marked = (node: RichNode): RichNode => {
    if (node.type === 'text') {
      const size = node.marks?.find(mark => mark.type === 'fontSize')?.attrs?.size;
      if (fontSize(size) !== undefined) {
        const index = markers.length, open = `${prefix}${index}_OPEN`, close = `${prefix}${index}_CLOSE`;
        markers.push({ open, close, size: fontSize(size)! });
        return { ...node, text: open + (node.text ?? '') + close, marks: node.marks?.filter(mark => mark.type !== 'fontSize') };
      }
    }
    return { ...node, ...(node.content ? { content: node.content.map(marked) } : {}) };
  };
  const renderer = new Maily(marked(clean));
  renderer.setTheme({ colors: { paragraph: color }, fontSize: { paragraph: `${t.body}px` } });
  let html = (await renderAsync(createElement(Fragment, null, ...renderer.children()))).replace(/<!DOCTYPE[^>]*>/gi, '');
  for (const marker of markers) html = html.split(marker.open).join(`<span style="font-size:${marker.size}px">`).split(marker.close).join('</span>');
  return html;
}
