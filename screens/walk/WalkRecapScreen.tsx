import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ProgressBar } from '../../components/ProgressBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TerritoryMap } from '../../components/map/TerritoryMap';
import { useDog } from '../../hooks/useDog';
import { useFriends, useWalk, useWalkQuestRewards, useWalkSniffs, useWallet } from '../../hooks/useSaveData';
import { BONES_PER_SNIFF } from '../../lib/game/config';
import { NEW_TILES_PER_RARE_ITEM } from '../../lib/game/config';
import { rareItemName } from '../../lib/game/rareItems';
import type { RewardLine } from '../../lib/game/rewards';
import { formatDistance, formatMinutes } from '../../lib/format';
import { rareItemImage } from '../../lib/itemImages';
import { useTheme } from '../../lib/theme';
import type { WalkStackParamList } from '../../navigation/types';

const BONE = require('../../assets/map/bone-icon.png');

function rewardLabel(line: RewardLine): string {
  switch (line.reason) {
    case 'walk':
      return 'Went for a walk';
    case 'first-walk-of-day':
      return 'First walk today';
    case 'marks-passed':
      return `Passed ${line.count} of your marks`;
    case 'new-tiles':
      return `Explored ${line.count} new tile${line.count === 1 ? '' : 's'}`;
  }
}

/**
 * The end-of-walk recap: the map with the route and the tiles it passed,
 * and what the walk earned. Never compares the walk to anything, and has
 * something good to say about a short walk too.
 */
const NO_MARKS: never[] = [];

