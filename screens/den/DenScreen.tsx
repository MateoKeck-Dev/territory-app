import React, { useMemo, useState } from 'react';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Button } from '../../components/Button';
import { ScreenContainer } from '../../components/ScreenContainer';
import { WalletBadge } from '../../components/WalletBadge';
import { DenScene, type Held } from '../../components/den/DenScene';
import { useDog } from '../../hooks/useDog';
import { useDen, useWardrobe } from '../../hooks/useSaveData';
import { denImages } from '../../lib/art/images';
import { catalogueItem, denItem } from '../../lib/den/catalogue';
import { freeSpots } from '../../lib/den/grid';
import { placeItem, removeFromDen, settleQuests, type OwnedInstance } from '../../lib/storage/saveData';
import { useTheme } from '../../lib/theme';
import type { HomeStackParamList } from '../../navigation/types';

const SURFACE_NAME = { floor: 'floor', wall: 'wall', shelf: 'shelves' } as const;

/**
 * The dog's den. Decorating: tap an item in the den to move it or put it
 * away, or drag it; tap one of your things below the den to pick it up,
 * then tap a highlighted spot to place it.
 */
export function DenScreen({
  navigation,
  route,
}: {
  navigation: NativeStackNavigationProp<HomeStackParamList, 'Den'>;
  route: RouteProp<HomeStackParamList, 'Den'>;
}) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const { width } = useWindowDimensions();
  const { dog } = useDog();
  const den = useDen();
  const { equipped } = useWardrobe();

  // Coming from the store with something new: start decorating.
  const [editing, setEditing] = useState(route.params?.decorate === true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sceneWidth = Math.min(width - spacing.lg * 2, 520);
  const selected = den.placements.find((p) => p.instanceKey === selectedKey) ?? null;

  // Your things, one entry per kind, with how many copies wait to be placed.
  const tray = useMemo(() => {
    const groups = new Map<string, OwnedInstance[]>();
    for (const i of den.unplaced) groups.set(i.itemId, [...(groups.get(i.itemId) ?? []), i]);
    return [...groups.entries()].map(([itemId, copies]) => ({ itemId, copies }));
  }, [den.unplaced]);

  function pickUp(next: Held) {
    setNotice(null);
    const item = denItem(next.itemId);
    if (item && freeSpots(den.placements, next.itemId, next.instanceKey).length === 0) {
      setHeld(null);
      setNotice(`No room for that on the ${SURFACE_NAME[item.surface]}. Put something away first.`);
      return;
    }
    setHeld(next);
  }

  function place(instanceKey: string, x: number, y: number) {
    if (placeItem(instanceKey, x, y)) {
      // Pays the decorating badge the moment it's earned, not when Quests opens.
      settleQuests(Date.now(), null);
      setHeld(null);
      setSelectedKey(instanceKey);
      setNotice(null);
    } else {
      setNotice("That doesn't fit there.");
    }
  }

  function finish() {
    setEditing(false);
    setSelectedKey(null);
    setHeld(null);
    setNotice(null);
  }

  const label = { color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold } as const;
  const muted = { color: colors.textMuted, fontSize: fontSizes.xs } as const;

  return (
    // While decorating the page can't scroll (dragging items would scroll it),
    // so the scene stays put and the controls below scroll in the space left.
    <ScreenContainer scroll={!editing} style={editing ? { flex: 1 } : undefined}>
      <View style={styles.rowBetween}>
        <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: fontWeights.bold }}>
          {dog.name}'s den
        </Text>
        <WalletBadge />
      </View>

      <View style={{ alignItems: 'center' }}>
        <DenScene
          width={sceneWidth}
          placements={den.placements}
          markings={dog.markings}
          outfits={equipped}
          editing={editing}
          selectedKey={selectedKey}
          held={held}
          onSelect={(key) => {
            setSelectedKey(key);
            setHeld(null);
            setNotice(null);
          }}
          onPlace={place}
        />
      </View>

      {!editing && (
        <View style={{ gap: spacing.sm }}>
          <Button label="Decorate" onPress={() => setEditing(true)} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Store" variant="secondary" onPress={() => navigation.navigate('Store')} style={{ flex: 1 }} />
            <Button label="Wardrobe" variant="secondary" onPress={() => navigation.navigate('Wardrobe')} style={{ flex: 1 }} />
          </View>
        </View>
      )}

      {editing && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.md }}>
          {notice && <Text style={{ color: colors.danger, fontSize: fontSizes.sm }}>{notice}</Text>}

          {held ? (
            <View style={[styles.bar, { backgroundColor: colors.surface, borderRadius: radii.md, borderColor: colors.border }]}>
              <Text style={[label, { flex: 1 }]}>
                Tap a green spot to put the {catalogueItem(held.itemId)?.name.toLowerCase()} there.
              </Text>
              <Button label="Cancel" variant="ghost" onPress={() => setHeld(null)} />
            </View>
          ) : selected ? (
            <View style={[styles.bar, { backgroundColor: colors.surface, borderRadius: radii.md, borderColor: colors.border }]}>
              <Text style={[label, { flex: 1 }]}>{catalogueItem(selected.itemId)?.name}</Text>
              <Button
                label="Move"
                variant="secondary"
                onPress={() => pickUp({ itemId: selected.itemId, instanceKey: selected.instanceKey })}
              />
              <Button
                label="Put away"
                variant="ghost"
                onPress={() => {
                  removeFromDen(selected.instanceKey);
                  setSelectedKey(null);
                }}
              />
            </View>
          ) : (
            <Text style={muted}>
              Drag things around the den, or tap one to move it or put it away. Tap one of your things below to place it.
            </Text>
          )}

          <Text style={label}>Your things</Text>
          {tray.length === 0 ? (
            <Text style={muted}>Everything you own is out in the den.</Text>
          ) : (
            <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm }} showsHorizontalScrollIndicator={false}>
              {tray.map(({ itemId, copies }) => {
                const active = held?.itemId === itemId && copies.some((c) => c.instanceKey === held.instanceKey);
                return (
                  <Pressable
                    key={itemId}
                    onPress={() => {
                      setSelectedKey(null);
                      pickUp({ itemId, instanceKey: copies[0].instanceKey });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Place ${catalogueItem(itemId)?.name}`}
                    style={[
                      styles.trayItem,
                      {
                        backgroundColor: colors.surface,
                        borderRadius: radii.md,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Image source={denImages[itemId]} style={styles.trayImage} resizeMode="contain" />
                    <Text style={muted} numberOfLines={1}>
                      {catalogueItem(itemId)?.name}
                      {copies.length > 1 ? ` ×${copies.length}` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

        </ScrollView>
      )}
      {editing && <Button label="Done" onPress={finish} />}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderWidth: 1 },
  trayItem: { width: 84, alignItems: 'center', padding: 8, borderWidth: 2, gap: 4 },
  trayImage: { width: 56, height: 56 },
});
