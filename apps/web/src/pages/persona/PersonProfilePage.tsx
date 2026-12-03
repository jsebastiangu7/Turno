import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileService } from '../../services/profile.service';
import { catalogService } from '../../services/catalog.service';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { Button, ErrorState, Input, Loading, PageHead, StatusBadge, Textarea } from '../../components/ui';
import { ChipSelect, DAYS, SLOTS, TagInput } from '../../components/TagInput';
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
      <PageHead title={`${p.firstName} ${p.lastName}`} subtitle={user?.email} actions={<StatusBadge status={p.validationStatus} />} />
      <div className="grid-2">
        <div className="card stack">
          <h2>Foto</h2>
          <div className="row">
            <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--brand-soft)', overflow: 'hidden', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 28, color: '#9a5300' }}>
              {photo.data?.url ? <img src={photo.data.url} alt="Foto de perfil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : `${p.firstName[0]}${p.lastName[0]}`}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upPhoto.mutate(e.target.files[0])} />
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} loading={upPhoto.isPending}>
              {p.hasPhoto ? 'Cambiar foto' : 'Subir foto'}
            </Button>
          </div>
          <div className="small muted">
            Documento: {p.documentType} {p.documentNumber} · Calificación: {Number(p.ratingAvg).toFixed(1)} ({p.ratingCount})
          </div>
        </div>
        <div className="card stack">
          <h2>Ubicación de referencia</h2>
          <p className="small muted">{p.locationUpdatedAt ? `Actualizada el ${formatDateTime(p.locationUpdatedAt)}.` : 'Sin ubicación.'} Solo se usa para calcular distancias; nadie ve tu ubicación exacta.</p>
          <LocationPicker label="Nueva ubicación" value={loc} onChange={setLoc} />
          <Button disabled={!loc} loading={saveLoc.isPending} onClick={() => loc && saveLoc.mutate(loc)}>
            Guardar ubicación
          </Button>
        </div>
      </div>
      <form className="card stack" onSubmit={handleSubmit((f) => save.mutate(f))}>
        <h2>Perfil laboral y contacto</h2>
        <div className="grid-2">
          <Input label="Celular" {...register('phone')} />
          <Input label="Ciudad" {...register('city')} />
          <Input label="Dirección o referencia" {...register('address')} />
          <Input label="Ocupación" {...register('occupation')} />
        </div>
        <Textarea label="Experiencia" {...register('experience')} />
        <Controller name="skills" control={control} render={({ field }) => <TagInput label="Habilidades" value={field.value ?? []} onChange={field.onChange} />} />
        <Controller name="sectorIds" control={control} render={({ field }) => <ChipSelect label="Sectores de interés" options={(sectors.data ?? []).map((s) => ({ value: s.id, label: s.name }))} value={field.value ?? []} onChange={field.onChange} />} />
        <Controller name="days" control={control} render={({ field }) => <ChipSelect label="Días disponibles" options={DAYS} value={field.value ?? []} onChange={field.onChange} />} />
        <Controller name="slots" control={control} render={({ field }) => <ChipSelect label="Franjas" options={SLOTS} value={field.value ?? []} onChange={field.onChange} />} />
        <div>
          <Button type="submit" loading={save.isPending}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </div>
  );
}
