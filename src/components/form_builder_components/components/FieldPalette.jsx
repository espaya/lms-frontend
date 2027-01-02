import React, { useMemo, useState } from "react";
import Icon from "./Icon";
import { FIELD_GROUPS } from "../config/fieldConfig";

export default function FieldPalette({ fieldCount, onAddField }) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return FIELD_GROUPS;
    return FIELD_GROUPS.map((group) => ({
      ...group,
      fields: group.fields.filter(([, label, , hint]) =>
        `${label} ${hint}`.toLowerCase().includes(term)
      ),
    })).filter((group) => group.fields.length);
  }, [query]);

  return (
    <aside className="fb-panel fb-palette" aria-labelledby="fb-field-palette-title">
      <div className="fb-panel-heading">
        <div><h5 id="fb-field-palette-title">Form elements</h5><p>Click or drag to add</p></div>
        <span className="fb-count">{fieldCount}</span>
      </div>
      <div className="fb-palette-search" role="search">
        <Icon name="search-line" />
        <input type="search" aria-label="Search form elements" placeholder="Search elements"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {groups.length === 0 && <p className="fb-palette-empty" role="status" aria-live="polite">No form elements match “{query}”.</p>}
      {groups.map((group) => (
        <section className="fb-field-group" key={group.title} aria-labelledby={`fb-field-group-${group.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`}>
          <h6 id={`fb-field-group-${group.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`}>{group.title}</h6>
          <div className="fb-palette-grid">
            {group.fields.map(([type, label, icon, hint]) => (
              <button key={type} type="button" className="fb-palette-item"
                data-field-search={`${label} ${hint}`.toLowerCase()} draggable
                onDragStart={(event) => event.dataTransfer.setData("application/firstaccess-field", type)}
                aria-label={`Add ${label} field`} onClick={() => onAddField(type)}>
                <span className="fb-palette-icon"><Icon name={icon} /></span>
                <span>{label}</span><Icon name="add-line" className="fb-add-icon" />
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className="fb-palette-note" role="note"><Icon name="lightbulb-line" />
        <span>Tip: Select an element on the canvas to configure its settings.</span>
      </div>
    </aside>
  );
}
