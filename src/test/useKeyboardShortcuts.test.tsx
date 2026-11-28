import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useKeyboardShortcuts } from '../components/ui/useKeyboardShortcuts';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

function ShortcutHarness() {
  useKeyboardShortcuts();
  return <div tabIndex={-1}>Game</div>;
}

const pressKey = (target: Element | Window, code: string) => {
  const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
  fireEvent(target, event);
  return event;
};

const controls = [
  { name: 'input', element: <input /> },
  {
    name: 'select',
    element: (
      <select>
        <option>Option</option>
      </select>
    ),
  },
  { name: 'textarea', element: <textarea /> },
  { name: 'button', element: <button type="button">Button</button> },
  {
    name: 'contenteditable',
    element: (
      <div contentEditable tabIndex={-1}>
        Editable
      </div>
    ),
  },
  {
    name: 'nested button content',
    element: (
      <button type="button">
        <span>Button</span>
      </button>
    ),
    eventTarget: 'span',
  },
  {
    name: 'nested contenteditable content',
    element: (
      <div contentEditable tabIndex={-1}>
        <span>Editable</span>
      </div>
    ),
    eventTarget: 'span',
  },
];

describe('useKeyboardShortcuts', () => {
  beforeEach(() => {
    resetToKnownState({ score: 1000, isPaused: false, ballDamage: 1 });
  });

  it('toggles pause on Space when ordinary page content is focused', () => {
    render(<ShortcutHarness />);
    const game = screen.getByText('Game');
    game.focus();

    const event = pressKey(game, 'Space');

    expect(event.defaultPrevented).toBe(true);
    expect(useGameStore.getState().isPaused).toBe(true);
  });

  it('upgrades ball damage on KeyU when ordinary page content is focused', () => {
    render(<ShortcutHarness />);
    const game = screen.getByText('Game');
    game.focus();

    const event = pressKey(game, 'KeyU');

    expect(event.defaultPrevented).toBe(true);
    expect(useGameStore.getState().ballDamage).toBe(2);
    expect(useGameStore.getState().score).toBe(950);
  });

  it('leaves unrelated keys alone', () => {
    render(<ShortcutHarness />);
    const game = screen.getByText('Game');
    game.focus();

    const event = pressKey(game, 'KeyA');

    expect(event.defaultPrevented).toBe(false);
    expect(useGameStore.getState()).toMatchObject({
      isPaused: false,
      ballDamage: 1,
      score: 1000,
    });
  });

  it.each(controls)(
    'ignores Space and KeyU when focus is inside $name',
    ({ element, eventTarget }) => {
      const { container } = render(
        <>
          {element}
          <ShortcutHarness />
        </>
      );
      const control = container.firstElementChild as HTMLElement;
      control.focus();
      const target = eventTarget ? (control.querySelector(eventTarget) as HTMLElement) : control;

      expect(control).toHaveFocus();
      const spaceEvent = pressKey(target, 'Space');
      const keyUEvent = pressKey(target, 'KeyU');

      expect(spaceEvent.defaultPrevented).toBe(false);
      expect(keyUEvent.defaultPrevented).toBe(false);
      expect(useGameStore.getState()).toMatchObject({
        isPaused: false,
        ballDamage: 1,
        score: 1000,
      });
    }
  );

  it('uses the focused control when the event target is not an element', () => {
    render(
      <>
        <input />
        <ShortcutHarness />
      </>
    );
    const input = screen.getByRole('textbox');
    input.focus();

    const event = pressKey(window, 'Space');

    expect(event.defaultPrevented).toBe(false);
    expect(useGameStore.getState().isPaused).toBe(false);
  });

  it.each(['Space', 'KeyU'])('ignores %s while a dialog is open outside it', (code) => {
    render(
      <>
        <ShortcutHarness />
        <div role="dialog">Settings</div>
      </>
    );
    const game = screen.getByText('Game');
    game.focus();

    expect(game).toHaveFocus();
    const event = pressKey(game, code);

    expect(event.defaultPrevented).toBe(false);
    expect(useGameStore.getState()).toMatchObject({
      isPaused: false,
      ballDamage: 1,
      score: 1000,
    });
  });
});
