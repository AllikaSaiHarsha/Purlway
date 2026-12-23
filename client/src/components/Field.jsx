import { useId, useState } from 'react';
import { EyeClosedIcon, EyeIcon } from '@primer/octicons-react';

export default function Field({ label, icon: Icon, hint = '', secret = false, inputRef, ...input }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-control">
        {Icon && <Icon size={16} aria-hidden="true" />}
        <input
          ref={inputRef}
          id={id}
          type={secret && !visible ? 'password' : 'text'}
          spellCheck={false}
          autoCapitalize="none"
          aria-describedby={hint ? id + '-hint' : undefined}
          {...input}
        />
        {secret && (
          <button
            className="icon-btn"
            type="button"
            aria-label={visible ? 'Hide characters' : 'Show characters'}
            aria-controls={id}
            title={visible ? 'Hide characters' : 'Show characters'}
            onClick={() => setVisible(value => !value)}
          >
            {visible ? <EyeClosedIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>
  );
}
