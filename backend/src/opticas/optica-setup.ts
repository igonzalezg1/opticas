import type { EntityManager } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { timezoneOfState } from '../common/mexico';
import { newJoinCode, Optica, slugify } from './optica.entity';

/** El slug del nombre; si ya existe se le agrega `-2`, `-3`… */
export async function uniqueSlug(
  manager: EntityManager,
  name: string,
): Promise<string> {
  const base = slugify(name);
  for (let attempt = 1; ; attempt += 1) {
    const slug = attempt === 1 ? base : `${base}-${attempt}`;
    if (!(await manager.existsBy(Optica, { slug }))) return slug;
  }
}

/** Crea la óptica con su primera sucursal: sin sucursal no hay existencias, agenda ni caja. */
export async function createOpticaWithBranch(
  manager: EntityManager,
  input: { name: string; state?: string | null; city?: string | null },
): Promise<{ optica: Optica; branch: Branch }> {
  const timezone = timezoneOfState(input.state);
  const optica = await manager.save(
    manager.create(Optica, {
      name: input.name.trim(),
      slug: await uniqueSlug(manager, input.name),
      joinCode: newJoinCode(),
      timezone,
    }),
  );
  const branch = await manager.save(
    manager.create(Branch, {
      opticaId: optica.id,
      name: 'Matriz',
      state: input.state ?? null,
      city: input.city?.trim() || null,
      timezone,
    }),
  );
  return { optica, branch };
}
