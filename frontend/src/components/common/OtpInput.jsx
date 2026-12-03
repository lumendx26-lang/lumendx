import { useRef } from 'react';

const LENGTH = 6;

/** Six-box one-time-password input. `value` is a string of up to 6 digits. */
export default function OtpInput({ value, onChange, disabled }) {
  const inputs = useRef([]);
  const focus = (index) => inputs.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus();

  const handleChange = (index, event) => {
    const digit = event.target.value.replace(/\D/g, '').slice(-1);
    if (!digit) return;
    const position = Math.min(index, value.length);
    onChange((value.slice(0, position) + digit + value.slice(position + 1)).slice(0, LENGTH));
    focus(position + 1);
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (index < value.length) {
        onChange(value.slice(0, index) + value.slice(index + 1));
      } else if (value.length) {
        onChange(value.slice(0, -1));
        focus(value.length - 1);
      }
    }
    if (event.key === 'ArrowLeft') focus(index - 1);
    if (event.key === 'ArrowRight') focus(index + 1);
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, LENGTH);
    if (pasted) {
      event.preventDefault();
      onChange(pasted);
      focus(pasted.length);
    }
  };

  return (
    <div className="otp-input" onPaste={handlePaste}>
      {Array.from({ length: LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(el) => {
            inputs.current[index] = el;
          }}
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={value[index] || ''}
          disabled={disabled}
          aria-label={`Digit ${index + 1}`}
          onChange={(e) => handleChange(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
