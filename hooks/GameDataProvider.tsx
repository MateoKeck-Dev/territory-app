import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Storage from 'expo-sqlite/kv-store';

import { mockDog, type DogProfile } from '../mocks/dog';
import { sweepDogPhotos } from '../lib/social/dogPhoto';

type GameData = {
  dog: DogProfile;
  updateDog: (patch: Partial<DogProfile>) => void;


  hasOnboarded: boolean;
  completeOnboarding: () => void;
  /** True only right after onboarding finishes, so Home can show a
   * one-time "take [dog] on their first walk" nudge instead of the usual
   * one. Cleared the first time something reads it. */
  justOnboarded: boolean;
  acknowledgeFirstWalkNudge: () => void;

};

const DOG_KEY = 'territory.dog';
const ONBOARDED_KEY = 'territory.hasOnboarded';

/** Reads a saved JSON value, falling back if it's missing or unreadable. */
function loadSaved<T>(key: string, fallback: T): T {
  return readSaved(key, fallback).value;
}

/** Like loadSaved, and says whether the value really came from storage. */
function readSaved<T>(key: string, fallback: T): { value: T; fromStorage: boolean } {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? { value: JSON.parse(raw) as T, fromStorage: true } : { value: fallback, fromStorage: false };
  } catch {
    return { value: fallback, fromStorage: false };
  }
}

const GameDataContext = createContext<GameData | undefined>(undefined);

/**
 * The dog's profile and onboarding state, saved on the phone. Everything
 * the game tracks (walks, marks, bones, rare finds, the den, outfits) is
 * real save data instead: see lib/storage/saveData.ts and
 * hooks/useSaveData.ts. This is the data-access layer: screens read it
 * through the useDog/useInventory/etc. hooks, never
 * this file directly, so swapping any slice for a real API later doesn't
 * touch screen code.
 */
export function GameDataProvider({ children }: { children: React.ReactNode }) {
  // Saved on the phone, so a restart doesn't send you back through onboarding.
  const [initialDog] = useState(() => readSaved(DOG_KEY, mockDog));
  const [dog, setDog] = useState<DogProfile>(initialDog.value);
  const [hasOnboarded, setHasOnboarded] = useState<boolean>(() => loadSaved(ONBOARDED_KEY, false));

  // Save only real changes, never the values loaded at start: if a read
  // failed and fell back to defaults, writing them back would overwrite
  // the saved dog once storage works again.
  const loadedDog = useRef<DogProfile | null>(dog);
  const loadedOnboarded = useRef<boolean | null>(hasOnboarded);
  useEffect(() => {
    if (dog === loadedDog.current) return;
    loadedDog.current = null; // changed once: save every value from now on
    Storage.setItemAsync(DOG_KEY, JSON.stringify(dog)).catch(() => {});
  }, [dog]);
  useEffect(() => {
    if (hasOnboarded === loadedOnboarded.current) return;
    loadedOnboarded.current = null;
    Storage.setItemAsync(ONBOARDED_KEY, JSON.stringify(hasOnboarded)).catch(() => {});
  }, [hasOnboarded]);
  const [justOnboarded, setJustOnboarded] = useState(false);

  // Tidy away photos the saved profile no longer uses (replaced or removed
  // last time). Only if this very profile was read from storage, so a
  // failed read (falling back to defaults) never deletes the saved photo.
  useEffect(() => {
    if (initialDog.fromStorage) sweepDogPhotos(initialDog.value.photoUri);
    // Once, at start-up.
  }, []);

  const updateDog = useCallback((patch: Partial<DogProfile>) => {
    setDog((prev) => ({ ...prev, ...patch }));
  }, []);

  const completeOnboarding = useCallback(() => {
    setHasOnboarded(true);
    setJustOnboarded(true);
  }, []);

  const acknowledgeFirstWalkNudge = useCallback(() => setJustOnboarded(false), []);

  const value: GameData = {
    dog,
    updateDog,
    hasOnboarded,
    completeOnboarding,
    justOnboarded,
    acknowledgeFirstWalkNudge,
  };

  return <GameDataContext.Provider value={value}>{children}</GameDataContext.Provider>;
}

export function useGameData(): GameData {
  const ctx = useContext(GameDataContext);
  if (!ctx) throw new Error('useGameData must be used within a <GameDataProvider>');
  return ctx;
}
