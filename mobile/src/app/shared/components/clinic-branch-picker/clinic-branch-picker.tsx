import { useEffect, useRef, useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { Branch } from '../../../core/models/models';
import { api } from '../../../core/services/api';
import { useAuth } from '../../../core/services/auth';
import { Select } from '../select/select';

interface Props {
  value: number | null;
  onChange: (branchId: number) => void;
  /** Avisa con la lista de sucursales activas (vacía si no se pudo cargar). */
  onLoaded?: (branches: Branch[]) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Selector de sucursal para quien trabaja en varias. Elige la del usuario (o la primera activa)
 * y avisa con `onLoaded`; si solo hay una, no se muestra.
 */
export function ClinicBranchPicker({ value, onChange, onLoaded, style }: Props) {
  const t = useT();
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const latest = useRef({ value, onChange, onLoaded });
  latest.current = { value, onChange, onLoaded };
  const ownBranch = user?.branchId ?? null;

  useEffect(() => {
    let alive = true;
    api
      .branches()
      .then((all) => {
        if (!alive) return;
        const active = all.filter((branch) => branch.active);
        setBranches(active);
        const chosen =
          active.find((branch) => branch.id === latest.current.value) ??
          active.find((branch) => branch.id === ownBranch) ??
          active[0];
        latest.current.onLoaded?.(active);
        if (chosen) latest.current.onChange(chosen.id);
      })
      .catch(() => {
        if (alive) latest.current.onLoaded?.([]);
      });
    return () => {
      alive = false;
    };
  }, [ownBranch]);

  if (ownBranch !== null || branches.length < 2) return null;
  return (
    <Select
      pill
      style={style}
      label={t('agenda.branch')}
      value={value}
      options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
      onChange={onChange}
    />
  );
}
