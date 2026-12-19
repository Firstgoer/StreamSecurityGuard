/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Hint, SectionTitle, Segmented, Switch, hintStyle } from '../../../../src/renderer/components/ui';

describe('Switch', () => {
  it('is a named switch that reports its state and toggles on click', () => {
    const onChange = jest.fn();
    const { rerender } = render(<Switch label="Low latency" checked={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Low latency' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAttribute('type', 'button');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledTimes(1);
    rerender(<Switch label="Low latency" checked onChange={onChange} />);
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(sw.style.background).toBe('rgb(79, 70, 229)');
  });

  it('can be disabled', () => {
    const onChange = jest.fn();
    render(<Switch label="X" checked={false} onChange={onChange} disabled />);
    const sw = screen.getByRole('switch');
    expect(sw).toBeDisabled();
    expect(sw.style.opacity).toBe('0.4');
    fireEvent.click(sw);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Segmented', () => {
  const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];

  it('presses the current option and reports the clicked one', () => {
    const onChange = jest.fn();
    render(<Segmented options={options} value="a" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Alpha' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Beta' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('group')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('names the group when given a label', () => {
    render(<Segmented options={options} value="b" onChange={jest.fn()} label="Mode" style={{ marginTop: 4 }} />);
    const group = screen.getByRole('group', { name: 'Mode' });
    expect(group.style.marginTop).toBe('4px');
    expect(screen.getByRole('button', { name: 'Beta' }).style.background).toBe('rgb(79, 70, 229)');
  });
});

describe('SectionTitle and Hint', () => {
  it('section title: small uppercase muted text, one size everywhere', () => {
    render(<SectionTitle style={{ marginBottom: 12 }}>Audio</SectionTitle>);
    const el = screen.getByText('Audio');
    expect(el.style.fontSize).toBe('11px');
    expect(el.style.textTransform).toBe('uppercase');
    expect(el.style.color).toBe('rgb(107, 114, 128)');
    expect(el.style.marginBottom).toBe('12px');
  });

  it('hint: the one hint grey, as a div or another element', () => {
    render(<><Hint>Block</Hint><Hint as="span" id="h" style={{ flex: 1 }}>Inline</Hint></>);
    expect(screen.getByText('Block').tagName).toBe('DIV');
    const inline = screen.getByText('Inline');
    expect(inline.tagName).toBe('SPAN');
    expect(inline).toHaveAttribute('id', 'h');
    expect(inline.style.color).toBe('rgb(107, 114, 128)');
    expect(inline.style.fontSize).toBe(`${hintStyle.fontSize}px`);
  });
});
