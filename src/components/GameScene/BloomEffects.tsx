import { Bloom, EffectComposer } from '@react-three/postprocessing';

export function BloomEffects({ intensity }: { intensity: number }) {
  return (
    <EffectComposer>
      <Bloom intensity={intensity} luminanceThreshold={0.15} luminanceSmoothing={0.9} mipmapBlur />
    </EffectComposer>
  );
}
