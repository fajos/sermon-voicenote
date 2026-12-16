import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  QUICK_LANGUAGE_PRESETS,
  SUPPORTED_LANGUAGES,
  buildLanguageProfileId,
  describeLanguageProfile,
  formatLanguageProfileLabel,
  parseLanguageProfile,
} from '../constants/languages';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import { LanguageProfileId } from '../types/sermon';

interface LanguagePickerProps {
  value: LanguageProfileId;
  onChange: (id: LanguageProfileId) => void;
  showDescription?: boolean;
}

export function LanguagePicker({
  value,
  onChange,
  showDescription = true,
}: LanguagePickerProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [pickingSlot, setPickingSlot] = useState<'primary' | 'secondary'>('primary');

  const parsed = useMemo(() => parseLanguageProfile(value), [value]);
  const normalizedValue = buildLanguageProfileId(
    parsed.primary.code,
    parsed.secondary?.code ?? null
  );

  const isPreset = QUICK_LANGUAGE_PRESETS.some((p) => p.id === normalizedValue);

  const filteredLanguages = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list =
      pickingSlot === 'secondary'
        ? SUPPORTED_LANGUAGES.filter((l) => l.code !== 'auto' && l.code !== parsed.primary.code)
        : SUPPORTED_LANGUAGES;
    if (!q) return list;
    return list.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [search, pickingSlot, parsed.primary.code]);

  const handleSelectLanguage = (code: string) => {
    if (pickingSlot === 'primary') {
      const nextSecondary =
        code === 'auto' || code === parsed.secondary?.code
          ? null
          : parsed.secondary?.code ?? null;
      onChange(buildLanguageProfileId(code, nextSecondary));
    } else {
      onChange(buildLanguageProfileId(parsed.primary.code, code));
    }
  };

  const clearSecondary = () => {
    onChange(buildLanguageProfileId(parsed.primary.code, null));
  };

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {!isPreset ? (
          <TouchableOpacity
            style={[styles.chip, styles.chipSelected]}
            onPress={() => setModalVisible(true)}
          >
            <Text style={[styles.chipText, styles.chipTextSelected]}>
              {formatLanguageProfileLabel(normalizedValue)}
            </Text>
          </TouchableOpacity>
        ) : null}

        {QUICK_LANGUAGE_PRESETS.map((preset) => {
          const selected = preset.id === normalizedValue;
          return (
            <TouchableOpacity
              key={preset.id}
              onPress={() => onChange(preset.id)}
              style={[styles.chip, selected && styles.chipSelected]}
              activeOpacity={0.75}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {preset.label}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={styles.moreChip}
          onPress={() => {
            setSearch('');
            setPickingSlot('primary');
            setModalVisible(true);
          }}
        >
          <Ionicons name="globe-outline" size={14} color={COLORS.primary} />
          <Text style={styles.moreChipText}>All Languages / Mix</Text>
        </TouchableOpacity>
      </ScrollView>

      {showDescription ? (
        <Text style={styles.description}>{describeLanguageProfile(normalizedValue)}</Text>
      ) : null}

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setModalVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Sermon Languages</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.inkSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.slotTabs}>
              <TouchableOpacity
                style={[
                  styles.slotTab,
                  pickingSlot === 'primary' && styles.slotTabActive,
                ]}
                onPress={() => setPickingSlot('primary')}
              >
                <Text style={styles.slotCaption}>Primary</Text>
                <Text style={styles.slotValue}>{parsed.primary.name}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.slotTab,
                  pickingSlot === 'secondary' && styles.slotTabActive,
                ]}
                onPress={() => setPickingSlot('secondary')}
              >
                <Text style={styles.slotCaption}>Mixed With (Optional)</Text>
                <Text style={styles.slotValue}>
                  {parsed.secondary ? parsed.secondary.name : 'None'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={16} color={COLORS.inkMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search French, Spanish, German, Yorùbá..."
                placeholderTextColor={COLORS.inkMuted}
              />
            </View>

            <ScrollView style={styles.langList}>
              {pickingSlot === 'secondary' ? (
                <TouchableOpacity
                  style={[styles.langRow, !parsed.secondary && styles.langRowSelected]}
                  onPress={clearSecondary}
                >
                  <View>
                    <Text style={styles.langName}>Single Language Only</Text>
                    <Text style={styles.langNative}>No secondary mixed language</Text>
                  </View>
                  {!parsed.secondary ? (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  ) : null}
                </TouchableOpacity>
              ) : null}

              {filteredLanguages.map((lang) => {
                const selected =
                  pickingSlot === 'primary'
                    ? parsed.primary.code === lang.code
                    : parsed.secondary?.code === lang.code;
                return (
                  <TouchableOpacity
                    key={lang.code}
                    style={[styles.langRow, selected && styles.langRowSelected]}
                    onPress={() => handleSelectLanguage(lang.code)}
                  >
                    <View>
                      <Text style={styles.langName}>{lang.name}</Text>
                      <Text style={styles.langNative}>{lang.nativeName}</Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.doneBtn}
              onPress={() => setModalVisible(false)}
            >
              <Text style={styles.doneBtnText}>
                Use {formatLanguageProfileLabel(normalizedValue)}
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACING.xs,
  },
  row: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  chipTextSelected: {
    color: COLORS.white,
  },
  moreChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: '#F7C9B6',
  },
  moreChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  description: {
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '82%',
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
  },
  slotTabs: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  slotTab: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  slotTabActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  slotCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkMuted,
    textTransform: 'uppercase',
  },
  slotValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.ink,
  },
  langList: {
    maxHeight: 280,
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    marginBottom: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langRowSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  langName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  langNative: {
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  doneBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
