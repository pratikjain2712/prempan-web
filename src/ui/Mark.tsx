/** Small carton mark: a box seen from three-quarters, one tape line. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path d="M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9z" />
      <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
      <path className="mark-tape" d="M7.75 5.25 16.25 9.75v3.1" />
    </svg>
  );
}
