import { ValidationService } from './validation.service.js';

describe('ValidationService.compute', () => {
  const req = [{ id: 'a' }, { id: 'b' }];

  it('sin documentos → PENDIENTE_DOCUMENTACION', () => {
    expect(ValidationService.compute(req, [])).toBe('PENDIENTE_DOCUMENTACION');
  });
  it('todos cargados sin revisar → EN_REVISION', () => {
    expect(
      ValidationService.compute(req, [
        { documentTypeId: 'a', status: 'APROBADO' },
        { documentTypeId: 'b', status: 'PENDIENTE' },
      ]),
    ).toBe('EN_REVISION');
  });
  it('alguno rechazado → RECHAZADO', () => {
    expect(
      ValidationService.compute(req, [
        { documentTypeId: 'a', status: 'RECHAZADO' },
      ]),
    ).toBe('RECHAZADO');
  });
  it('todos aprobados → VALIDADO (los opcionales no bloquean)', () => {
    expect(
      ValidationService.compute(req, [
        { documentTypeId: 'a', status: 'APROBADO' },
        { documentTypeId: 'b', status: 'APROBADO' },
        { documentTypeId: 'opcional', status: 'PENDIENTE' },
      ]),
    ).toBe('VALIDADO');
  });
});
