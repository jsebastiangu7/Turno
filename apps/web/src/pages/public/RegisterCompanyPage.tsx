import { useState } from 'react';
import { Controller, useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthShell } from '../../components/AuthShell';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Input, Select } from '../../components/ui';
import { LocationPicker } from '../../components/LocationPicker';
import { catalogService } from '../../services/catalog.service';
import { profileService } from '../../services/profile.service';
import { useAuth } from '../../contexts/AuthContext';
import { nitCheckDigit } from '../../utils/nit';
import { DOCUMENT_TYPES, docNumberSchema, latLngSchema, passwordSchema, phoneSchema } from '../../utils/validation';

const COMPANY_TYPES = [
  { value: 'SAS', label: 'S.A.S.' },
  { value: 'LTDA', label: 'Limitada' },
  { value: 'SA', label: 'S.A.' },
  { value: 'SCA', label: 'S.C.A.' },
  { value: 'EU', label: 'Empresa unipersonal' },
  { value: 'PERSONA_NATURAL', label: 'Persona natural con negocio' },
  { value: 'ESAL', label: 'Entidad sin ánimo de lucro' },
  { value: 'OTRA', label: 'Otra' },
];

const schema = z
  .object({
    legalName: z.string().trim().min(2, 'Ingresa la razón social'),
    tradeName: z.string().trim().min(2, 'Ingresa el nombre comercial'),
    nit: z
      .string()
      .trim()
      .regex(/^[\d.\s-]{6,20}$/, 'NIT inválido (sin dígito de verificación)'),
    verificationDigit: z.string().regex(/^\d$/, 'Dígito inválido'),
    companyType: z.string().min(1),
    economicActivity: z.string().trim().min(3, 'Ingresa la actividad económica (CIIU)'),
    sectorId: z.string().min(1, 'Selecciona un sector'),
    phone: phoneSchema,
    corporateEmail: z.string().trim().email('Correo corporativo inválido'),
    website: z.string().trim().optional(),
    repName: z.string().trim().min(3, 'Ingresa el nombre del representante legal'),
    repDocType: z.enum(['CC', 'CE', 'PPT', 'PASAPORTE']),
    repDocNumber: docNumberSchema,
    contactName: z.string().trim().min(3, 'Ingresa el nombre de contacto'),
    contactPhone: phoneSchema,
    contactEmail: z.union([z.literal(''), z.string().trim().email('Correo inválido')]).optional(),
    city: z.string().trim().min(2, 'Ingresa la ciudad'),
    address: z.string().trim().min(3, 'Ingresa la dirección'),
    location: latLngSchema.nullable().refine((v) => v !== null, 'Marca la ubicación en el mapa'),
    email: z.string().trim().email('Correo inválido'),
    password: passwordSchema,
    confirm: z.string(),
    acceptTerms: z.boolean().refine((v) => v, 'Debes aceptar los términos'),
  })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden' })
  .refine((d) => nitCheckDigit(d.nit) === Number(d.verificationDigit), { path: ['verificationDigit'], message: 'No corresponde al NIT' });

type FormIn = z.input<typeof schema>;
type Form = z.output<typeof schema>;

const STEPS: { title: string; fields: (keyof FormIn)[] }[] = [
  {
    title: 'Empresa',
    fields: [
      'legalName',
      'tradeName',
      'nit',
      'verificationDigit',
      'companyType',
      'economicActivity',
      'sectorId',
      'phone',
      'corporateEmail',
      'website',
    ],
  },
  { title: 'Representante y contacto', fields: ['repName', 'repDocType', 'repDocNumber', 'contactName', 'contactPhone', 'contactEmail'] },
  { title: 'Sede y acceso', fields: ['city', 'address', 'location', 'email', 'password', 'confirm', 'acceptTerms'] },
];

