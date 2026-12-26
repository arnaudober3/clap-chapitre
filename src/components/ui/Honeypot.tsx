import { forwardRef } from 'react';

/**
 * The field no reader sees and every form-filling script fills. `aria-hidden`
 * and `tabIndex={-1}` keep it away from a screen reader and a keyboard.
 */
const Honeypot = forwardRef<HTMLInputElement>(function Honeypot(_props, ref) {
  return (
    <input
      ref={ref}
      type="text"
      name="website"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
      style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px' }}
    />
  );
});

export default Honeypot;
