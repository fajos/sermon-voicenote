import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AdminUserRecord,
  FullSystemConfig,
  deleteAdminUser,
  fetchAdminSystemConfig,
  fetchAdminUsers,
  saveAdminSystemConfig,
  updateAdminUser,
} from '../services/adminApi';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface AdminDashboardScreenProps {
  onConfigSaved: () => Promise<void>;
  onUsersChanged: () => Promise<void>;
  onBack: () => void;
}

type AdminTab = 'users' | 'config';

export function AdminDashboardScreen({
  onConfigSaved,
  onUsersChanged,
  onBack,
}: AdminDashboardScreenProps) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState<AdminUserRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editChurch, setEditChurch] = useState('');
  const [editPlan, setEditPlan] = useState('free');
  const [editMonthly, setEditMonthly] = useState('0');
  const [editTopup, setEditTopup] = useState('0');
  const [editExpires, setEditExpires] = useState('');
  const [editCanceled, setEditCanceled] = useState(false);

  const [configDraft, setConfigDraft] = useState<FullSystemConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const flash = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 2600);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [loadedUsers, loadedConfig] = await Promise.all([
        fetchAdminUsers(),
        fetchAdminSystemConfig(),
      ]);
      setUsers(loadedUsers);
      setConfigDraft(loadedConfig);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load admin dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const hay = [
        u.email,
        u.uid,
        u.plan,
        u.profile?.displayName || '',
        u.profile?.defaultChurch || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [users, search]);

  const stats = useMemo(() => {
    const paid = users.filter((u) => u.plan !== 'free').length;
    const totalUsed = Math.round(
      users.reduce((sum, u) => sum + (u.totalMinutesUsed || 0), 0)
    );
    return { total: users.length, paid, totalUsed };
  }, [users]);

  const openEditModal = (u: AdminUserRecord) => {
    setEditingUser(u);
    setEditName(u.profile?.displayName || '');
    setEditChurch(u.profile?.defaultChurch || '');
    setEditPlan(u.plan || 'free');
    setEditMonthly(String(u.monthlyMinutes ?? 0));
    setEditTopup(String(u.topupMinutes ?? 0));
    setEditExpires(u.subscriptionExpiresAt ? u.subscriptionExpiresAt.slice(0, 10) : '');
    setEditCanceled(Boolean(u.subscriptionCanceled));
  };

  const applyQuickAction = async (
    u: AdminUserRecord,
    patch: Parameters<typeof updateAdminUser>[1],
    label: string
  ) => {
    setBusyId(u.uid);
    setErrorMsg(null);
    try {
      const updated = await updateAdminUser(u.uid, patch);
      setUsers((prev) => prev.map((item) => (item.uid === u.uid ? updated : item)));
      await onUsersChanged();
      flash(`${label} applied for ${u.email || u.uid}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveUserEdits = async () => {
    if (!editingUser) return;
    setBusyId(editingUser.uid);
    setErrorMsg(null);
    try {
      const expiresIso = editExpires.trim()
        ? new Date(`${editExpires.trim()}T23:59:59.000Z`).toISOString()
        : null;
      const productId =
        editPlan === 'church'
          ? 'church_monthly'
          : editPlan === 'pro'
          ? editingUser.subscriptionProductId || 'pro_monthly'
          : null;

      const updated = await updateAdminUser(editingUser.uid, {
        displayName: editName.trim(),
        defaultChurch: editChurch.trim(),
        plan: editPlan,
        monthlyMinutes: Number(editMonthly) || 0,
        topupMinutes: Number(editTopup) || 0,
        subscriptionProductId: productId,
        subscriptionExpiresAt: expiresIso,
        subscriptionCanceled: editCanceled,
      });

      setUsers((prev) =>
        prev.map((item) => (item.uid === editingUser.uid ? updated : item))
      );
      setEditingUser(null);
      await onUsersChanged();
      flash(`Updated ${updated.email || updated.uid}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save user changes.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDeleteUser = (u: AdminUserRecord) => {
    const label = u.email || u.uid;
    const execute = async () => {
      setBusyId(u.uid);
      setErrorMsg(null);
      try {
        await deleteAdminUser(u.uid);
        setUsers((prev) => prev.filter((item) => item.uid !== u.uid));
        flash(`Deleted ${label}.`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to delete user.');
      } finally {
        setBusyId(null);
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Permanently delete ${label}?`)) {
        void execute();
      }
      return;
    }

    Alert.alert('Delete User?', `Permanently remove ${label} from Firebase Auth & Firestore?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void execute() },
    ]);
  };

  const handleSaveConfig = async () => {
    if (!configDraft) return;
    setSavingConfig(true);
    setErrorMsg(null);
    try {
      const saved = await saveAdminSystemConfig(configDraft);
      setConfigDraft(saved);
      await onConfigSaved();
      flash('System config saved to Firestore & live immediately!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save config.');
    } finally {
      setSavingConfig(false);
    }
  };

  const updateConfigField = <K extends keyof FullSystemConfig>(
    key: K,
    val: FullSystemConfig[K]
  ) => {
    setConfigDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Admin Dashboard</Text>
        <TouchableOpacity onPress={loadAll} style={styles.backBtn} disabled={loading}>
          <Ionicons name="refresh-outline" size={21} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'users' && styles.tabBtnActive]}
          onPress={() => setTab('users')}
        >
          <Ionicons
            name="people-outline"
            size={16}
            color={tab === 'users' ? COLORS.white : COLORS.inkSecondary}
          />
          <Text style={[styles.tabText, tab === 'users' && styles.tabTextActive]}>
            Users ({users.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'config' && styles.tabBtnActive]}
          onPress={() => setTab('config')}
        >
          <Ionicons
            name="construct-outline"
            size={16}
            color={tab === 'config' ? COLORS.white : COLORS.inkSecondary}
          />
          <Text style={[styles.tabText, tab === 'config' && styles.tabTextActive]}>
            System Config
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerLoad}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.helperText}>Loading admin console...</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {bannerMsg ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={17} color={COLORS.success} />
              <Text style={styles.successText}>{bannerMsg}</Text>
            </View>
          ) : null}

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={17} color={COLORS.danger} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {tab === 'users' ? (
            <>
              <View style={styles.statsRow}>
                <View style={styles.statCard}>
                  <Text style={styles.statVal}>{stats.total}</Text>
                  <Text style={styles.statLabel}>Total Users</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statVal}>{stats.paid}</Text>
                  <Text style={styles.statLabel}>Paid Plans</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statVal}>{stats.totalUsed}m</Text>
                  <Text style={styles.statLabel}>Minutes Used</Text>
                </View>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color={COLORS.inkMuted} />
                <TextInput
                  style={styles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search email, name, church, or plan..."
                  placeholderTextColor={COLORS.inkMuted}
                />
              </View>

              {filteredUsers.map((u) => {
                const isRowBusy = busyId === u.uid;
                const expDate = u.subscriptionExpiresAt
                  ? u.subscriptionExpiresAt.slice(0, 10)
                  : null;
                return (
                  <View key={u.uid} style={styles.userCard}>
                    <View style={styles.userTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.userEmail} numberOfLines={1}>
                          {u.email || u.uid}
                        </Text>
                        <Text style={styles.userSub}>
                          {[
                            u.profile?.displayName,
                            u.profile?.defaultChurch,
                            expDate
                              ? u.subscriptionCanceled
                                ? `Canceled · Exp ${expDate}`
                                : `Exp ${expDate}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' • ') || 'No profile details'}
                        </Text>
                      </View>
                      <View style={styles.planPill}>
                        <Text style={styles.planPillText}>
                          {(u.plan || 'free').toUpperCase()}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.userMetrics}>
                      <Text style={styles.metricText}>
                        Monthly: <Text style={styles.metricBold}>{u.monthlyMinutes}m</Text>
                      </Text>
                      <Text style={styles.metricText}>
                        Top-Up: <Text style={styles.metricBold}>{u.topupMinutes}m</Text>
                      </Text>
                      <Text style={styles.metricText}>
                        Used: <Text style={styles.metricBold}>{u.totalMinutesUsed}m</Text>
                      </Text>
                    </View>

                    <View style={styles.actionChips}>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        disabled={isRowBusy}
                        onPress={() =>
                          applyQuickAction(u, { addTopupMinutes: 60 }, '+60m top-up')
                        }
                      >
                        <Text style={styles.chipBtnText}>+60m</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.chipBtn}
                        disabled={isRowBusy}
                        onPress={() =>
                          applyQuickAction(u, { addTopupMinutes: 300 }, '+5h top-up')
                        }
                      >
                        <Text style={styles.chipBtnText}>+5h</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.chipBtn}
                        disabled={isRowBusy}
                        onPress={() =>
                          applyQuickAction(
                            u,
                            {
                              plan: 'pro',
                              monthlyMinutes: configDraft?.proMonthlyMinutes ?? 900,
                              subscriptionProductId: 'pro_monthly',
                              subscriptionExpiresAt: new Date(
                                Date.now() + 30 * 24 * 60 * 60 * 1000
                              ).toISOString(),
                              subscriptionCanceled: false,
                            },
                            'Pro Monthly (30d)'
                          )
                        }
                      >
                        <Text style={styles.chipBtnText}>Grant Pro</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.chipBtn}
                        disabled={isRowBusy}
                        onPress={() => openEditModal(u)}
                      >
                        <Text style={styles.chipBtnText}>Edit</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.chipBtn, styles.chipBtnDanger]}
                        disabled={isRowBusy}
                        onPress={() => confirmDeleteUser(u)}
                      >
                        {isRowBusy ? (
                          <ActivityIndicator size="small" color={COLORS.danger} />
                        ) : (
                          <Text style={[styles.chipBtnText, { color: COLORS.danger }]}>
                            Delete
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </>
          ) : configDraft ? (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>General & Access</Text>

                <Text style={styles.label}>Free Welcome Minutes (New Signups)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={String(configDraft.freeWelcomeMinutes)}
                  onChangeText={(v) =>
                    updateConfigField('freeWelcomeMinutes', Number(v) || 0)
                  }
                />

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Paywall Enabled</Text>
                  <Switch
                    value={configDraft.paywallEnabled}
                    onValueChange={(v) => updateConfigField('paywallEnabled', v)}
                    trackColor={{ false: COLORS.border, true: COLORS.primary }}
                    thumbColor={COLORS.white}
                  />
                </View>

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Maintenance Mode</Text>
                  <Switch
                    value={configDraft.maintenanceMode}
                    onValueChange={(v) => updateConfigField('maintenanceMode', v)}
                    trackColor={{ false: COLORS.border, true: COLORS.danger }}
                    thumbColor={COLORS.white}
                  />
                </View>

                <Text style={styles.label}>Maintenance Message</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.maintenanceMessage}
                  onChangeText={(v) => updateConfigField('maintenanceMessage', v)}
                  placeholder="Optional message shown during maintenance"
                  placeholderTextColor={COLORS.inkMuted}
                />

                <Text style={styles.label}>Support Email</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.supportEmail}
                  onChangeText={(v) => updateConfigField('supportEmail', v)}
                  autoCapitalize="none"
                />

                <Text style={styles.label}>Min App Version (Forces Update Below This)</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.minAppVersion}
                  onChangeText={(v) => updateConfigField('minAppVersion', v)}
                  placeholder="1.0.0"
                />

                <Text style={styles.label}>iOS App Store URL</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.iosStoreUrl || ''}
                  onChangeText={(v) => updateConfigField('iosStoreUrl', v)}
                  placeholder="https://apps.apple.com/app/id..."
                  autoCapitalize="none"
                />

                <Text style={styles.label}>Android Play Store URL</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.androidStoreUrl || ''}
                  onChangeText={(v) => updateConfigField('androidStoreUrl', v)}
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Backend AI Models (Server Only)</Text>
                <Text style={styles.label}>Transcription Model</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.transcriptionModel}
                  onChangeText={(v) => updateConfigField('transcriptionModel', v)}
                  autoCapitalize="none"
                />
                <Text style={styles.label}>Structuring Model</Text>
                <TextInput
                  style={styles.input}
                  value={configDraft.structuringModel}
                  onChangeText={(v) => updateConfigField('structuringModel', v)}
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Paystack Web Naira Prices (NGN)</Text>
                <View style={styles.twoCol}>
                  <View style={styles.half}>
                    <Text style={styles.label}>Pro Monthly (₦)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.proMonthlyNgn ?? 4500)}
                      onChangeText={(v) =>
                        updateConfigField('proMonthlyNgn', Number(v) || 0)
                      }
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>Pro Yearly (₦)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.proYearlyNgn ?? 45000)}
                      onChangeText={(v) =>
                        updateConfigField('proYearlyNgn', Number(v) || 0)
                      }
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.half}>
                    <Text style={styles.label}>Church Monthly (₦)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.churchMonthlyNgn ?? 25000)}
                      onChangeText={(v) =>
                        updateConfigField('churchMonthlyNgn', Number(v) || 0)
                      }
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>5h Pack (₦)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.pack5hNgn ?? 3000)}
                      onChangeText={(v) =>
                        updateConfigField('pack5hNgn', Number(v) || 0)
                      }
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.half}>
                    <Text style={styles.label}>15h Pack (₦)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.pack15hNgn ?? 7500)}
                      onChangeText={(v) =>
                        updateConfigField('pack15hNgn', Number(v) || 0)
                      }
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>40h Pack (₦)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.pack40hNgn ?? 16000)}
                      onChangeText={(v) =>
                        updateConfigField('pack40hNgn', Number(v) || 0)
                      }
                    />
                  </View>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Monthly Minute Allowances</Text>
                <View style={styles.twoCol}>
                  <View style={styles.half}>
                    <Text style={styles.label}>Pro Monthly Mins</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.proMonthlyMinutes)}
                      onChangeText={(v) =>
                        updateConfigField('proMonthlyMinutes', Number(v) || 0)
                      }
                    />
                  </View>
                  <View style={styles.half}>
                    <Text style={styles.label}>Church Monthly Mins</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={String(configDraft.churchMonthlyMinutes)}
                      onChangeText={(v) =>
                        updateConfigField('churchMonthlyMinutes', Number(v) || 0)
                      }
                    />
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, savingConfig && styles.btnDisabled]}
                onPress={handleSaveConfig}
                disabled={savingConfig}
              >
                {savingConfig ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Save System Config</Text>
                )}
              </TouchableOpacity>
            </>
          ) : null}
        </ScrollView>
      )}

      <Modal
        visible={Boolean(editingUser)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingUser(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setEditingUser(null)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit User</Text>
              <TouchableOpacity onPress={() => setEditingUser(null)}>
                <Ionicons name="close" size={22} color={COLORS.inkSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.helperText} numberOfLines={1}>
              {editingUser?.email || editingUser?.uid}
            </Text>

            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
              />

              <Text style={styles.label}>Home Church</Text>
              <TextInput
                style={styles.input}
                value={editChurch}
                onChangeText={setEditChurch}
              />

              <Text style={styles.label}>Plan</Text>
              <View style={styles.planChoiceRow}>
                {(['free', 'pro', 'church'] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[
                      styles.planChoiceBtn,
                      editPlan === p && styles.planChoiceActive,
                    ]}
                    onPress={() => setEditPlan(p)}
                  >
                    <Text
                      style={[
                        styles.planChoiceText,
                        editPlan === p && styles.planChoiceTextActive,
                      ]}
                    >
                      {p.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.twoCol}>
                <View style={styles.half}>
                  <Text style={styles.label}>Monthly Mins</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={editMonthly}
                    onChangeText={setEditMonthly}
                  />
                </View>
                <View style={styles.half}>
                  <Text style={styles.label}>Top-Up Mins</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={editTopup}
                    onChangeText={setEditTopup}
                  />
                </View>
              </View>

              <Text style={styles.label}>Subscription Expiry (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={editExpires}
                onChangeText={setEditExpires}
                placeholder="e.g. 2027-01-21"
                placeholderTextColor={COLORS.inkMuted}
              />

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Subscription Canceled</Text>
                <Switch
                  value={editCanceled}
                  onValueChange={setEditCanceled}
                  trackColor={{ false: COLORS.border, true: COLORS.danger }}
                  thumbColor={COLORS.white}
                />
              </View>
            </ScrollView>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSaveUserEdits}
              disabled={Boolean(busyId)}
            >
              {busyId ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryBtnText}>Save User Changes</Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    margin: SPACING.md,
    marginBottom: 0,
    padding: 4,
    borderRadius: RADIUS.md,
    gap: 4,
    maxWidth: 720,
    width: '94%',
    alignSelf: 'center',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
  },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.inkSecondary },
  tabTextActive: { color: COLORS.white },
  centerLoad: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 48,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  successText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.success },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  errorText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.danger },
  statsRow: { flexDirection: 'row', gap: SPACING.sm },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    alignItems: 'center',
  },
  statVal: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  statLabel: { fontSize: 11, color: COLORS.inkMuted, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.ink },
  userCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  userTopRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  userEmail: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  userSub: { fontSize: 11, color: COLORS.inkMuted, marginTop: 2 },
  planPill: {
    backgroundColor: COLORS.badgeLangBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  planPillText: { fontSize: 10, fontWeight: '800', color: COLORS.badgeLangText },
  userMetrics: { flexDirection: 'row', gap: SPACING.md, flexWrap: 'wrap' },
  metricText: { fontSize: 12, color: COLORS.inkSecondary },
  metricBold: { fontWeight: '700', color: COLORS.ink },
  actionChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipBtnDanger: { backgroundColor: COLORS.dangerBg, borderColor: '#FCA5A5' },
  chipBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.ink },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 6,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.ink, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.inkSecondary, marginTop: 6 },
  helperText: { fontSize: 12, color: COLORS.inkMuted },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    fontSize: 14,
    color: COLORS.ink,
  },
  twoCol: { flexDirection: 'row', gap: SPACING.sm },
  half: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  switchLabel: { fontSize: 13, fontWeight: '600', color: COLORS.ink },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  btnDisabled: { opacity: 0.7 },
  primaryBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.ink },
  planChoiceRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: 4 },
  planChoiceBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  planChoiceActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  planChoiceText: { fontSize: 12, fontWeight: '700', color: COLORS.inkSecondary },
  planChoiceTextActive: { color: COLORS.white },
});
