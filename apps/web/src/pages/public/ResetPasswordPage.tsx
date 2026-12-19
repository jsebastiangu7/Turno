import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AuthShell } from '../../components/AuthShell';
import { Button, Input } from '../../components/ui';
import { authService } from '../../services/auth.service';
import { passwordSchema } from '../../utils/validation';

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden' });
type Form = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: Form) => {
    setError(null);
    try {
      await authService.resetPassword(token, data.password);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos cambiar la contraseña. Intenta de nuevo.');
    }
  };

  return (
    <AuthShell title="Crea una contraseña nueva." points={['Mínimo 8 caracteres.', 'Con mayúscula, minúscula y número.', 'No la compartas con nadie.']}>
      <div>
        <h1>Nueva contraseña</h1>
        <p className="muted">Al guardarla cerraremos tus sesiones abiertas en todos los dispositivos.</p>
      </div>
      {!token ? (
        <div className="alert alert-danger" role="alert">
          El enlace está incompleto. <Link to="/recuperar-contrasena">Solicita uno nuevo</Link>.
        </div>
      ) : done ? (
        <>
          <div className="alert alert-success" role="status">
            Listo, tu contraseña cambió. Ya puedes ingresar con la nueva.
          </div>
          <Link className="btn btn-block" to="/login">
            Ingresar
          </Link>
        </>
      ) : (
        <>
          {error && (
            <div className="alert alert-danger" role="alert">
              {error} {/venci|válido/i.test(error) && <Link to="/recuperar-contrasena">Solicitar otro enlace</Link>}
            </div>
          )}
          <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
            <Input label="Nueva contraseña" type="password" autoComplete="new-password" {...register('password')} error={errors.password?.message} />
            <Input label="Confirmar contraseña" type="password" autoComplete="new-password" {...register('confirm')} error={errors.confirm?.message} />
            <Button type="submit" block loading={isSubmitting}>
              Guardar contraseña
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
