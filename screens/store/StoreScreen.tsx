import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { ScreenContainer } from '../../components/ScreenContainer';
import { SegmentedControl } from '../../components/SegmentedControl';
import { WalletBadge } from '../../components/WalletBadge';
import { ItemPicture } from '../../components/store/ItemPicture';
import { PriceTag } from '../../components/store/PriceTag';
import { PurchaseSheet } from '../../components/store/PurchaseSheet';
import { useDen, useWardrobe } from '../../hooks/useSaveData';
import { shopItems, type CatalogueItem, type OutfitSlot, type Surface } from '../../lib/den/catalogue';
import { useTheme } from '../../lib/theme';
import type { HomeStackParamList } from '../../navigation/types';

const TABS = ['Den', 'Outfits'] as const;
type Tab = (typeof TABS)[number];

const DEN_SECTIONS: { key: Surface; title: string }[] = [
  { key: 'floor', title: 'For the floor' },
  { key: 'wall', title: 'For the wall' },
  { key: 'shelf', title: 'For the shelves' },
];
const OUTFIT_SECTIONS: { key: OutfitSlot; title: string }[] = [
  { key: 'head', title: 'Hats' },
  { key: 'face', title: 'Glasses' },
  { key: 'neck', title: 'Neckwear' },
  { key: 'body', title: 'Coats and costumes' },
];

/** Bone items first (cheapest first), then the rare-find exclusives. */
function byPrice(a: CatalogueItem, b: CatalogueItem): number {
  const cost = (i: CatalogueItem) => (i.price && 'bones' in i.price ? i.price.bones : 10_000 + (i.price?.rare ?? 0));
  return cost(a) - cost(b);
}

/**
 * The store: den items and outfits. Everything is bought with bones or
 * rare finds earned on walks; a few outfits can also be bought for money
 * (a test purchase for now, no money is taken).
 */
export function StoreScreen({
  navigation,
  route,
}: {
  navigation: NativeStackNavigationProp<HomeStackParamList, 'Store'>;
  route: RouteProp<HomeStackParamList, 'Store'>;
}) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const [tab, setTab] = useState<Tab>(route.params?.tab === 'outfits' ? 'Outfits' : 'Den');
  const [buying, setBuying] = useState<string | null>(null);
  const den = useDen();
  const wardrobe = useWardrobe();

  const ownedCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of [...den.placements, ...den.unplaced]) counts.set(i.itemId, (counts.get(i.itemId) ?? 0) + 1);
    for (const id of wardrobe.owned) counts.set(id, 1);
    return counts;
  }, [den, wardrobe.owned]);

  const sections =
    tab === 'Den'
      ? DEN_SECTIONS.map((s) => ({
          title: s.title,
          items: shopItems('den').filter((i) => i.kind === 'den' && i.surface === s.key).sort(byPrice),
        }))
      : OUTFIT_SECTIONS.map((s) => ({
          title: s.title,
          items: shopItems('outfit').filter((i) => i.kind === 'outfit' && i.slot === s.key).sort(byPrice),
        }));

  return (
    <ScreenContainer>
      <View style={styles.rowBetween}>
        <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: fontWeights.bold }}>Store</Text>
        <WalletBadge />
      </View>
      <SegmentedControl options={[...TABS]} value={tab} onChange={setTab} />

      {sections.map((section) => (
        <View key={section.title} style={{ gap: spacing.sm }}>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>
            {section.title.toUpperCase()}
          </Text>
          <View style={styles.grid}>
            {section.items.map((item) => {
              const owned = ownedCount.get(item.id) ?? 0;
              const rare = !!item.price && 'rare' in item.price;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setBuying(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}${owned ? ', owned' : ''}`}
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: radii.lg,
                      borderColor: rare ? colors.rarity.rare : colors.border,
                    },
                  ]}
                >
                  {rare && (
                    <Text style={[styles.ribbon, { backgroundColor: colors.rarity.rare, borderRadius: radii.pill }]}>
                      RARE
                    </Text>
                  )}
                  <ItemPicture itemId={item.id} size={72} />
                  <Text style={{ color: colors.text, fontSize: fontSizes.xs, fontWeight: fontWeights.bold, textAlign: 'center' }} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.kind === 'outfit' && owned ? (
                    <Text style={{ color: colors.success, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>Owned</Text>
                  ) : (
                    item.price && <PriceTag price={item.price} />
                  )}
                  {item.kind === 'den' && owned > 0 && (
                    <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>You have {owned}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      <PurchaseSheet
        itemId={buying}
        onClose={() => setBuying(null)}
        onPlaceInDen={() => {
          setBuying(null);
          navigation.navigate('Den', { decorate: true });
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '31%', flexGrow: 1, maxWidth: 160, alignItems: 'center', padding: 10, gap: 4, borderWidth: 2 },
  ribbon: {
    position: 'absolute',
    top: 6,
    right: 6,
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
    zIndex: 1,
  },
});
