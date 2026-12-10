type HiddenRequiredInputProps = {
   value: string;
   required?: boolean;
   // a disabled control is not checked, as with any disabled input
   disabled?: boolean;
};

// Lets the browser's required check cover a custom picker or upload button.
// Put it inside the control's `relative` wrapper: it lies invisibly over the control, so while
// `value` is empty the form will not submit and the browser's message points at the control.
// (A clipped `sr-only` input has no size, so the browser cannot place its message next to it.)
export default function HiddenRequiredInput({ value, required = true, disabled }: HiddenRequiredInputProps) {
   return (
      <input
         type="text"
         tabIndex={-1}
         aria-hidden="true"
         required={required}
         disabled={disabled}
         value={value}
         onChange={() => undefined}
         className="pointer-events-none absolute inset-0 opacity-0"
      />
   );
}
