import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '../Button';
import { ItemPicture } from './ItemPicture';
import { PriceTag } from './PriceTag';
import { catalogueItem, itemName } from '../../lib/den/catalogue';
import { buyItem, previewPurchase, wearOutfit, type PurchaseResult } from '../../lib/storage/saveData';
import { useTheme } from '../../lib/theme';

/**
 * Buying one item. Shows the price and, when paying in rare finds,
 * exactly which ones will be traded in, before anything changes. Outfits
 * with a cash price can also be bought for it: a test purchase tonight,
 * no money is taken.
 */
export function PurchaseSheet({
  itemId,
  onClose,
  onPlaceInDen,
}: {
  itemId: string | null;
  onClose: () => void;
  onPlaceInDen: () => void;
}) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const [result, setResult] = useState<PurchaseResult | null>(null);
  const [worn, setWorn] = useState(false);
  const [priceChanged, setPriceChanged] = useState(false);

  useEffect(() => {
    setResult(null);
    setWorn(false);
    setPriceChanged(false);
  }, [itemId]);

  const item = itemId ? catalogueItem(itemId) : undefined;
  // Worked out fresh each time the sheet shows, from the save data.
  const plan = item && !result ? previewPurchase(item.id) : null;

  function buy(testCash: boolean) {
    if (!item) return;
    // Spend only what this sheet showed; if that changed, show the new price.
    const res = buyItem(item.id, { testCash, expect: testCash ? undefined : plan });
    if (!res.ok && res.reason === 'price-changed') {
      setPriceChanged(true);
      setResult(null);
      return;
    }
    setPriceChanged(false);
    setResult(res);
  }

  const text = { color: colors.text, fontSize: fontSizes.sm } as const;
  const muted = { color: colors.textMuted, fontSize: fontSizes.sm } as const;

  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      {item && (
        // Scrolls when it doesn't fit, e.g. with large system text and a long trade-in list.
        <ScrollView
          style={[styles.sheet, { backgroundColor: colors.surface, borderRadius: radii.xl }]}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        >
          <View style={{ alignItems: 'center', gap: spacing.sm }}>
            <ItemPicture itemId={item.id} size={140} />
            <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: fontWeights.bold }}>{item.name}</Text>
            {item.price && <PriceTag price={item.price} />}
          </View>

          {result?.ok ? (
            <>
              <Text style={[text, { textAlign: 'center' }]}>
                {item.kind === 'den'
                  ? `The ${item.name.toLowerCase()} is in your things, ready to place.`
                  : worn
                    ? `Looking good!`
                    : `The ${item.name.toLowerCase()} is in your wardrobe.`}
              </Text>
              {item.kind === 'den' ? (
                <Button label="Place it in the den" onPress={onPlaceInDen} />
              ) : (
                !worn && (
                  <Button
                    label="Wear it now"
                    onPress={() => {
                      wearOutfit(item.id);
                      setWorn(true);
                    }}
                  />
                )
              )}
              <Button label="Keep shopping" variant="ghost" onPress={onClose} />
            </>
          ) : (
            <>
              {plan?.ok && plan.tradeIns.length > 0 && (
                <Text style={muted}>
                  You'll trade in {plan.tradeIns.map((t) => itemName(t.itemId)).join(', ')}. Rare finds in your
                  den or being worn are never traded.
                </Text>
              )}
              {priceChanged && (
                <Text style={muted}>Something changed since you opened this, so nothing was spent. Here's the price now.</Text>
              )}
              {plan && !plan.ok && (
                <Text style={muted}>{whyNot(plan.reason, plan.short)}</Text>
              )}
              {result && !result.ok && <Text style={muted}>{whyNot(result.reason, result.short)}</Text>}

              {plan?.ok && <Button label="Buy" onPress={() => buy(false)} />}
              {item.cashPrice && !(plan && !plan.ok && plan.reason === 'already-owned') && (
                <>
                  <Button label={`Buy for ${item.cashPrice}`} variant="secondary" onPress={() => buy(true)} />
                  <Text style={[muted, { textAlign: 'center', fontSize: fontSizes.xs }]}>
                    Test purchase: no money is taken. Payments come with the App Store release.
                  </Text>
                </>
              )}
              <Button label="Not now" variant="ghost" onPress={onClose} />
            </>
          )}
        </ScrollView>
      )}
    </Modal>
  );
}

/** Friendly, never shaming: what's missing and how walks get it. */
function whyNot(reason: string, short?: number): string {
  switch (reason) {
    case 'need-bones':
      return `${short} more bones to go. Every walk earns bones, short ones too.`;
    case 'need-rare':
      return `${short} more rare find${short === 1 ? '' : 's'} to go. They turn up when you walk somewhere new. (Rare finds in your den or being worn don't count, so they're never traded.)`;
    case 'already-owned':
      return "It's already in your wardrobe.";
    default:
      return "This one isn't in the store.";
  }
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { position: 'absolute', left: 12, right: 12, bottom: 24, maxWidth: 520, maxHeight: '85%', alignSelf: 'center', flexGrow: 0 },
});
