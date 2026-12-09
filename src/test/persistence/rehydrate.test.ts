import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  MAX_BALL_COUNT,
  MAX_BALL_SPEED,
} from '../../store/constants';
import { handleRehydrate } from '../../store/persistence/rehydrate';
import type { RehydrateDeps } from '../../store/persistence/rehydrate';
import type { GameState } from '../../store/types';
import type { RehydrateState } from '../../store/persistence/rehydrate';

describe('handleRehydrate', () => {
  const mockSetState = vi.fn();
  const mockGetState = vi.fn();
  const mockCreateInitialBall = vi.fn();
  const mockCreateInitialBricks = vi.fn();
  const mockGetBallTypeForIndex = vi.fn((): 'normal' => 'normal');
  const mockCheckAndUnlockAchievements = vi.fn();

  const mockDeps: RehydrateDeps = {
    useGameStore: {
      getState: mockGetState,
      setState: mockSetState,
    },
    createInitialBall: mockCreateInitialBall,
    createInitialBricks: mockCreateInitialBricks,
    getBallTypeForIndex: mockGetBallTypeForIndex,
    checkAndUnlockAchievements: mockCheckAndUnlockAchievements,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Default mock implementation
    mockGetState.mockReturnValue({
      score: 0,
      bricksDestroyed: 0,
      wave: 1,
      maxWaveReached: 1,
      balls: [],
      ballCount: DEFAULT_BALL_COUNT,
      ballSpeed: DEFAULT_BALL_SPEED,
      ballDamage: DEFAULT_BALL_DAMAGE,
      ballDamageLevel: 1,
      clickDamage: 1,
      clickDamageLevel: 1,
      critChance: 0,
      vibeCrystals: 0,
      totalVibeCrystalsEarned: 0,
      prestigeLevel: 0,
      prestigeMultiplier: 1,
      prestigePerks: {
        startingBalls: 0,
        offlineEfficiency: 0,
        critMultiplier: 0,
        autoUpgrade: 0,
      },
      unlockedAchievements: [],
      unlockedBallTypes: ['normal'],
      settings: {
        enableBloom: true,
        enableShadows: true,
        enableSound: true,
        enableParticles: true,
        enableFullRigidPhysics: true,
        graphicsQuality: 'auto',
        compactHudEnabled: false,
        enableSABPhysics: false,
        debugMode: false,
      },
      lastSaveTime: 123,
    } as unknown as GameState);

    mockCreateInitialBall.mockReturnValue({ id: 'ball-1' });
    mockCreateInitialBricks.mockReturnValue([]);
    mockCheckAndUnlockAchievements.mockReturnValue([]);
  });

  afterEach(() => vi.restoreAllMocks());

  it('should set isRehydrated to true if state is undefined', () => {
    handleRehydrate(undefined, mockDeps);
    expect(mockSetState).toHaveBeenCalledOnce();
    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        isRehydrated: true,
        score: 0,
        ballCount: DEFAULT_BALL_COUNT,
      })
    );
  });

  it('should apply rehydration synchronously when deps are available', () => {
    const state = {
      score: 100,
      wave: 2,
      ballCount: 3,
      // ... other required fields will be clamped/defaulted if missing
    } as RehydrateState;

    handleRehydrate(state, mockDeps);

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        score: 100,
        wave: 2,
        ballCount: 3,
        ballSpawnQueue: 2, // 3 - 1
        isRehydrated: true,
      })
    );
  });

  it('applies one patch without scheduling retry or revalidation timers', () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    handleRehydrate({ score: 100 } as RehydrateState, mockDeps);

    expect(mockSetState).toHaveBeenCalledOnce();
    expect(setTimeoutSpy).not.toHaveBeenCalled();
  });

  it('should validate and clamp values', () => {
    const state = {
      wave: 0, // Should become 1 (DEFAULT_WAVE)
      ballDamage: 0, // Should become 1
      ballSpeed: 0, // Should become 0.1 (DEFAULT_BALL_SPEED)
      ballCount: 0, // Should become 1
    } as RehydrateState;

    handleRehydrate(state, mockDeps);

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        wave: 1,
        ballDamage: 1,
        ballSpeed: 0.1,
        ballCount: 1,
        isRehydrated: true,
      })
    );
  });

  it('clamps speed and preserves an explicit damage upgrade level', () => {
    handleRehydrate(
      { ballDamage: 4, ballDamageLevel: 5, ballSpeed: 1 } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        ballDamage: 4,
        ballDamageLevel: 5,
        ballSpeed: MAX_BALL_SPEED,
      })
    );
  });

  it('infers damage levels for legacy additive saves', () => {
    handleRehydrate({ ballDamage: 4 } as RehydrateState, mockDeps);
    expect(mockSetState).toHaveBeenCalledWith(expect.objectContaining({ ballDamageLevel: 4 }));
  });

  it('preserves unlocked ball types and prestige perks across a reload', () => {
    handleRehydrate(
      {
        wave: 9,
        unlockedBallTypes: ['normal', 'splash'],
        prestigePerks: { startingBalls: 99, offlineEfficiency: 2 },
      } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        unlockedBallTypes: expect.arrayContaining(['normal', 'piercing', 'splash', 'sniper']),
        prestigePerks: {
          startingBalls: 5,
          offlineEfficiency: 2,
          critMultiplier: 0,
          autoUpgrade: 0,
        },
      })
    );
  });

  it('normalizes counter values to documented integer domains', () => {
    handleRehydrate(
      {
        score: 12.8,
        bricksDestroyed: 3.9,
        wave: 2.7,
        maxWaveReached: 1.2,
        ballDamageLevel: 4.9,
        clickDamageLevel: 2.1,
        vibeCrystals: 6.8,
        prestigeLevel: 1.9,
      } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        score: 12,
        bricksDestroyed: 3,
        wave: 2,
        maxWaveReached: 2,
        ballDamageLevel: 4,
        clickDamageLevel: 2,
        vibeCrystals: 6,
        prestigeLevel: 1,
      })
    );
  });

  it('clamps oversized ball counts before calculating the spawn queue', () => {
    handleRehydrate({ ballCount: Number.MAX_SAFE_INTEGER } as RehydrateState, mockDeps);
    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        ballCount: MAX_BALL_COUNT,
        ballSpawnQueue: MAX_BALL_COUNT - 1,
      })
    );
  });

  it('merges validated partial settings over current defaults', () => {
    handleRehydrate(
      {
        score: 25,
        settings: {
          enableBloom: false,
          enableSound: 'invalid',
          graphicsQuality: 'cinematic',
        },
      } as unknown as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        settings: expect.objectContaining({
          enableBloom: false,
          enableSound: true,
          graphicsQuality: 'auto',
          compactHudEnabled: false,
        }),
      })
    );
  });

  it('preserves current defaults when an old save omits newer fields', () => {
    mockGetState.mockReturnValue({
      ...mockGetState(),
      critChance: 0.12,
      vibeCrystals: 4,
      prestigeLevel: 2,
      prestigeMultiplier: 2,
      clickDamage: 3,
      clickDamageLevel: 2,
    } as GameState);

    handleRehydrate({ score: 25, wave: 3 } as RehydrateState, mockDeps);

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        score: 25,
        wave: 3,
        critChance: 0.12,
        vibeCrystals: 4,
        prestigeLevel: 2,
        prestigeMultiplier: 2,
        clickDamage: 3,
        clickDamageLevel: 2,
      })
    );
  });

  it('preserves totalVibeCrystalsEarned and prestigeMultiplier when vibeCrystals were spent', () => {
    handleRehydrate(
      {
        vibeCrystals: 4,
        totalVibeCrystalsEarned: 10,
        prestigeLevel: 1,
        prestigeMultiplier: 3.5,
      } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        vibeCrystals: 4,
        totalVibeCrystalsEarned: 10,
        prestigeMultiplier: 3.5,
      })
    );
  });

  it('migrates legacy saves without totalVibeCrystalsEarned by accounting for spent perks', () => {
    handleRehydrate(
      {
        vibeCrystals: 4,
        prestigeLevel: 1,
        prestigeMultiplier: 2,
        prestigePerks: {
          startingBalls: 1,
          offlineEfficiency: 0,
          critMultiplier: 1,
          autoUpgrade: 0,
        },
      } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        vibeCrystals: 4,
        totalVibeCrystalsEarned: 10,
        prestigeMultiplier: 3.5,
      })
    );
  });

  it('rehydrates valid soundVolume and effectsIntensity and clamps out-of-range values', () => {
    handleRehydrate(
      {
        settings: {
          enableBloom: true,
          enableShadows: true,
          enableSound: true,
          soundVolume: 0.45,
          enableParticles: true,
          effectsIntensity: 0.6,
          graphicsQuality: 'auto',
        },
      } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        settings: expect.objectContaining({
          soundVolume: 0.45,
          effectsIntensity: 0.6,
        }),
      })
    );

    mockSetState.mockClear();
    handleRehydrate(
      {
        settings: {
          enableBloom: true,
          enableShadows: true,
          enableSound: true,
          soundVolume: 2.5,
          enableParticles: true,
          effectsIntensity: -0.5,
          graphicsQuality: 'auto',
        },
      } as RehydrateState,
      mockDeps
    );

    expect(mockSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        settings: expect.objectContaining({
          soundVolume: 1,
          effectsIntensity: 1,
        }),
      })
    );
  });
});
