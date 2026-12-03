import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface Wrap {
  label: string;
  error?: string;
  hint?: ReactNode;
}

function FieldWrap({ id, label, error, hint, children }: Wrap & { id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, Wrap & InputHTMLAttributes<HTMLInputElement>>(
  ({ label, error, hint, id, ...rest }, ref) => {
    const auto = useId();
    const fid = id ?? auto;
    return (
      <FieldWrap id={fid} label={label} error={error} hint={hint}>
        <input id={fid} ref={ref} className="input" aria-invalid={!!error} {...rest} />
      </FieldWrap>
    );
  },
);
Input.displayName = 'Input';

export const Select = forwardRef<HTMLSelectElement, Wrap & SelectHTMLAttributes<HTMLSelectElement>>(
  ({ label, error, hint, id, children, ...rest }, ref) => {
    const auto = useId();
    const fid = id ?? auto;
    return (
      <FieldWrap id={fid} label={label} error={error} hint={hint}>
        <select id={fid} ref={ref} className="select" aria-invalid={!!error} {...rest}>
          {children}
        </select>
      </FieldWrap>
    );
  },
);
Select.displayName = 'Select';

export const Textarea = forwardRef<HTMLTextAreaElement, Wrap & TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ label, error, hint, id, ...rest }, ref) => {
    const auto = useId();
    const fid = id ?? auto;
    return (
      <FieldWrap id={fid} label={label} error={error} hint={hint}>
        <textarea id={fid} ref={ref} className="textarea" aria-invalid={!!error} {...rest} />
      </FieldWrap>
    );
  },
);
Textarea.displayName = 'Textarea';
