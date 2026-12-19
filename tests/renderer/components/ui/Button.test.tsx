/**
 * @jest-environment jsdom
 */
import React, { createRef } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button, IconButton, buttonStyle } from '../../../../src/renderer/components/ui';

describe('Button', () => {
  it('is a type="button" secondary md button by default and clicks', () => {
    const onClick = jest.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn.style.background).toBe('rgb(31, 41, 55)'); // surface
    expect(btn.style.fontSize).toBe('13px');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['primary', 'rgb(79, 70, 229)'],
    ['secondary', 'rgb(31, 41, 55)'],
    ['quiet', 'rgb(55, 65, 81)'],
    ['danger', 'rgb(220, 38, 38)'],
  ] as const)('%s variant has its own fill', (variant, bg) => {
    render(<Button variant={variant}>Go</Button>);
    expect(screen.getByRole('button').style.background).toBe(bg);
  });

  it('sm is smaller than md', () => {
    expect(buttonStyle('quiet', 'sm').fontSize).toBe(12);
    expect(buttonStyle('quiet', 'md').fontSize).toBe(13);
    expect(buttonStyle()).toMatchObject({ padding: '6px 14px', cursor: 'pointer' });
  });

  it('disabled: dimmed, default cursor, no click', () => {
    const onClick = jest.fn();
    render(<Button variant="primary" disabled onClick={onClick}>Go</Button>);
    const btn = screen.getByRole('button');
    expect(btn).toBeDisabled();
    expect(btn.style.opacity).toBe('0.4');
    expect(btn.style.cursor).toBe('default');
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('merges style last and forwards ref and other props', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref} type="submit" style={{ flex: 1 }} autoFocus data-x="1">Go</Button>);
    const btn = screen.getByRole('button');
    expect(ref.current).toBe(btn);
    expect(btn).toHaveAttribute('type', 'submit');
    expect(btn).toHaveAttribute('data-x', '1');
    expect(btn.style.flex).toMatch(/^1/);
    expect(document.activeElement).toBe(btn);
  });
});

describe('IconButton', () => {
  it('names itself with aria-label and title, defaulting the title to the label', () => {
    render(<IconButton label="Close" icon={<svg data-testid="icon" />} />);
    const btn = screen.getByRole('button', { name: 'Close' });
    expect(btn).toHaveAttribute('title', 'Close');
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn).toContainElement(screen.getByTestId('icon'));
    expect(btn).toHaveClass('ssg-quiet-btn');
    expect(btn.style.width).toBe('26px');
  });

  it('can show a different tooltip than its name', () => {
    render(<IconButton label="Copy code" title="Copied" icon={null} />);
    expect(screen.getByRole('button', { name: 'Copy code' })).toHaveAttribute('title', 'Copied');
  });

  it('tones and variants map to the hover classes in index.html', () => {
    render(
      <>
        <IconButton label="Delete" tone="danger" icon={null} />
        <IconButton label="Pin" tone="accent" icon={null} aria-pressed />
        <IconButton label="Add" variant="solid" size="md" className="extra" icon={null} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('ssg-quiet-btn', 'ssg-quiet-remove');
    expect(screen.getByRole('button', { name: 'Pin' })).toHaveClass('ssg-quiet-btn', 'ssg-quiet-accent');
    expect(screen.getByRole('button', { name: 'Pin' })).toHaveAttribute('aria-pressed', 'true');
    const add = screen.getByRole('button', { name: 'Add' });
    expect(add).toHaveClass('ssg-solid-btn', 'extra');
    expect(add).not.toHaveClass('ssg-quiet-btn');
    expect(add.style.width).toBe('32px');
    expect(add.style.borderRadius).toBe('6px');
  });

  it('clicks unless disabled', () => {
    const onClick = jest.fn();
    const { rerender } = render(<IconButton label="Up" icon={null} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<IconButton label="Up" icon={null} onClick={onClick} disabled />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