export function RegisterCompanyPage() {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { setSession } = useAuth();
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: catalogService.sectors });
  const {
    register,
    control,
    handleSubmit,
    trigger,
    watch,
    getValues,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, Form>({
    resolver: zodResolver(schema),
    defaultValues: { companyType: 'SAS', repDocType: 'CC', sectorId: '', location: null, acceptTerms: false },
  });
  const dv = nitCheckDigit(watch('nit') ?? '');

  const next = async () => {
    setError(null);
    if (!(await trigger(STEPS[step].fields))) return;
    // Las validaciones cruzadas (dígito de verificación) solo corren con el formulario completo:
    // se revisan aquí para no descubrirlas al final, en un paso que ya no está visible.
    if (step === 0) {
      const expected = nitCheckDigit(getValues('nit') ?? '');
      if (expected !== null && expected !== Number(getValues('verificationDigit'))) {
        setFieldError('verificationDigit', { type: 'manual', message: `No corresponde al NIT (debería ser ${expected})` });
        return;
      }
    }
    setStep((s) => s + 1);
  };

  // Si al enviar hay errores en un paso anterior, se lleva al usuario a ese paso y se le avisa.
  const onInvalid = (errs: FieldErrors<FormIn>) => {
    const target = STEPS.findIndex((s) => s.fields.some((f) => errs[f]));
    if (target >= 0 && target !== step) setStep(target);
    setError(`Revisa los campos marcados en el paso "${STEPS[target >= 0 ? target : step].title}".`);
  };

  const onSubmit = async (d: Form) => {
    setError(null);
    try {
      const res = await profileService.registerCompany({
        email: d.email,
        password: d.password,
        legalName: d.legalName,
        tradeName: d.tradeName,
        nit: d.nit,
        verificationDigit: d.verificationDigit,
        companyType: d.companyType,
        economicActivity: d.economicActivity,
        sectorId: d.sectorId,
        address: d.address,
        city: d.city,
        phone: d.phone,
        corporateEmail: d.corporateEmail,
        website: d.website || undefined,
        legalRepresentative: { fullName: d.repName, documentType: d.repDocType, documentNumber: d.repDocNumber },
        contactName: d.contactName,
        contactPhone: d.contactPhone,
        contactEmail: d.contactEmail || undefined,
        location: d.location!,
        acceptTerms: d.acceptTerms,
      });
      await setSession(res.accessToken, '/empresa/documentos');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos completar el registro');
    }
  };

  return (
    <AuthShell
      theme="empresa"
      wide
      title="Publica turnos y llénalos con gente cerca."
      points={['Gratis hasta 2 eventos al mes.', 'Cupos ilimitados por evento.', 'Candidatos ordenados por distancia.']}
    >
      <div>
        <h1>Registra tu empresa</h1>
        <p className="muted">
          Paso {step + 1} de {STEPS.length}: {STEPS[step].title}
        </p>
      </div>
      <div className="steps" aria-hidden="true">
        {STEPS.map((_, i) => (
          <span key={i} className={i <= step ? 'done' : ''} />
        ))}
      </div>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <form className="stack" onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate>
        {step === 0 && (
          <>
            <Input label="Razón social" {...register('legalName')} error={errors.legalName?.message} />
            <Input label="Nombre comercial" {...register('tradeName')} error={errors.tradeName?.message} />
            <div className="grid-2">
              <Input label="NIT (sin dígito de verificación)" inputMode="numeric" {...register('nit')} error={errors.nit?.message} />
              <Input
                label="Dígito de verificación"
                inputMode="numeric"
                maxLength={1}
                {...register('verificationDigit')}
                error={errors.verificationDigit?.message}
                hint={dv !== null ? `Según el NIT debería ser ${dv}` : undefined}
              />
              <Select label="Tipo de empresa" {...register('companyType')}>
                {COMPANY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
              <Select label="Sector" {...register('sectorId')} error={errors.sectorId?.message}>
                <option value="">Selecciona…</option>
                {(sectors.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <Input
              label="Actividad económica (CIIU)"
              placeholder="Ej: 7310 Publicidad"
              {...register('economicActivity')}
              error={errors.economicActivity?.message}
            />
            <div className="grid-2">
              <Input label="Teléfono" type="tel" {...register('phone')} error={errors.phone?.message} />
              <Input label="Correo corporativo" type="email" {...register('corporateEmail')} error={errors.corporateEmail?.message} />
            </div>
            <Input label="Sitio web (opcional)" {...register('website')} />
          </>
        )}

        {step === 1 && (
          <>
            <h3>Representante legal</h3>
            <Input label="Nombre completo" {...register('repName')} error={errors.repName?.message} />
            <div className="grid-2">
              <Select label="Tipo de documento" {...register('repDocType')}>
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
              <Input label="Número de documento" {...register('repDocNumber')} error={errors.repDocNumber?.message} />
            </div>
            <h3>Persona de contacto</h3>
            <div className="grid-2">
              <Input label="Nombre" {...register('contactName')} error={errors.contactName?.message} />
              <Input label="Celular" type="tel" {...register('contactPhone')} error={errors.contactPhone?.message} />
            </div>
            <Input label="Correo de contacto (opcional)" type="email" {...register('contactEmail')} error={errors.contactEmail?.message} />
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid-2">
              <Input label="Ciudad" {...register('city')} error={errors.city?.message} />
              <Input label="Dirección de la sede" {...register('address')} error={errors.address?.message} />
            </div>
            <Controller
              name="location"
              control={control}
              render={({ field }) => (
                <LocationPicker
                  label="Ubicación de la sede"
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.location?.message}
                  hint="Desde aquí se solicitan normalmente los turnos. Cada turno puede tener otra ubicación (ej. un evento)."
                />
              )}
            />
            <h3>Acceso a Turnea</h3>
            <Input label="Correo de acceso" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
            <div className="grid-2">
              <Input
                label="Contraseña"
                type="password"
                autoComplete="new-password"
                {...register('password')}
                error={errors.password?.message}
              />
              <Input
                label="Confirmar contraseña"
                type="password"
                autoComplete="new-password"
                {...register('confirm')}
                error={errors.confirm?.message}
              />
            </div>
            <label className="check">
              <input type="checkbox" {...register('acceptTerms')} />
              <span>
                Acepto los términos de uso y la política de tratamiento de datos. Entiendo que Turnea es un intermediario y no actúa como
                empresa de servicios temporales.
              </span>
            </label>
            {errors.acceptTerms && <span className="error small">{errors.acceptTerms.message}</span>}
          </>
        )}

        <div className="row-between">
          {step > 0 ? (
            <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
              Atrás
            </Button>
          ) : (
            <Link to="/login" className="small">
              Ya tengo cuenta
            </Link>
          )}
          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={next}>
              Continuar
            </Button>
          ) : (
            <Button type="submit" loading={isSubmitting}>
              Registrar empresa
            </Button>
          )}
        </div>
      </form>
    </AuthShell>
  );
}
