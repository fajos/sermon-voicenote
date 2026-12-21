import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const appLogo = require('../../assets/icon.png');
import { AskSermonsModal } from '../components/AskSermonsModal';
import { formatLanguageProfileLabel } from '../constants/languages';
import { UserQuota } from '../services/api';
import {
  extractOrganizationFacets,
  filterSermonsInMemory,
} from '../storage/database';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { SermonFilter, SermonNote } from '../types/sermon';
import { formatDisplayDate, formatDuration } from '../utils/format';

interface LibraryScreenProps {
  sermons: SermonNote[];
  userEmail: string | null;
  quota: UserQuota | null;
  onSelectSermon: (sermon: SermonNote) => void;
  onStartRecord: () => void;
  onOpenPaywall: () => void;
  onOpenAccount: () => void;
  onOpenSettings: () => void;
}

type FacetTab = 'church' | 'preacher' | 'series' | 'language';

export function LibraryScreen({
  sermons,
  userEmail,
  quota,
  onSelectSermon,
  onStartRecord,
  onOpenPaywall,
  onOpenAccount,
  onOpenSettings,
}: LibraryScreenProps) {
  const [filter, setFilter] = useState<SermonFilter>({
    query: '',
    church: null,
    preacher: null,
    series: null,
    language: null,
  });
  const [showFilters, setShowFilters] = useState(false);
  const [facetTab, setFacetTab] = useState<FacetTab>('church');
  const [askLibraryOpen, setAskLibraryOpen] = useState(false);

  const facets = useMemo(() => extractOrganizationFacets(sermons), [sermons]);
  const filtered = useMemo(
    () => filterSermonsInMemory(sermons, filter),
    [sermons, filter]
  );

  const activeFilterCount =
    (filter.church ? 1 : 0) +
    (filter.preacher ? 1 : 0) +
    (filter.series ? 1 : 0) +
    (filter.language ? 1 : 0);

  const clearFilters = () =>
    setFilter((prev) => ({
      ...prev,
      church: null,
      preacher: null,
      series: null,
      language: null,
    }));

  const renderCard = ({ item }: { item: SermonNote }) => {
    const langText =
      item.detectedLanguages.length > 0
        ? item.detectedLanguages.join(' + ')
        : formatLanguageProfileLabel(item.languageProfile);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => onSelectSermon(item)}
        activeOpacity={0.8}
      >
        <View style={styles.cardTopRow}>
          <View style={styles.langBadge}>
            <Text style={styles.langBadgeText}>{langText}</Text>
          </View>
          {item.status === 'audio_only' ? (
            <View style={styles.offlineBadge}>
              <Ionicons name="mic-outline" size={11} color={COLORS.primary} />
              <Text style={styles.offlineBadgeText}>Audio Only</Text>
            </View>
          ) : null}
          <Text style={styles.cardDate}>{formatDisplayDate(item.sermonDate)}</Text>
        </View>

        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title}
        </Text>

        {item.preacher || item.church || item.series ? (
          <Text style={styles.cardMeta} numberOfLines={1}>
            {[item.preacher, item.church, item.series ? `Series: ${item.series}` : '']
              .filter(Boolean)
              .join('  •  ')}
          </Text>
        ) : null}

        {item.summary ? (
          <Text style={styles.cardSummary} numberOfLines={2}>
            {item.summary}
          </Text>
        ) : item.rawTranscript ? (
          <Text style={styles.cardSummary} numberOfLines={2}>
            {item.rawTranscript}
          </Text>
        ) : null}

        <View style={styles.cardFooter}>
          {item.scriptures.length > 0 ? (
            <View style={styles.statChip}>
              <Ionicons name="book-outline" size={12} color={COLORS.gold} />
              <Text style={styles.statText}>
                {item.scriptures.length}{' '}
                {item.scriptures.length === 1 ? 'verse' : 'verses'}
              </Text>
            </View>
          ) : null}
          {item.keyTakeaways.length > 0 ? (
            <View style={styles.statChip}>
              <Ionicons name="list-outline" size={12} color={COLORS.inkSecondary} />
              <Text style={styles.statText}>{item.keyTakeaways.length} points</Text>
            </View>
          ) : null}
          {item.audioDurationSec > 0 ? (
            <View style={styles.statChip}>
              <Ionicons name="volume-medium-outline" size={12} color={COLORS.inkSecondary} />
              <Text style={styles.statText}>{formatDuration(item.audioDurationSec)}</Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <Image source={appLogo} style={styles.brandLogo} />
          <View style={styles.brandTextWrap}>
            <Text style={styles.brandTitle} numberOfLines={1}>
              Sermon Voicenote
            </Text>
            <Text style={styles.brandSub} numberOfLines={1}>
              Multilingual Sermon Journal
            </Text>
          </View>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.upgradePill}
            onPress={onOpenPaywall}
            accessibilityLabel="Upgrade plan or buy hours"
          >
            <Ionicons name="sparkles" size={13} color={COLORS.white} />
            <Text style={styles.upgradePillText}>
              {quota ? `${Math.round(quota.remainingMinutes)}m` : 'Pro'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={onOpenAccount}
            accessibilityLabel={userEmail ? 'Open account' : 'Sign in'}
          >
            <Ionicons
              name={userEmail ? 'person-circle-outline' : 'log-in-outline'}
              size={20}
              color={userEmail ? COLORS.primary : COLORS.ink}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={onOpenSettings}
            accessibilityLabel="Open preferences"
          >
            <Ionicons name="settings-outline" size={19} color={COLORS.ink} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.controlsContainer}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.inkMuted} />
            <TextInput
              style={styles.searchInput}
              value={filter.query}
              onChangeText={(q) => setFilter((prev) => ({ ...prev, query: q }))}
              placeholder="Search sermons, verses, preacher, language..."
              placeholderTextColor={COLORS.inkMuted}
              returnKeyType="search"
            />
            {filter.query ? (
              <TouchableOpacity onPress={() => setFilter((prev) => ({ ...prev, query: '' }))}>
                <Ionicons name="close-circle" size={18} color={COLORS.inkMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={[
              styles.filterToggleBtn,
              (showFilters || activeFilterCount > 0) && styles.filterToggleActive,
            ]}
            onPress={() => setShowFilters((v) => !v)}
          >
            <Ionicons
              name="funnel-outline"
              size={18}
              color={
                showFilters || activeFilterCount > 0 ? COLORS.white : COLORS.inkSecondary
              }
            />
            {activeFilterCount > 0 ? (
              <Text style={styles.filterBadgeCount}>{activeFilterCount}</Text>
            ) : null}
          </TouchableOpacity>
        </View>

        {sermons.length > 0 ? (
          <TouchableOpacity
            style={styles.askLibraryBar}
            onPress={() => setAskLibraryOpen(true)}
            activeOpacity={0.82}
          >
            <View style={styles.askLibraryIcon}>
              <Ionicons name="chatbubbles" size={16} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.askLibraryTitle}>Ask My Sermons</Text>
              <Text style={styles.askLibrarySub} numberOfLines={1}>
                Chat across all {sermons.length} saved{' '}
                {sermons.length === 1 ? 'sermon' : 'sermons'} — find verses, themes & study questions
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
          </TouchableOpacity>
        ) : null}

        {showFilters ? (
          <View style={styles.filterPanel}>
            <View style={styles.facetTabs}>
              {(
                [
                  { id: 'church', label: 'Church' },
                  { id: 'preacher', label: 'Preacher' },
                  { id: 'series', label: 'Series' },
                  { id: 'language', label: 'Language' },
                ] as const
              ).map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.facetTab, facetTab === t.id && styles.facetTabActive]}
                  onPress={() => setFacetTab(t.id)}
                >
                  <Text
                    style={[
                      styles.facetTabText,
                      facetTab === t.id && styles.facetTabTextActive,
                    ]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
              {activeFilterCount > 0 ? (
                <TouchableOpacity onPress={clearFilters} style={styles.clearBtn}>
                  <Text style={styles.clearBtnText}>Clear</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {facetTab === 'church' &&
                (facets.churches.length > 0 ? (
                  facets.churches.map((c) => (
                    <FilterChip
                      key={c}
                      label={c}
                      selected={filter.church === c}
                      onPress={() =>
                        setFilter((prev) => ({
                          ...prev,
                          church: prev.church === c ? null : c,
                        }))
                      }
                    />
                  ))
                ) : (
                  <Text style={styles.noFacets}>No churches tagged yet</Text>
                ))}

              {facetTab === 'preacher' &&
                (facets.preachers.length > 0 ? (
                  facets.preachers.map((p) => (
                    <FilterChip
                      key={p}
                      label={p}
                      selected={filter.preacher === p}
                      onPress={() =>
                        setFilter((prev) => ({
                          ...prev,
                          preacher: prev.preacher === p ? null : p,
                        }))
                      }
                    />
                  ))
                ) : (
                  <Text style={styles.noFacets}>No preachers tagged yet</Text>
                ))}

              {facetTab === 'series' &&
                (facets.seriesList.length > 0 ? (
                  facets.seriesList.map((s) => (
                    <FilterChip
                      key={s}
                      label={s}
                      selected={filter.series === s}
                      onPress={() =>
                        setFilter((prev) => ({
                          ...prev,
                          series: prev.series === s ? null : s,
                        }))
                      }
                    />
                  ))
                ) : (
                  <Text style={styles.noFacets}>No series tagged yet</Text>
                ))}

              {facetTab === 'language' &&
                (facets.languages.length > 0 ? (
                  facets.languages.map((lang) => (
                    <FilterChip
                      key={lang}
                      label={lang}
                      selected={filter.language === lang}
                      onPress={() =>
                        setFilter((prev) => ({
                          ...prev,
                          language: prev.language === lang ? null : lang,
                        }))
                      }
                    />
                  ))
                ) : (
                  <Text style={styles.noFacets}>No languages recorded yet</Text>
                ))}
            </ScrollView>
          </View>
        ) : null}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="mic-circle-outline" size={52} color={COLORS.borderStrong} />
            <Text style={styles.emptyTitle}>
              {sermons.length === 0 ? 'No Sermon Notes Yet' : 'No Matching Sermons'}
            </Text>
            <Text style={styles.emptyDesc}>
              {sermons.length === 0
                ? 'Tap Record Sermon below to capture a message in any language or bilingual mix.'
                : 'Try clearing your search or organization filters.'}
            </Text>
          </View>
        }
      />

      <View style={styles.fabContainer} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.fab}
          onPress={onStartRecord}
          activeOpacity={0.85}
        >
          <Ionicons name="mic" size={22} color={COLORS.white} />
          <Text style={styles.fabText}>Record Sermon</Text>
        </TouchableOpacity>
      </View>

      <AskSermonsModal
        visible={askLibraryOpen}
        mode="library"
        sermons={sermons}
        onClose={() => setAskLibraryOpen(false)}
      />
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brandRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  brandTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  brandLogo: {
    width: 36,
    height: 36,
    flexShrink: 0,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 11,
    color: COLORS.inkMuted,
    marginTop: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
  },
  upgradePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
  },
  upgradePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  settingsBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.ink,
  },
  filterToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 44,
    height: 44,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterToggleActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterBadgeCount: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  filterPanel: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  facetTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  facetTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
  },
  facetTabActive: {
    backgroundColor: COLORS.primaryLight,
  },
  facetTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  facetTabTextActive: {
    color: COLORS.primary,
  },
  clearBtn: {
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  chipRow: {
    gap: SPACING.xs,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  chipTextSelected: {
    color: COLORS.white,
  },
  noFacets: {
    fontSize: 12,
    color: COLORS.inkMuted,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 104,
    gap: SPACING.md,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 6,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  langBadge: {
    backgroundColor: COLORS.badgeLangBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  langBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.badgeLangText,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  offlineBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  cardDate: {
    marginLeft: 'auto',
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 23,
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  cardSummary: {
    fontSize: 13,
    color: COLORS.inkMuted,
    lineHeight: 19,
  },
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: 4,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  statText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 64,
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
  },
  emptyDesc: {
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  fabContainer: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: RADIUS.full,
    shadowColor: COLORS.primaryDark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  fabText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  askLibraryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: SPACING.sm,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: '#E5D5CA',
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  askLibraryIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askLibraryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  askLibrarySub: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    marginTop: 1,
  },
});
