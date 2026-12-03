import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';
/** Restringe una ruta o controlador a los roles indicados (RBAC aplicado en el backend). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
