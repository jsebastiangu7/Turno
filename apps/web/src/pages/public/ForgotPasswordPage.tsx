import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { Link } from 'react-router';
import { AuthShell } from '../../components/AuthShell';
import { Button, Input } from '../../components/ui';
import { authService } from '../../services/auth.service';

const schema = z.object({
  email: z.string().trim().min(1, 'Ingresa tu correo').email('Correo inválido'),
});
type Form = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: Form) => {
    setError(null);
    try {
      await authService.forgotPassword(data.email);
      setSentTo(data.email.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos enviar el correo. Intenta de nuevo.');
    }
  };

  return (
    <AuthShell
      title="Recupera el acceso a tu cuenta."
      points={['Te enviamos un enlace a tu correo.', 'El enlace vence en 60 minutos.', 'Al cambiarla, cerramos tus sesiones abiertas.']}
    >
      <div>
        <h1>¿Olvidaste tu contraseña?</h1>
        <p className="muted">Escribe el correo con el que te registraste y te enviaremos un enlace para crear una nueva.</p>
      </div>
      {sentTo ? (
        <div className="alert alert-success" role="status">
          Si <strong>{sentTo}</strong> tiene una cuenta en Turnea, en unos minutos recibirás el enlace. Revisa también la carpeta de spam.
        </div>
      ) : (
        <>
          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}
          <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
            <Input label="Correo electrónico" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
            <Button type="submit" block loading={isSubmitting}>
              Enviar enlace
            </Button>
          </form>
        </>
      )}
      <p className="small center muted">
        <Link to="/login">Volver a ingresar</Link>
      </p>
    </AuthShell>
  );
}
