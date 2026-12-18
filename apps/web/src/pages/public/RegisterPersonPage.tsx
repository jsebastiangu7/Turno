import { useState } from 'react';
import { Controller, useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthShell } from '../../components/AuthShell';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Input, Select, Textarea } from '../../components/ui';
import { LocationPicker } from '../../components/LocationPicker';
import { ChipSelect, DAYS, SLOTS, TagInput } from '../../components/TagInput';
import { catalogService } from '../../services/catalog.service';
import { profileService } from '../../services/profile.service';
import { useAuth } from '../../contexts/AuthContext';
import { DOCUMENT_TYPES, docNumberSchema, isAdult, latLngSchema, passwordSchema, phoneSchema } from '../../utils/validation';

const schema = z
  .object({
    firstName: z.string().trim().min(2, 'Ingresa tu nombre'),
    lastName: z.string().trim().min(2, 'Ingresa tus apellidos'),
    documentType: z.enum(['CC', 'CE', 'PPT', 'PASAPORTE']),
    documentNumber: docNumberSchema,
    birthDate: z.string().refine((v) => isAdult(v), 'Debes ser mayor de edad'),
    phone: phoneSchema,
    email: z.string().trim().email('Correo inválido'),
    password: passwordSchema,
    confirm: z.string(),
    occupation: z.string().trim().max(100).optional(),
    experience: z.string().trim().max(1000).optional(),
    skills: z.array(z.string()).max(30),
    sectorIds: z.array(z.string()),
    days: z.array(z.number()),
    slots: z.array(z.enum(['MANANA', 'TARDE', 'NOCHE', 'MADRUGADA'])),
    city: z.string().trim().min(2, 'Ingresa tu ciudad'),
    address: z.string().trim().min(3, 'Ingresa una dirección o punto de referencia'),
    location: latLngSchema.nullable().refine((v) => v !== null, 'Marca tu ubicación en el mapa'),
    locationConsent: z.boolean().refine((v) => v, 'Necesitamos tu consentimiento para mostrarte turnos cercanos'),
    acceptTerms: z.boolean().refine((v) => v, 'Debes aceptar los términos'),
  })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden' });

type FormIn = z.input<typeof schema>;
type Form = z.output<typeof schema>;

const STEPS: { title: string; fields: (keyof FormIn)[] }[] = [
  {
    title: 'Tus datos',
    fields: ['firstName', 'lastName', 'documentType', 'documentNumber', 'birthDate', 'phone', 'email', 'password', 'confirm'],
  },
  { title: 'Perfil laboral', fields: ['occupation', 'experience', 'skills', 'sectorIds', 'days', 'slots'] },
  { title: 'Ubicación', fields: ['city', 'address', 'location', 'locationConsent', 'acceptTerms'] },
];

export function RegisterPersonPage() {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { setSession } = useAuth();
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: catalogService.sectors });
  const {
    register,
    control,
    handleSubmit,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      documentType: 'CC',
      skills: [],
      sectorIds: [],
      days: [],
      slots: [],
      location: null,
      locationConsent: false,
      acceptTerms: false,
    },
  });

  const next = async () => {
    if (await trigger(STEPS[step].fields)) setStep((s) => s + 1);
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
      const res = await profileService.registerPerson({
        email: d.email,
        password: d.password,
        firstName: d.firstName,
        lastName: d.lastName,
        documentType: d.documentType,
        documentNumber: d.documentNumber,
        birthDate: d.birthDate,
        phone: d.phone,
        city: d.city,
        address: d.address,
        occupation: d.occupation || undefined,
        experience: d.experience || undefined,
        skills: d.skills,
        sectorIds: d.sectorIds,
        availability: { days: d.days, slots: d.slots },
        location: d.location!,
        locationConsent: d.locationConsent,
        acceptTerms: d.acceptTerms,
      });
      await setSession(res.accessToken, '/persona/documentos');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos completar el registro');
    }
  };

  return (
    <AuthShell
      theme="persona"
      wide
      title="Turnos por horas, cerca de tu casa."
      points={[
        'Gratis, siempre.',
        'Ideal si estudias: tú eliges tus horarios.',
        'Ves el pago y el horario antes de aceptar.',
        'Tu ubicación exacta nunca se muestra.',
      ]}
    >
      <div>
        <h1>Crea tu perfil</h1>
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
            <div className="grid-2">
              <Input label="Nombre" autoComplete="given-name" {...register('firstName')} error={errors.firstName?.message} />
              <Input label="Apellidos" autoComplete="family-name" {...register('lastName')} error={errors.lastName?.message} />
              <Select label="Tipo de documento" {...register('documentType')}>
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
              <Input
                label="Número de documento"
                inputMode="numeric"
                {...register('documentNumber')}
                error={errors.documentNumber?.message}
              />
              <Input label="Fecha de nacimiento" type="date" {...register('birthDate')} error={errors.birthDate?.message} />
              <Input label="Celular" type="tel" autoComplete="tel" {...register('phone')} error={errors.phone?.message} />
            </div>
            <Input label="Correo electrónico" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
            <div className="grid-2">
              <Input
                label="Contraseña"
                type="password"
                autoComplete="new-password"
                {...register('password')}
                error={errors.password?.message}
                hint="8+ caracteres, mayúscula, minúscula y número"
              />
              <Input
                label="Confirmar contraseña"
                type="password"
                autoComplete="new-password"
                {...register('confirm')}
                error={errors.confirm?.message}
              />
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Input label="Ocupación" placeholder="Ej: mesero, logística, impulsadora" {...register('occupation')} />
            <Textarea label="Experiencia" placeholder="Cuéntanos brevemente dónde has trabajado" {...register('experience')} />
            <Controller
              name="skills"
              control={control}
              render={({ field }) => (
                <TagInput
                  label="Habilidades"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Ej: bartender"
                  hint="Las empresas pueden pedir habilidades específicas."
                />
              )}
            />
            <Controller
              name="sectorIds"
              control={control}
              render={({ field }) => (
                <ChipSelect
                  label="Sectores de interés"
                  options={(sectors.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              name="days"
              control={control}
              render={({ field }) => <ChipSelect label="Días disponibles" options={DAYS} value={field.value} onChange={field.onChange} />}
            />
            <Controller
              name="slots"
              control={control}
              render={({ field }) => (
                <ChipSelect label="Franjas disponibles" options={SLOTS} value={field.value} onChange={field.onChange} />
              )}
            />
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid-2">
              <Input label="Ciudad" autoComplete="address-level2" {...register('city')} error={errors.city?.message} />
              <Input
                label="Dirección o punto de referencia"
                autoComplete="street-address"
                {...register('address')}
                error={errors.address?.message}
              />
            </div>
            <Controller
              name="location"
              control={control}
              render={({ field }) => (
                <LocationPicker
                  label="Tu ubicación de referencia"
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.location?.message}
                  hint="Solo la usamos para calcular distancias. Nadie verá tu ubicación exacta."
                />
              )}
            />
            <label className="check">
              <input type="checkbox" {...register('locationConsent')} />
              <span>Autorizo a Turnea a usar mi ubicación para mostrarme turnos cercanos. Puedo actualizarla cuando quiera.</span>
            </label>
            {errors.locationConsent && <span className="error small">{errors.locationConsent.message}</span>}
            <label className="check">
              <input type="checkbox" {...register('acceptTerms')} />
              <span>Acepto los términos de uso y la política de tratamiento de datos personales (Ley 1581 de 2012).</span>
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
              Crear mi perfil
            </Button>
          )}
        </div>
      </form>
    </AuthShell>
  );
}
