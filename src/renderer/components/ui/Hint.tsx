import React from 'react';
import { color, fontSize } from './tokens';

export const hintStyle: React.CSSProperties = { color: color.textMuted, fontSize: fontSize.sm, lineHeight: 1.4 };

type Props = React.HTMLAttributes<HTMLElement> & {
  /** Element to render; a div by default (a span inside a row or a label). */
  as?: 'div' | 'span' | 'p';
};

/** Muted helper text under or beside a control: the one hint grey and size. */
export default function Hint({ as: Tag = 'div', style, ...rest }: Props) {
  return <Tag style={{ ...hintStyle, ...style }} {...rest} />;
}
