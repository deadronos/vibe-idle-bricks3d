import { Bloom, EffectComposer } from '@react-three/postprocessing';

export function BloomEffects({ intensity }: { intensity: number }) {
  return (
    <EffectComposer>
      <Bloom intensity={intensity} luminanceThreshold={0.85} luminanceSmoothing={0.9} mipmapBlur />
    </EffectComposer>
  );
}
