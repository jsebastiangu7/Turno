import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { AuthShell } from '../../components/AuthShell';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Input } from '../../components/ui';
import { homeFor } from '../../utils/roles';

const schema = z.object({
  email: z.string().trim().min(1, 'Ingresa tu correo').email('Correo inválido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});
type Form = z.infer<typeof schema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: Form) => {
    setError(null);
    try {
      const user = await login(data.email, data.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : homeFor(user.role), { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos iniciar sesión');
    }
  };

  return (
    <AuthShell
      title="Te damos la bienvenida a Turnea."
      points={[
        'Empresas: sigue tus turnos y cupos en vivo.',
        'Personas: encuentra turnos cerca de ti.',
        'Un solo acceso para todos los perfiles.',
      ]}
    >
      <div>
        <h1>Ingresar</h1>
        <p className="muted">Empresas, personas y administradores usan el mismo acceso.</p>
      </div>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Input label="Correo electrónico" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
        <Input
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          {...register('password')}
          error={errors.password?.message}
        />
        <p className="small" style={{ marginTop: -4, textAlign: 'right' }}>
          <Link to="/recuperar-contrasena">¿Olvidaste tu contraseña?</Link>
        </p>
        <Button type="submit" block loading={isSubmitting}>
          Ingresar
        </Button>
      </form>
      <p className="small center muted">
        ¿No tienes cuenta? <Link to="/registro/persona">Busco turnos</Link> · <Link to="/registro/empresa">Soy empresa</Link>
      </p>
    </AuthShell>
  );
}
