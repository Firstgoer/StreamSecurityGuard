import React from 'react';
import { color, fontSize, space } from './tokens';

export const sectionTitleStyle: React.CSSProperties = {
  color: color.textMuted, fontSize: fontSize.xs, textTransform: 'uppercase', letterSpacing: 1, marginBottom: space.md,
};

/** Small uppercase grey heading over a group of controls (Settings sections, Help columns). */
export default function SectionTitle({ style, ...rest }: React.ComponentProps<'div'>) {
  return <div style={{ ...sectionTitleStyle, ...style }} {...rest} />;
}
