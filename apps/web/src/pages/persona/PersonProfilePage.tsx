import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileService } from '../../services/profile.service';
import { catalogService } from '../../services/catalog.service';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { Button, ErrorState, Input, Loading, PageHead, StatusBadge, Textarea } from '../../components/ui';
import { ChipSelect, DAYS, SLOTS, TagInput } from '../../components/TagInput';
import { FormSection, ProfileFacts } from '../../components/ProfileBits';
import { LocationPicker } from '../../components/LocationPicker';
import type { Availability, LatLng } from '../../types/domain';
import { formatDateTime } from '../../utils/format';

interface Form {
  phone: string;
  city: string;
  address: string;
  occupation: string;
  experience: string;
  skills: string[];
  sectorIds: string[];
  days: number[];
  slots: Availability['slots'];
  sizes: { camisa: string; pantalon: string; calzado: string; gorra: string; chaleco: string; estaturaCm: string };
  dietaryNotes: string;
}

export function PersonProfilePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const profile = useQuery({ queryKey: ['person-me'], queryFn: profileService.person });
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: catalogService.sectors });
  const photo = useQuery({ queryKey: ['person-photo'], queryFn: profileService.photoUrl, enabled: !!profile.data?.hasPhoto, retry: false });
  const { register, control, handleSubmit, reset } = useForm<Form>();
  const [loc, setLoc] = useState<LatLng | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const p = profile.data;
    if (p)
      reset({
        phone: p.phone,
        city: p.city,
        address: p.address,
        occupation: p.occupation ?? '',
        experience: p.experience ?? '',
        skills: p.skills,
        sectorIds: p.sectors.map((s) => s.id),
        days: p.availability?.days ?? [],
        slots: p.availability?.slots ?? [],
        sizes: {
          camisa: p.sizes?.camisa ?? '',
          pantalon: p.sizes?.pantalon ?? '',
          calzado: p.sizes?.calzado ?? '',
          gorra: p.sizes?.gorra ?? '',
          chaleco: p.sizes?.chaleco ?? '',
          estaturaCm: p.sizes?.estaturaCm ? String(p.sizes.estaturaCm) : '',
        },
        dietaryNotes: p.dietaryNotes ?? '',
      });
  }, [profile.data, reset]);

  const save = useMutation({
    mutationFn: (f: Form) =>
      profileService.updatePerson({
        phone: f.phone,
        city: f.city,
        address: f.address,
        occupation: f.occupation || undefined,
        experience: f.experience || undefined,
        skills: f.skills,
        sectorIds: f.sectorIds,
        availability: { days: f.days, slots: f.slots },
        sizes: { ...f.sizes, estaturaCm: f.sizes.estaturaCm ? Number(f.sizes.estaturaCm) : undefined },
        dietaryNotes: f.dietaryNotes,
      }),
    onSuccess: (data) => {
      qc.setQueryData(['person-me'], data);
      toast('Perfil actualizado', 'success');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const saveLoc = useMutation({
    mutationFn: (p: LatLng) => profileService.updateLocation(p),
    onSuccess: () => {
      toast('Ubicación actualizada', 'success');
      setLoc(null);
      qc.invalidateQueries({ queryKey: ['person-me'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const upPhoto = useMutation({
    mutationFn: (f: File) => profileService.uploadPhoto(f),
    onSuccess: () => {
      toast('Foto actualizada', 'success');
      qc.invalidateQueries({ queryKey: ['person-me'] });
      qc.invalidateQueries({ queryKey: ['person-photo'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (profile.isLoading) return <Loading />;
  if (profile.error || !profile.data) return <ErrorState error={profile.error} onRetry={() => profile.refetch()} />;
  const p = profile.data;

  return (
    <div className="stack">
      <PageHead
        media={
          <span className="profile-photo">
            {photo.data?.url ? <img src={photo.data.url} alt="Foto de perfil" /> : `${p.firstName[0]}${p.lastName[0]}`}
          </span>
        }
        title={`${p.firstName} ${p.lastName}`}
        status={<StatusBadge status={p.validationStatus} />}
        subtitle={user?.email}
        actions={
          <>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Elegir foto" hidden onChange={(e) => e.target.files?.[0] && upPhoto.mutate(e.target.files[0])} />
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} loading={upPhoto.isPending}>
              {p.hasPhoto ? 'Cambiar foto' : 'Subir foto'}
            </Button>
          </>
        }
      />
      <ProfileFacts
        facts={[
          { icon: 'star', label: p.ratingCount === 1 ? '1 calificación' : `${p.ratingCount} calificaciones`, value: Number(p.ratingAvg).toFixed(1) },
          { icon: 'id', label: 'Documento', value: `${p.documentType} ${p.documentNumber}` },
          { icon: 'pin', label: 'Ciudad', value: p.city },
        ]}
      />
      <form className="card form-sections" onSubmit={handleSubmit((f) => save.mutate(f))}>
        <FormSection title="Perfil laboral y contacto">
          <div className="grid-2">
            <Input label="Celular" {...register('phone')} />
            <Input label="Ciudad" {...register('city')} />
            <Input label="Dirección o referencia" {...register('address')} />
            <Input label="Ocupación" {...register('occupation')} />
          </div>
          <Textarea label="Experiencia" {...register('experience')} />
          <Controller name="skills" control={control} render={({ field }) => <TagInput label="Habilidades" value={field.value ?? []} onChange={field.onChange} />} />
          <Controller name="sectorIds" control={control} render={({ field }) => <ChipSelect label="Sectores de interés" options={(sectors.data ?? []).map((s) => ({ value: s.id, label: s.name }))} value={field.value ?? []} onChange={field.onChange} />} />
        </FormSection>
        <FormSection title="Disponibilidad">
          <Controller name="days" control={control} render={({ field }) => <ChipSelect label="Días disponibles" options={DAYS} value={field.value ?? []} onChange={field.onChange} />} />
          <Controller name="slots" control={control} render={({ field }) => <ChipSelect label="Franjas" options={SLOTS} value={field.value ?? []} onChange={field.onChange} />} />
        </FormSection>
        <FormSection
          title="Tallas y medidas"
          text="Para turnos con dotación (uniforme). Solo las ven las empresas de los turnos que tomes y que entreguen dotación."
        >
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 140px), 1fr))' }}>
            <Input label="Camiseta / camisa" placeholder="Ej. M" maxLength={10} {...register('sizes.camisa')} />
            <Input label="Pantalón" placeholder="Ej. 32" maxLength={10} {...register('sizes.pantalon')} />
            <Input label="Zapatos / botas" placeholder="Ej. 40" maxLength={10} {...register('sizes.calzado')} />
            <Input label="Gorra" placeholder="Ej. Única" maxLength={10} {...register('sizes.gorra')} />
            <Input label="Chaleco / chaqueta" placeholder="Ej. L" maxLength={10} {...register('sizes.chaleco')} />
            <Input label="Estatura (cm)" type="number" min={100} max={230} placeholder="Ej. 170" {...register('sizes.estaturaCm')} />
          </div>
        </FormSection>
        <FormSection title="Alimentación">
          <Textarea
            label="Alergias o restricciones alimentarias (opcional)"
            rows={2}
            maxLength={300}
            placeholder="Ej. Alergia al maní · vegetariana"
            hint="Dato de salud: solo lo ven las empresas de turnos con alimentación en los que participes."
            {...register('dietaryNotes')}
          />
        </FormSection>
        <div className="form-actions">
          <Button type="submit" loading={save.isPending}>
            Guardar cambios
          </Button>
        </div>
      </form>
      <section className="card form-sections">
        <FormSection
          title="Ubicación de referencia"
          text={`${p.locationUpdatedAt ? `Actualizada el ${formatDateTime(p.locationUpdatedAt)}.` : 'Sin ubicación.'} Solo se usa para calcular distancias; nadie ve tu ubicación exacta.`}
        >
          <LocationPicker label="Nueva ubicación" value={loc} onChange={setLoc} />
          <div>
            <Button disabled={!loc} loading={saveLoc.isPending} onClick={() => loc && saveLoc.mutate(loc)}>
              Guardar ubicación
            </Button>
          </div>
        </FormSection>
      </section>
    </div>
  );
}
