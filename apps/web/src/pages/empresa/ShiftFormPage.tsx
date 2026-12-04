import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { catalogService } from '../../services/catalog.service';
import { shiftsService } from '../../services/shifts.service';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Button, Input, PageHead, Select, Textarea } from '../../components/ui';
import { LocationPicker } from '../../components/LocationPicker';
import { ChipSelect, TagInput } from '../../components/TagInput';
import { formatMoney } from '../../utils/format';
import { latLngSchema } from '../../utils/validation';
import { UNIFORM_ITEMS, isFoodBenefit, isUniformBenefit } from '../../utils/shiftExtras';

/** Combina fecha + horas. Si la hora final es menor o igual, el turno termina al día siguiente. */
export function buildRange(date: string, start: string, end: string) {
  if (!date || !start || !end) return null;
  const s = new Date(`${date}T${start}`);
  const e = new Date(`${date}T${end}`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  if (e <= s) e.setDate(e.getDate() + 1);
  return { startsAt: s, endsAt: e, hours: (e.getTime() - s.getTime()) / 3_600_000 };
}

const schema = z
  .object({
    title: z.string().trim().min(5, 'Mínimo 5 caracteres').max(120),
    description: z.string().trim().min(10, 'Describe las funciones (mínimo 10 caracteres)').max(3000),
    sectorId: z.string().min(1, 'Selecciona un sector'),
    date: z.string().min(1, 'Selecciona la fecha'),
    start: z.string().min(1, 'Hora de inicio'),
    end: z.string().min(1, 'Hora de fin'),
    requiredSlots: z.coerce.number<string | number>().int('Número entero').min(1, 'Mínimo 1 persona').max(500, 'Máximo 500'),
    paymentType: z.enum(['FIJO', 'NEGOCIABLE']),
    rateUnit: z.enum(['POR_TURNO', 'POR_HORA']),
    amount: z.coerce.number<string | number>().min(1000, 'Valor mínimo $1.000'),
    minAge: z.union([z.literal(''), z.coerce.number<string | number>().int().min(18, 'Mínimo 18 años').max(80)]).optional(),
    requirements: z.array(z.string()),
    requiredSkills: z.array(z.string()),
    benefitIds: z.array(z.string()),
    uniformItems: z.array(z.enum(['CAMISA', 'PANTALON', 'GORRA', 'CALZADO', 'CHALECO'])),
    uniformReturnable: z.boolean(),
    foodDetails: z.string().trim().max(500, 'Máximo 500 caracteres'),
    useCompanyLocation: z.boolean(),
    locationName: z.string().trim().max(120).optional(),
    address: z.string().trim().optional(),
    city: z.string().trim().optional(),
    point: latLngSchema.nullable(),
  })
  .superRefine((d, ctx) => {
    const r = buildRange(d.date, d.start, d.end);
    if (r && r.hours > 24) ctx.addIssue({ code: 'custom', path: ['end'], message: 'Un turno no puede durar más de 24 horas' });
    if (r && r.startsAt.getTime() < Date.now() + 30 * 60_000) ctx.addIssue({ code: 'custom', path: ['start'], message: 'Debe empezar al menos 30 minutos desde ahora' });
    if (!d.useCompanyLocation) {
      if (!d.address || d.address.length < 3) ctx.addIssue({ code: 'custom', path: ['address'], message: 'Ingresa la dirección del lugar' });
      if (!d.city || d.city.length < 2) ctx.addIssue({ code: 'custom', path: ['city'], message: 'Ingresa la ciudad' });
      if (!d.point) ctx.addIssue({ code: 'custom', path: ['point'], message: 'Marca el lugar en el mapa' });
    }
  });

type FormIn = z.input<typeof schema>;
type Form = z.output<typeof schema>;

export function ShiftFormPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: catalogService.sectors });
  const benefits = useQuery({ queryKey: ['benefits'], queryFn: catalogService.benefits });
  const validated = user?.company?.validationStatus === 'VALIDADO';

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors },
  } = useForm<FormIn, unknown, Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      sectorId: '',
      date: '',
      start: '',
      end: '',
      requiredSlots: 1,
      paymentType: 'FIJO',
      rateUnit: 'POR_TURNO',
      amount: '',
      minAge: '',
      requirements: [],
      requiredSkills: [],
      benefitIds: [],
      uniformItems: [],
      uniformReturnable: false,
      foodDetails: '',
      useCompanyLocation: false,
      locationName: '',
      address: '',
      city: '',
      point: null,
    },
  });

  const create = useMutation({
    mutationFn: ({ f, publish }: { f: Form; publish: boolean }) => {
      const r = buildRange(f.date, f.start, f.end)!;
      // Dotación y alimentación solo se envían si se eligió el beneficio correspondiente
      const chosen = (benefits.data ?? []).filter((b) => f.benefitIds.includes(b.id));
      const withUniform = chosen.some((b) => isUniformBenefit(b.name));
      const withFood = chosen.some((b) => isFoodBenefit(b.name));
      return shiftsService.create({
        sectorId: f.sectorId,
        title: f.title,
        description: f.description,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        paymentType: f.paymentType,
        rateUnit: f.rateUnit,
        amount: f.amount,
        requiredSlots: f.requiredSlots,
        minAge: f.minAge === '' || f.minAge === undefined ? undefined : f.minAge,
        requirements: f.requirements,
        requiredSkills: f.requiredSkills,
        benefitIds: f.benefitIds,
        uniformItems: withUniform ? f.uniformItems : [],
        uniformReturnable: withUniform ? f.uniformReturnable : false,
        foodDetails: withFood ? f.foodDetails || undefined : undefined,
        publish,
        location: f.useCompanyLocation
          ? { useCompanyLocation: true, locationName: f.locationName || undefined }
          : { locationName: f.locationName || undefined, address: f.address, city: f.city, lat: f.point!.lat, lng: f.point!.lng },
      });
    },
    onSuccess: (s, v) => {
      toast(v.publish ? 'Turno publicado. Las personas cercanas ya lo pueden ver.' : 'Borrador guardado', 'success');
      navigate(`/empresa/turnos/${s.id}`);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const w = watch();
  const range = buildRange(w.date, w.start, w.end);
  const amount = Number(w.amount) || 0;
  const slots = Number(w.requiredSlots) || 0;
  const perPerson = w.rateUnit === 'POR_HORA' && range ? amount * range.hours : amount;
  const chosenBenefits = (benefits.data ?? []).filter((b) => w.benefitIds.includes(b.id));
  const showUniform = chosenBenefits.some((b) => isUniformBenefit(b.name));
  const showFood = chosenBenefits.some((b) => isFoodBenefit(b.name));

  return (
    <div className="stack">
      <PageHead title="Publicar turno" subtitle="Un turno puede tener varios cupos: indica cuántas personas necesitas." actions={<Link to="/empresa" className="btn btn-ghost">Cancelar</Link>} />
      {!validated && <div className="alert alert-warning">Tu empresa aún no está validada: puedes guardar el turno como borrador y publicarlo cuando aprobemos tus documentos.</div>}

      <form className="stack" onSubmit={handleSubmit((f) => create.mutate({ f, publish: validated }))} noValidate>
        <section className="card stack">
          <h2>¿Qué necesitas?</h2>
          <Input label="Título del turno" placeholder="Ej. Meseros para evento corporativo" error={errors.title?.message} {...register('title')} />
          <Textarea label="Descripción y funciones" rows={4} error={errors.description?.message} {...register('description')} />
          <div className="grid-2">
            <Select label="Sector" error={errors.sectorId?.message} {...register('sectorId')}>
              <option value="">Selecciona…</option>
              {sectors.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Input label="Personas requeridas (cupos)" type="number" min={1} max={500} error={errors.requiredSlots?.message} {...register('requiredSlots')} />
          </div>
        </section>

        <section className="card stack">
          <h2>¿Cuándo?</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 160px), 1fr))' }}>
            <Input label="Fecha" type="date" error={errors.date?.message} {...register('date')} />
            <Input label="Hora de inicio" type="time" error={errors.start?.message} {...register('start')} />
            <Input label="Hora de fin" type="time" error={errors.end?.message} {...register('end')} />
          </div>
          {range && <p className="small muted">Duración: {range.hours.toFixed(1).replace('.0', '')} horas{range.endsAt.getDate() !== range.startsAt.getDate() ? ' (termina al día siguiente)' : ''}</p>}
        </section>

        <section className="card stack">
          <h2>¿Dónde?</h2>
          <Controller
            control={control}
            name="useCompanyLocation"
            render={({ field }) => (
              <div className="chips" role="radiogroup" aria-label="Ubicación del turno">
                <button type="button" className="chip" aria-pressed={!field.value} onClick={() => field.onChange(false)}>
                  En otro lugar (evento, obra…)
                </button>
                <button type="button" className="chip" aria-pressed={field.value} onClick={() => field.onChange(true)}>
                  En la sede de la empresa
                </button>
              </div>
            )}
          />
          <Input label="Nombre del lugar (opcional)" placeholder="Ej. Centro de Convenciones Ágora" {...register('locationName')} />
          {!w.useCompanyLocation && (
            <>
              <div className="grid-2">
                <Input label="Dirección" error={errors.address?.message} {...register('address')} />
                <Input label="Ciudad" error={errors.city?.message} {...register('city')} />
              </div>
              <Controller
                control={control}
                name="point"
                render={({ field }) => (
                  <LocationPicker label="Punto exacto" value={field.value ?? null} onChange={field.onChange} error={errors.point?.message} hint="Las personas solo ven la distancia aproximada. La dirección exacta se revela a quienes queden confirmadas." />
                )}
              />
            </>
          )}
        </section>

        <section className="card stack">
          <h2>Pago</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 180px), 1fr))' }}>
            <Select label="Tipo de pago" {...register('paymentType')}>
              <option value="FIJO">Fijo (se acepta directo)</option>
              <option value="NEGOCIABLE">Negociable (reciben contraofertas)</option>
            </Select>
            <Select label="Unidad" {...register('rateUnit')}>
              <option value="POR_TURNO">Por turno</option>
              <option value="POR_HORA">Por hora</option>
            </Select>
            <Input label="Valor por persona (COP)" type="number" min={1000} step={1000} error={errors.amount?.message} {...register('amount')} />
          </div>
          {amount > 0 && slots > 0 && (
            <p className="small muted">
              Cada persona recibe aprox. {formatMoney(perPerson)} · total estimado del turno: {formatMoney(perPerson * slots)}
            </p>
          )}
          <Controller
            control={control}
            name="benefitIds"
            render={({ field }) => <ChipSelect label="Beneficios incluidos" options={(benefits.data ?? []).map((b) => ({ value: b.id, label: b.name }))} value={field.value} onChange={field.onChange} />}
          />
          {showUniform && (
            <div className="card card-flat stack">
              <Controller
                control={control}
                name="uniformItems"
                render={({ field }) => <ChipSelect label="¿Qué dotación entregas?" options={UNIFORM_ITEMS.map((u) => ({ value: u.value, label: u.label }))} value={field.value} onChange={field.onChange} />}
              />
              <Controller
                control={control}
                name="uniformReturnable"
                render={({ field }) => (
                  <div className="chips" role="radiogroup" aria-label="¿Se devuelve la dotación?">
                    <button type="button" className="chip" aria-pressed={field.value} onClick={() => field.onChange(true)}>
                      Devolutiva (se devuelve al terminar)
                    </button>
                    <button type="button" className="chip" aria-pressed={!field.value} onClick={() => field.onChange(false)}>
                      No devolutiva (la persona se la queda)
                    </button>
                  </div>
                )}
              />
              <p className="small muted">Verás las tallas de cada persona confirmada en el detalle del turno.</p>
            </div>
          )}
          {showFood && (
            <div className="card card-flat stack">
              <Textarea
                label="¿Qué alimentación ofreces?"
                rows={2}
                placeholder="Ej. Almuerzo ejecutivo y refrigerio a media tarde"
                error={errors.foodDetails?.message}
                hint="Verás las alergias o restricciones alimentarias que declaren las personas confirmadas."
                {...register('foodDetails')}
              />
            </div>
          )}
        </section>

        <section className="card stack">
          <h2>Requisitos</h2>
          <Controller control={control} name="requirements" render={({ field }) => <TagInput label="Requisitos (informativos)" placeholder="Ej. Camisa blanca" value={field.value} onChange={field.onChange} />} />
          <Controller
            control={control}
            name="requiredSkills"
            render={({ field }) => <TagInput label="Habilidades deseadas" placeholder="Ej. Bartender" value={field.value} onChange={field.onChange} hint="No bloquean: cualquiera puede postularse y verás qué porcentaje cumple cada persona." />}
          />
          <Input label="Edad mínima (opcional)" type="number" min={18} max={80} error={errors.minAge?.message} {...register('minAge')} />
        </section>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {validated && (
            <Button type="button" variant="secondary" loading={create.isPending} onClick={handleSubmit((f) => create.mutate({ f, publish: false }))}>
              Guardar borrador
            </Button>
          )}
          <Button type="submit" loading={create.isPending}>
            {validated ? 'Publicar turno' : 'Guardar borrador'}
          </Button>
        </div>
      </form>
    </div>
  );
}
