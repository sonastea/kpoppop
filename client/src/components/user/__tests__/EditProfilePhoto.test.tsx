import { useEffect } from 'react';
import type { CropperProps } from 'react-easy-crop';
import { fireEvent, render, screen } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import EditProfilePhoto from '../EditProfilePhoto';

const cropper = vi.hoisted(() => ({ props: {} as Partial<CropperProps> }));
// It measures itself, which jsdom can't
vi.mock('react-easy-crop', () => ({
  default: (props: CropperProps) => {
    cropper.props = props;
    useEffect(() => {
      props.setMediaSize?.({ width: 400, height: 200, naturalWidth: 800, naturalHeight: 400 });
      props.setCropSize?.({ width: 200, height: 200 });
    }, []);
    return null;
  },
}));

test('The buttons move a photo until its edges, and only where there is more of it', async () => {
  const file = new File(['x'], 'me.png', { type: 'image/png' });
  render(<EditProfilePhoto file={file} onCancel={vi.fn()} onApply={vi.fn()} />);
  const button = (name: string) => screen.getByRole('button', { name: `Move the photo ${name}` });
  await vi.waitFor(() => expect(button('left')).toHaveAttribute('aria-disabled', 'false'));

  // As high as the circle
  for (const name of ['up', 'down']) {
    expect(button(name)).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button(name));
  }
  expect(cropper.props.crop).toEqual({ x: 0, y: 0 });

  fireEvent.click(button('left'));
  expect(cropper.props.crop).toEqual({ x: -16, y: 0 });
  for (let i = 0; i < 10; i++) fireEvent.click(button('left'));
  expect(cropper.props.crop).toEqual({ x: -100, y: 0 });
  expect(button('left')).toHaveAttribute('aria-disabled', 'true');
  expect(button('right')).toHaveAttribute('aria-disabled', 'false');

  // There is more of it on every side then
  fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } });
  expect(button('up')).toHaveAttribute('aria-disabled', 'false');
  fireEvent.click(button('up'));
  expect(cropper.props.crop).toEqual({ x: -100, y: -16 });
});
