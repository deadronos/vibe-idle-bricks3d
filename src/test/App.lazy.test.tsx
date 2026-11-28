import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';

const scene = vi.hoisted(() => {
  let load!: () => void;
  const loaded = new Promise<void>((resolve) => {
    load = resolve;
  });
  return { load, loaded };
});

vi.mock('../components/ui/UI', () => ({
  UI: () => <div>Game HUD</div>,
}));

vi.mock('../components/PerfOverlay', () => ({
  PerfOverlay: () => null,
}));

vi.mock('../components/GameScene', async () => {
  await scene.loaded;
  return { GameScene: () => <div>3D game scene</div> };
});

describe('App scene loading', () => {
  it('renders the HUD before the deferred game scene loads', async () => {
    render(<App />);

    expect(screen.getByText('Game HUD')).toBeTruthy();
    expect(screen.getByLabelText('Loading game')).toBeTruthy();
    expect(screen.queryByText('3D game scene')).toBeNull();

    await act(async () => scene.load());

    expect(await screen.findByText('3D game scene')).toBeTruthy();
    expect(screen.queryByLabelText('Loading game')).toBeNull();
  });
});
