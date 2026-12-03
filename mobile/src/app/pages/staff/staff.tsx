import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { Branch, Optica, OPTICA_ROLES, StaffMember, UserRole } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { useToasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

const ALL_BRANCHES = 0;

const emptyForm = () => ({
  name: '',
  email: '',
  role: 'seller' as UserRole,
  branchId: ALL_BRANCHES,
  commissionRate: '0',
});

/** Quién trabaja en la óptica: altas, puestos, sucursal, comisión y solicitudes por aprobar. */
export function StaffPage() {
  const t = useT();
  const toasts = useToasts();
  const myId = useAuth().user?.id;

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [optica, setOptica] = useState<Optica | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  /** `null` = cerrado; `0` = persona nueva; otro = la que se edita. */
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());

  useEffect(() => {
    Promise.all([api.staff(), api.branches(), api.optica()])
      .then(([loadedStaff, loadedBranches, loadedOptica]) => {
        setStaff(loadedStaff);
        setBranches(loadedBranches);
        setOptica(loadedOptica);
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)))
      .finally(() => setLoading(false));
  }, []);

  const pending = useMemo(() => staff.filter((member) => !member.approved), [staff]);
  const members = useMemo(() => staff.filter((member) => member.approved), [staff]);

  const branchName = (id: number | null) =>
    id ? branches.find((branch) => branch.id === id)?.name ?? '' : t('settings.staff.allBranches');

  const open = (member?: StaffMember) => {
    setFormError('');
    setForm(
      member
        ? {
            name: member.name,
            email: member.email,
            role: member.role,
            branchId: member.branchId ?? ALL_BRANCHES,
            commissionRate: String(member.commissionRate),
          }
        : emptyForm()
    );
    setEditingId(member?.id ?? 0);
  };

  const save = async () => {
    if (editingId === null || saving) return;
    setSaving(true);
    setFormError('');
    const changes = {
      name: form.name.trim(),
      branchId: form.role !== 'owner' && form.branchId ? form.branchId : null,
      commissionRate: Number(form.commissionRate) || 0,
    };
    try {
      if (editingId === 0) {
        const created = await api.createStaff({
          ...changes,
          email: form.email.trim(),
          role: form.role,
        });
        if (changes.commissionRate) {
          await api.updateStaff(created.id, { commissionRate: changes.commissionRate });
        }
        toasts.success(t('settings.staff.created'));
      } else {
        // El API no deja que alguien cambie su propio puesto.
        await api.updateStaff(
          editingId,
          editingId === myId ? changes : { ...changes, role: form.role }
        );
        toasts.success(t('settings.staff.saved'));
      }
      setStaff(await api.staff());
      setEditingId(null);
    } catch (reason) {
      setFormError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const run = (action: () => Promise<unknown>, done: string) => {
    setError('');
    return action()
      .then(async () => {
        setStaff(await api.staff());
        toasts.success(done);
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)));
  };

  const invite = async (member: StaffMember) => {
    setError('');
    try {
      const { inviteSent } = await api.inviteStaff(member.id);
      toasts.info(t(inviteSent ? 'settings.staff.inviteSent' : 'settings.staff.inviteWait'));
    } catch (reason) {
      setError(apiErrorMessage(reason));
    }
  };

  const shareCode = (code: string) => Share.share({ message: code }).catch(() => undefined);

  const regenerateCode = async () => {
    try {
      setOptica(await api.regenerateJoinCode());
      toasts.success(t('settings.staff.joinCode.regenerated'));
    } catch (reason) {
      setError(apiErrorMessage(reason));
    }
  };

  const needsBranch = form.role !== 'owner';
  const branchOptions = branches
    .filter((branch) => branch.active)
    .map((branch) => ({ value: branch.id, label: branch.name }));
  const canSave =
    !saving &&
    form.name.trim().length >= 2 &&
    (editingId !== 0 || !!form.email.trim()) &&
    (!needsBranch || form.branchId !== ALL_BRANCHES);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('settings.staff.title')} subtitle={t('settings.staff.lead')} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Button
            variant="dark"
            icon="user-plus"
            label={t('settings.staff.add')}
            onPress={() => open()}
          />
          <ErrorNote message={error} />
          {loading ? (
            <Skeleton style={styles.skeleton} />
          ) : (
            <>
              {pending.length ? (
                <View>
                  <AppText variant="overline" style={styles.overline}>
                    {t('settings.staff.pending')}
                  </AppText>
                  <Card flush>
                    {pending.map((member, index) => (
                      <View key={member.id} style={[styles.member, index > 0 && styles.divider]}>
                        <View style={styles.row}>
                          <Avatar name={member.name} size={40} />
                          <View style={styles.flex}>
                            <AppText weight="semibold" numberOfLines={1}>
                              {member.name}
                            </AppText>
                            <AppText variant="small" style={styles.muted} numberOfLines={1}>
                              {member.email}
                            </AppText>
                            <AppText variant="small" style={styles.muted} numberOfLines={1}>
                              {t('settings.staff.requestedBranch', {
                                branch: branchName(member.branchId),
                              })}
                            </AppText>
                          </View>
                        </View>
                        <View style={styles.actions}>
                          <Button
                            size="sm"
                            variant="dark"
                            label={t('settings.staff.approve')}
                            onPress={() =>
                              run(() => api.approveStaff(member.id), t('settings.staff.approved'))
                            }
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            label={t('settings.staff.reject')}
                            onPress={() =>
                              run(() => api.rejectStaff(member.id), t('settings.staff.rejected'))
                            }
                          />
                        </View>
                      </View>
                    ))}
                  </Card>
                  <AppText variant="small" style={styles.hint}>
                    {t('settings.staff.pendingHint')}
                  </AppText>
                </View>
              ) : null}

              <Card flush>
                {members.map((member, index) => (
                  <View
                    key={member.id}
                    style={[
                      styles.member,
                      index > 0 && styles.divider,
                      !member.active && styles.inactive,
                    ]}
                  >
                    <View style={styles.row}>
                      <Avatar name={member.name} size={40} />
                      <View style={styles.flex}>
                        <View style={styles.titleRow}>
                          <AppText weight="semibold" numberOfLines={1} style={styles.name}>
                            {member.name}
                          </AppText>
                          {member.id === myId ? <Badge label={t('settings.staff.you')} /> : null}
                          {!member.active ? (
                            <Badge tone="neutral" label={t('settings.staff.inactive')} />
                          ) : !member.emailVerified ? (
                            <Badge tone="warning" label={t('settings.staff.notVerified')} />
                          ) : null}
                        </View>
                        <AppText variant="small" style={styles.muted} numberOfLines={1}>
                          {t(`nav.panel.roles.${member.role}`)} · {branchName(member.branchId)}
                        </AppText>
                        <AppText variant="small" style={styles.subtle} numberOfLines={1}>
                          {member.email}
                        </AppText>
                      </View>
                    </View>
                    <View style={styles.actions}>
                      {member.active && !member.emailVerified ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          label={t('settings.staff.invite')}
                          onPress={() => invite(member)}
                        />
                      ) : null}
                      <Button
                        size="sm"
                        variant="secondary"
                        label={t('settings.staff.edit')}
                        onPress={() => open(member)}
                      />
                      {member.id !== myId ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          label={t(
                            member.active ? 'settings.staff.deactivate' : 'settings.staff.activate'
                          )}
                          onPress={() =>
                            run(
                              () => api.updateStaff(member.id, { active: !member.active }),
                              t('settings.staff.saved')
                            )
                          }
                        />
                      ) : null}
                    </View>
                  </View>
                ))}
              </Card>

              {optica ? (
                <Card style={styles.code}>
                  <View>
                    <AppText weight="semibold">{t('settings.staff.joinCode.title')}</AppText>
                    <AppText variant="small" style={styles.muted}>
                      {t('settings.staff.joinCode.hint')}
                    </AppText>
                  </View>
                  <View style={styles.codeBox}>
                    <AppText variant="h2" style={styles.codeText} selectable>
                      {optica.joinCode}
                    </AppText>
                  </View>
                  <View style={styles.actions}>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="share"
                      label={t('common.share')}
                      onPress={() => shareCode(optica.joinCode)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      label={t('settings.staff.joinCode.regenerate')}
                      onPress={regenerateCode}
                    />
                  </View>
                </Card>
              ) : null}
            </>
          )}
        </ScrollView>

        <Modal
          open={editingId !== null}
          title={t(editingId ? 'settings.staff.edit' : 'settings.staff.add')}
          onClose={() => setEditingId(null)}
        >
          <View style={styles.form}>
            <TextField
              label={t('settings.staff.name')}
              maxLength={80}
              autoCapitalize="words"
              value={form.name}
              onChangeText={(name) => setForm((current) => ({ ...current, name }))}
            />
            {editingId === 0 ? (
              <TextField
                label={t('settings.staff.email')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={120}
                value={form.email}
                onChangeText={(email) => setForm((current) => ({ ...current, email }))}
              />
            ) : null}
            {editingId !== myId ? (
              <View>
                <Select
                  label={t('settings.staff.role')}
                  value={form.role}
                  options={OPTICA_ROLES.map((role) => ({
                    value: role,
                    label: t(`nav.panel.roles.${role}`),
                  }))}
                  onChange={(role) => setForm((current) => ({ ...current, role }))}
                />
                <AppText variant="small" style={styles.hint}>
                  {t(`settings.staff.roleHints.${form.role}`)}
                </AppText>
              </View>
            ) : null}
            {needsBranch ? (
              <Select
                label={t('settings.staff.branch')}
                placeholder={t('settings.staff.branchChoose')}
                value={form.branchId === ALL_BRANCHES ? null : form.branchId}
                options={branchOptions}
                onChange={(branchId) => setForm((current) => ({ ...current, branchId }))}
              />
            ) : (
              <AppText variant="small" style={styles.hint}>
                {t('settings.staff.ownerSeesAll')}
              </AppText>
            )}
            <TextField
              label={t('settings.staff.commission')}
              keyboardType="decimal-pad"
              maxLength={5}
              value={form.commissionRate}
              onChangeText={(commissionRate) =>
                setForm((current) => ({ ...current, commissionRate }))
              }
            />
            <ErrorNote message={formError} />
            <View style={styles.footer}>
              <Button
                variant="ghost"
                label={t('settings.staff.cancel')}
                onPress={() => setEditingId(null)}
              />
              <Button
                variant="dark"
                label={t('settings.staff.save')}
                disabled={!canSave}
                onPress={save}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40, gap: 14 },
    skeleton: { height: 112, borderRadius: radius.lg },
    overline: { marginBottom: 8, color: colors.muted },
    member: { gap: 12, padding: 16 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    inactive: { opacity: 0.6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    name: { flexShrink: 1 },
    muted: { marginTop: 2, color: colors.muted },
    subtle: { color: colors.subtle },
    hint: { marginTop: 6, color: colors.muted },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    code: { gap: 14 },
    codeBox: {
      alignItems: 'center',
      paddingVertical: 14,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    codeText: { letterSpacing: 3, fontVariant: ['tabular-nums'] },
    form: { gap: 16 },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  })
);
