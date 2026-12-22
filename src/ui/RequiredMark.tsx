/** The "*" that marks a required field; the field itself carries `required`, so screen readers do not hear it twice. */
export function RequiredMark() {
  return <span className="required-mark" aria-hidden="true"> *</span>;
}
