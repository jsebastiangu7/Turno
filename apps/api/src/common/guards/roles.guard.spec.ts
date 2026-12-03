import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { RolesGuard } from './roles.guard.js';

function ctx(role: Role | undefined): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => ({
        user: role ? { id: '1', email: 'x', role } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();

  it('permite la ruta si no declara roles', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(new RolesGuard(reflector).canActivate(ctx(Role.PERSONA))).toBe(true);
  });

  it('bloquea a un rol no autorizado', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockImplementation(
      (key: unknown) => (key === 'roles' ? [Role.ADMINISTRADOR] : undefined),
    );
    expect(() =>
      new RolesGuard(reflector).canActivate(ctx(Role.EMPRESA)),
    ).toThrow(ForbiddenException);
    expect(new RolesGuard(reflector).canActivate(ctx(Role.ADMINISTRADOR))).toBe(
      true,
    );
  });
});
