import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileService } from '../../services/profile.service';
import { catalogService } from '../../services/catalog.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, ErrorState, Input, Loading, PageHead, Select, StatusBadge } from '../../components/ui';
import { FormSection, ProfileFacts } from '../../components/ProfileBits';
import { LocationPicker } from '../../components/LocationPicker';
import type { LatLng } from '../../types/domain';

interface Form {
  tradeName: string;
  economicActivity: string;
  sectorId: string;
  address: string;
  city: string;
  phone: string;
  corporateEmail: string;
  website: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
}

export function CompanyProfilePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const company = useQuery({ queryKey: ['company-me'], queryFn: profileService.company });
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: catalogService.sectors });
  const { register, handleSubmit, reset } = useForm<Form>();
  const [loc, setLoc] = useState<LatLng | null>(null);

  useEffect(() => {
    const c = company.data;
    if (c)
      reset({
        tradeName: c.tradeName,
        economicActivity: c.economicActivity,
        sectorId: c.sector.id,
        address: c.address,
        city: c.city,
        phone: c.phone,
        corporateEmail: c.corporateEmail,
        website: c.website ?? '',
        contactName: c.contactName,
        contactPhone: c.contactPhone,
        contactEmail: c.contactEmail ?? '',
      });
  }, [company.data, reset]);

  const save = useMutation({
    mutationFn: (f: Form) => profileService.updateCompany({ ...f, website: f.website || undefined, contactEmail: f.contactEmail || undefined }),
    onSuccess: (data) => {
      qc.setQueryData(['company-me'], data);
      toast('Datos actualizados', 'success');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const saveLoc = useMutation({
    mutationFn: (p: LatLng) => profileService.updateLocation(p),
    onSuccess: () => {
      toast('Ubicación de la sede actualizada', 'success');
      setLoc(null);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (company.isLoading) return <Loading />;
  if (company.error || !company.data) return <ErrorState error={company.error} onRetry={() => company.refetch()} />;
  const c = company.data;

  return (
    <div className="stack">
      <PageHead
        media={
          <span className="profile-photo" aria-hidden="true">
            {c.tradeName
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join('')}
          </span>
        }
        title={c.tradeName}
        status={<StatusBadge status={c.validationStatus} />}
        subtitle={`${c.legalName} · NIT ${c.nit}-${c.verificationDigit}`}
      />
      <ProfileFacts
        facts={[
          { icon: 'star', label: c.ratingCount === 1 ? '1 calificación' : `${c.ratingCount} calificaciones`, value: Number(c.ratingAvg).toFixed(1) },
          { icon: 'briefcase', label: 'Sector', value: c.sector.name },
          { icon: 'pin', label: 'Ciudad', value: c.city },
        ]}
      />
      <form className="card form-sections" onSubmit={handleSubmit((f) => save.mutate(f))}>
        <FormSection title="Datos de la empresa" text="La razón social y el NIT solo los puede corregir el equipo de Turnea.">
          <div className="grid-2">
            <Input label="Nombre comercial" {...register('tradeName')} />
            <Select label="Sector" {...register('sectorId')}>
              {(sectors.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Input label="Actividad económica" {...register('economicActivity')} />
            <Input label="Teléfono" {...register('phone')} />
            <Input label="Correo corporativo" {...register('corporateEmail')} />
            <Input label="Sitio web" {...register('website')} />
            <Input label="Ciudad" {...register('city')} />
            <Input label="Dirección" {...register('address')} />
          </div>
          {c.legalRepresentative && (
            <p className="small muted">
              Representante legal: {c.legalRepresentative.fullName} ({c.legalRepresentative.documentType} {c.legalRepresentative.documentNumber})
            </p>
          )}
        </FormSection>
        <FormSection title="Contacto">
          <div className="grid-2">
            <Input label="Contacto" {...register('contactName')} />
            <Input label="Celular de contacto" {...register('contactPhone')} />
            <Input label="Correo de contacto" {...register('contactEmail')} />
          </div>
        </FormSection>
        <div className="form-actions">
          <Button type="submit" loading={save.isPending}>
            Guardar cambios
          </Button>
        </div>
      </form>
      <section className="card form-sections">
        <FormSection title="Ubicación de la sede" text="Es la ubicación por defecto de tus turnos. Cada turno puede tener su propia dirección (evento, obra…).">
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
