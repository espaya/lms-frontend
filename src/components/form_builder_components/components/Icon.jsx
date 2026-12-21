import React from 'react';

export default function Icon({ name, className = "" }) {
  // Field palette definitions already contain the "ri-" prefix,
  // while most other Icon usages pass only the icon name.
  // Normalize both formats to avoid generating invalid "ri-ri-..." classes.
  const iconClass = name.startsWith("ri-") ? name : `ri-${name}`;

  return (
    <i aria-hidden="true" className={`${iconClass} ${className}`.trim()} />
  );
}
