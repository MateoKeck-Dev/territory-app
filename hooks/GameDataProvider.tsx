import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Storage from 'expo-sqlite/kv-store';

import { mockDog, type DogProfile } from '../mocks/dog';
import { mockInventory, type InventoryItem } from '../mocks/items';
import { mockWalkHistory, type WalkRecord } from '../mocks/walkHistory';

type GameData = {
  dog: DogProfile;
  updateDog: (patch: Partial<DogProfile>) => void;

  coins: number;
  addCoins: (amount: number) => void;
  spendCoins: (amount: number) => boolean;

  inventory: InventoryItem[];
  addItems: (items: InventoryItem[]) => void;
  sellItem: (id: string) => void;
  toggleDisplay: (id: string) => void;

  ownedCatalogueIds: string[];
  buyCatalogueItem: (id: string) => void;

  walkHistory: WalkRecord[];
  addWalkRecord: (record: WalkRecord) => void;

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
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const GameDataContext = createContext<GameData | undefined>(undefined);

/**
 * Single in-memory store for all the mock "save data" screens share
 * (coins, inventory, dog, walk history, catalogue ownership). Walks,
 * marks, bones and rare items are real save data instead: see
 * lib/storage/saveData.ts and hooks/useSaveData.ts. This is the data-access layer: screens read it
 * through the useDog/useInventory/etc. hooks, never
 * this file directly, so swapping any slice for a real API later doesn't
 * touch screen code.
 */
export function GameDataProvider({ children }: { children: React.ReactNode }) {
  // The dog and onboarding are saved on the phone, so a restart doesn't
  // send you back through onboarding. The rest is still mock state.
  const [dog, setDog] = useState<DogProfile>(() => loadSaved(DOG_KEY, mockDog));
  const [coins, setCoins] = useState(240);
  const [inventory, setInventory] = useState<InventoryItem[]>(mockInventory);
  const [ownedCatalogueIds, setOwnedCatalogueIds] = useState<string[]>([]);
  const [walkHistory, setWalkHistory] = useState<WalkRecord[]>(mockWalkHistory);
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

  const updateDog = useCallback((patch: Partial<DogProfile>) => {
    setDog((prev) => ({ ...prev, ...patch }));
  }, []);

  const addCoins = useCallback((amount: number) => setCoins((c) => c + amount), []);

  // Reads the balance synchronously rather than deciding inside the
  // setCoins updater: that updater can run after this function has
  // already returned (React never guarantees it runs inline), so a flag
  // set inside it and read right after would always read its initial
  // value — the purchase would silently succeed in state while the caller
  // was told it failed.
  const spendCoins = useCallback(
    (amount: number) => {
      if (coins < amount) return false;
      setCoins((c) => c - amount);
      return true;
    },
    [coins],
  );

  const addItems = useCallback((items: InventoryItem[]) => {
    setInventory((prev) => [...items, ...prev]);
  }, []);

  // Reads the item from current state rather than inside the setInventory
  // updater: updaters must stay pure (React can invoke one more than once,
  // e.g. under StrictMode), and calling setCoins from inside one would
  // double-credit on a repeat invocation.
  const sellItem = useCallback(
    (id: string) => {
      const item = inventory.find((i) => i.id === id);
      if (!item) return;
      setCoins((c) => c + item.coinValue);
      setInventory((prev) => prev.filter((i) => i.id !== id));
    },
    [inventory],
  );

  const toggleDisplay = useCallback((id: string) => {
    setInventory((prev) => prev.map((i) => (i.id === id ? { ...i, placed: !i.placed } : i)));
  }, []);

  const buyCatalogueItem = useCallback((id: string) => {
    setOwnedCatalogueIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const addWalkRecord = useCallback((record: WalkRecord) => {
    setWalkHistory((prev) => [record, ...prev]);
  }, []);

  const completeOnboarding = useCallback(() => {
    setHasOnboarded(true);
    setJustOnboarded(true);
  }, []);

  const acknowledgeFirstWalkNudge = useCallback(() => setJustOnboarded(false), []);

  const value: GameData = {
    dog,
    updateDog,
    coins,
    addCoins,
    spendCoins,
    inventory,
    addItems,
    sellItem,
    toggleDisplay,
    ownedCatalogueIds,
    buyCatalogueItem,
    walkHistory,
    addWalkRecord,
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