export function WalkRecapScreen({ navigation, route: navRoute }: NativeStackScreenProps<WalkStackParamList, 'WalkRecap'>) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const { dog } = useDog();
  const { walk, route } = useWalk(navRoute.params.walkId);
  const questRewards = useWalkQuestRewards(navRoute.params.walkId);
  const sniffs = useWalkSniffs(navRoute.params.walkId);
  const friends = useFriends();
  const wallet = useWallet();
  const summary = walk?.summary ?? null;

  const headline = useMemo(() => {
    if (!summary) return '';
    if (summary.newTiles > 0) return `${dog.name} found new ground!`;
    if (summary.marksPassed > 0) return `${dog.name} checked on the neighbourhood`;
    return `Nice walk, ${dog.name}!`;
  }, [summary, dog.name]);

  if (!walk || !summary) {
    return (
      <ScreenContainer style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.textMuted }}>Adding up your walk…</Text>
      </ScreenContainer>
    );
  }

  const closeFlow = () => navigation.getParent()?.goBack();
  const tilesToNextRare = NEW_TILES_PER_RARE_ITEM - wallet.rareProgress;

  return (
    <ScreenContainer style={{ gap: spacing.md }}>
      <Text style={{ color: colors.text, fontSize: fontSizes.xl, fontWeight: fontWeights.bold, textAlign: 'center' }}>
        {headline}
      </Text>

      <View style={[styles.map, { borderRadius: radii.xl, borderColor: colors.border }]}>
        {/* The recap shows this walk only (its route and the tiles it visited),
            never today's marks, so an old recap looks the same as when it was new. */}
        <TerritoryMap marks={NO_MARKS} route={route} visits={summary.visits} now={summary.endedAt} />
      </View>

      <View style={styles.statsRow}>
        <Stat label="time" value={formatMinutes(summary.durationMs)} />
        <Stat label="distance" value={formatDistance(summary.countedDistanceM)} />
        <Stat label="marks passed" value={String(summary.marksPassed)} />
        <Stat label="new tiles" value={String(summary.newTiles)} />
      </View>

      <Card style={{ gap: 8 }}>
        <View style={styles.rowBetween}>
          <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>You earned</Text>
          <View style={styles.boneTotal}>
            <Image source={BONE} style={styles.boneIcon} />
            <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: fontWeights.bold }}>
              {summary.rewards.bones}
            </Text>
          </View>
        </View>
        {summary.rewards.lines.map((line) => (
          <View key={line.reason} style={styles.rowBetween}>
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>{rewardLabel(line)}</Text>
            <Text style={{ color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold }}>
              +{line.bones}
            </Text>
          </View>
        ))}
        {summary.rewards.lines.length === 0 && (
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm }}>
            {summary.tooFastMs > 0
              ? 'Part of this walk was too fast to count. Walks with 5 minutes or 300 m at walking pace earn bones.'
              : 'That was a quick one! Walks of 5 minutes or 300 m earn bones.'}
          </Text>
        )}
      </Card>

      {walk.rareItemIds.length > 0 && (
        <Card style={{ backgroundColor: colors.accent, alignItems: 'center', gap: 8 }}>
          <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>
            Rare find{walk.rareItemIds.length === 1 ? '' : 's'} from exploring!
          </Text>
          <View style={styles.rareRow}>
            {walk.rareItemIds.map((id, i) => {
              const image = rareItemImage(id);
              return (
                <View key={`${id}-${i}`} style={styles.rareItem}>
                  {image && <Image source={image} style={styles.rareImage} />}
                  <Text style={{ color: colors.text, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>
                    {rareItemName(id)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>
      )}

      {questRewards.length > 0 && (
        <Card style={{ gap: 6, borderColor: colors.success, borderWidth: 2 }}>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>
            {questRewards.some((r) => r.kind === 'achievement') ? 'QUESTS AND ACHIEVEMENTS' : 'QUESTS'}
          </Text>
          {questRewards.map((r) => (
            <View key={r.key} style={styles.questRow}>
              <Text style={{ color: colors.text, fontSize: fontSizes.sm, flex: 1 }}>
                {r.kind === 'achievement' ? '🏅 ' : '✓ '}
                {r.title}
              </Text>
              <Text style={{ color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold }}>
                {[r.bones ? `+${r.bones} bones` : null, ...r.rareItemIds.map((id) => rareItemName(id))].filter(Boolean).join(', ')}
              </Text>
            </View>
          ))}
        </Card>
      )}

      {(summary.sniffList?.length ?? 0) > 0 && (
        <Card style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>SNIFFS</Text>
          <Text style={{ color: colors.text, fontSize: fontSizes.sm }}>
            🐽 Sniffed {sniffedNames(summary.sniffList ?? [], friends)}'s mark
            {(summary.sniffList?.length ?? 0) === 1 ? '' : 's'}!
          </Text>
          {sniffs.paid.map((p) => (
            <View key={p.id} style={styles.questRow}>
              <Text style={{ color: colors.textMuted, fontSize: fontSizes.sm, flex: 1 }}>
                {p.dogName} × {p.sniffs}
              </Text>
              <Text style={{ color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold }}>+{p.bones} bones</Text>
            </View>
          ))}
          {sniffs.waiting > 0 && (
            <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>
              Both dogs get {BONES_PER_SNIFF} bones a sniff once Territory has checked it. That happens when you open
              Territory while you're online.
            </Text>
          )}
        </Card>
      )}

      <Card style={{ gap: 6 }}>
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>NEXT RARE ITEM</Text>
        <ProgressBar progress={wallet.rareProgress / NEW_TILES_PER_RARE_ITEM} />
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>
          Explore {tilesToNextRare} more new tile{tilesToNextRare === 1 ? '' : 's'}. A detour anywhere you haven't been this month counts.
        </Text>
      </Card>

      {summary.tooFastMs > 60 * 1000 && (
        <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs, textAlign: 'center' }}>
          About {formatMinutes(summary.tooFastMs)} of this walk was faster than a jog, so that part didn't count.
        </Text>
      )}

      <Button label="Done" size="lg" onPress={closeFlow} />
    </ScreenContainer>
  );
}

/** "Rex", "Rex and Pepper" or "Rex, Pepper and Ada", from friends on this phone. */
function sniffedNames(list: { dog: string }[], friends: { dogId: string; dogName: string }[]): string {
  const names = [...new Set(list.map((s) => friends.find((f) => f.dogId === s.dog)?.dogName ?? 'a friend'))];
  return names.length <= 1 ? (names[0] ?? 'a friend') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors, fontSizes, fontWeights } = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: fontWeights.bold }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: fontSizes.xs }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 260, overflow: 'hidden', borderWidth: 1 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boneTotal: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  boneIcon: { width: 24, height: 24 },
  rareRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  rareItem: { alignItems: 'center', gap: 4 },
  questRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rareImage: { width: 72, height: 72 },
});
