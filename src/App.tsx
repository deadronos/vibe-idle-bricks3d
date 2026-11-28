import { lazy, Suspense } from 'react';
import { UI } from './components/ui/UI';
import { SoundEffects } from './systems/SoundEffects';

const GameScene = lazy(() =>
  import('./components/GameScene').then((module) => ({ default: module.GameScene }))
);

/**
 * Root component of the application.
 * Composes the main game scene and user interface.
 *
 * @returns {JSX.Element} The rendered application.
 */
function App() {
  return (
    <div className="app">
      <Suspense fallback={<div className="game-scene-root" aria-label="Loading game" />}>
        <GameScene />
      </Suspense>
      <UI />
      <SoundEffects />
    </div>
  );
}

export default App;
