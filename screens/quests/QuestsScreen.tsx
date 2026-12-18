import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { RouteProp } from '@react-navigation/native';

import { ProgressBar } from '../../components/ProgressBar';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SegmentedControl } from '../../components/SegmentedControl';
import { useQuestBoard } from '../../hooks/useSaveData';
import { formatDistance } from '../../lib/format';
import type { QuestPeriod, Reward } from '../../lib/quests/quests';
import { settleQuests } from '../../lib/storage/saveData';
import { useTheme } from '../../lib/theme';
import type { QuestsStackParamList } from '../../navigation/types';

const BONE = require('../../assets/map/bone-icon.png');
const RARE = require('../../assets/items/golden-bone.png');

const TABS = ['Quests', 'Achievements'] as const;
type Tab = (typeof TABS)[number];

const SECTIONS: { period: QuestPeriod; title: string; note: string }[] = [
  { period: 'day', title: 'Today', note: 'New ones every morning.' },
  { period: 'week', title: 'This week', note: 'Weeks start on Monday.' },
  { period: 'month', title: 'This month', note: 'Pays a rare find.' },
];

function RewardChip({ reward }: { reward: Reward }) {
  const { colors, fontSizes, fontWeights } = useTheme();
  const bones = 'bones' in reward;
  return (
    <View style={styles.chip} accessibilityLabel={bones ? `${reward.bones} bones` : 'a rare find'}>
      <Image source={bones ? BONE : RARE} style={styles.chipIcon} />
      <Text style={{ color: colors.text, fontSize: fontSizes.xs, fontWeight: fontWeights.bold }}>
        {bones ? reward.bones : 'Rare find'}
      </Text>
    </View>
  );
}

/**
 * Quests and achievements, all private to this phone. Quests never fail:
 * today's just make way for tomorrow's. Achievements only go up.
 */
export function QuestsScreen({ route }: { route: RouteProp<QuestsStackParamList, 'QuestsMain'> }) {
  const { colors, spacing, radii, fontSizes, fontWeights } = useTheme();
  const [tab, setTab] = useState<Tab>(route.params?.tab === 'achievements' ? 'Achievements' : 'Quests');
  const board = useQuestBoard();

  // Anything finished away from a walk (like decorating the den) pays out here.
  useEffect(() => {
    settleQuests(Date.now(), null);
  }, []);

  const card = { backgroundColor: colors.surface, borderRadius: radii.lg, borderColor: colors.border, padding: spacing.md };
  const title = { color: colors.text, fontSize: fontSizes.sm, fontWeight: fontWeights.bold } as const;
  const muted = { color: colors.textMuted, fontSize: fontSizes.xs } as const;

  return (
    <ScreenContainer>
      <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: fontWeights.bold }}>Quests</Text>
      <SegmentedControl options={[...TABS]} value={tab} onChange={setTab} />

      {tab === 'Quests' &&
        SECTIONS.map((section) => (
          <View key={section.period} style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text style={[muted, { fontWeight: fontWeights.bold }]}>{section.title.toUpperCase()}</Text>
              <Text style={muted}>{section.note}</Text>
            </View>
            {board.quests
              .filter((q) => q.quest.period === section.period)
              .map((q) => (
                <View key={q.key} style={[styles.card, card, q.done && { borderColor: colors.success }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[title, { flex: 1 }]}>
                      {q.done ? '✓ ' : ''}
                      {q.quest.title}
                    </Text>
                    <RewardChip reward={q.quest.reward} />
                  </View>
                  {q.quest.goal > 1 && !q.done && (
                    <>
                      <ProgressBar progress={q.progress / q.quest.goal} />
                      <Text style={muted}>
                        {q.quest.id === 'distance-today'
                          ? `${formatDistance(q.progress)} of ${formatDistance(q.quest.goal)}`
                          : `${q.progress} of ${q.quest.goal}`}
                      </Text>
                    </>
                  )}
                  {q.quest.id === 'star-tile' && !q.done && (
                    <Text style={muted}>It's marked with a star on your territory map.</Text>
                  )}
                  {q.done && <Text style={[muted, { color: colors.success }]}>Done. Reward collected.</Text>}
                </View>
              ))}
          </View>
        ))}

      {tab === 'Achievements' && (
        <>
          <Text style={muted}>Only you can see these.</Text>
          <View style={styles.grid}>
            {board.achievements.map((a) => (
              <View
                key={a.achievement.id}
                style={[
                  styles.badge,
                  card,
                  { opacity: a.done ? 1 : 0.75, borderColor: a.done ? colors.accent : colors.border },
                ]}
                accessibilityLabel={`${a.achievement.title}${a.done ? ', earned' : ''}`}
              >
                <Text style={{ fontSize: 28 }}>{a.done ? '🏅' : '○'}</Text>
                <Text style={[title, { textAlign: 'center' }]}>{a.achievement.title}</Text>
                <Text style={[muted, { textAlign: 'center' }]}>{a.achievement.description}</Text>
                {!a.done && (
                  <>
                    <ProgressBar progress={a.progress / a.achievement.goal} />
                    <Text style={muted}>
                      {a.achievement.unit === 'km'
                        ? `${formatDistance(a.progress)} of ${formatDistance(a.achievement.goal)}`
                        : `${a.progress} of ${a.achievement.goal}`}
                    </Text>
                  </>
                )}
                <RewardChip reward={a.achievement.reward} />
              </View>
            ))}
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  card: { borderWidth: 2, gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipIcon: { width: 16, height: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '47%', flexGrow: 1, alignItems: 'center', borderWidth: 2, gap: 6 },
});
