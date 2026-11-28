import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Arena } from '../components/Arena';

const geometry = vi.hoisted(() => ({
  boxes: [] as unknown[],
  createBox: vi.fn(),
  createEdges: vi.fn(),
  disposeBox: vi.fn(),
  disposeEdges: vi.fn(),
}));

vi.mock('three', async (importOriginal) => {
  const THREE = await importOriginal<typeof import('three')>();

  return {
    ...THREE,
    BoxGeometry: class extends THREE.BoxGeometry {
      constructor(...args: ConstructorParameters<typeof THREE.BoxGeometry>) {
        super(...args);
        geometry.boxes.push(this);
        geometry.createBox(...args);
      }

      override dispose() {
        geometry.disposeBox();
        super.dispose();
      }
    },
    EdgesGeometry: class extends THREE.EdgesGeometry {
      constructor(...args: ConstructorParameters<typeof THREE.EdgesGeometry>) {
        super(...args);
        geometry.createEdges(...args);
      }

      override dispose() {
        geometry.disposeEdges();
        super.dispose();
      }
    },
  };
});

describe('Arena geometry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    geometry.boxes.length = 0;
  });

  it('reuses geometry across renders and disposes both geometries on unmount', () => {
    const { rerender, unmount } = render(<Arena />);
    rerender(<Arena />);

    expect(geometry.createBox).toHaveBeenCalledTimes(1);
    expect(geometry.createEdges).toHaveBeenCalledTimes(1);
    expect(geometry.createEdges).toHaveBeenCalledWith(geometry.boxes[0]);
    expect(geometry.disposeBox).not.toHaveBeenCalled();
    expect(geometry.disposeEdges).not.toHaveBeenCalled();

    unmount();

    expect(geometry.disposeBox).toHaveBeenCalledTimes(1);
    expect(geometry.disposeEdges).toHaveBeenCalledTimes(1);
  });
});
