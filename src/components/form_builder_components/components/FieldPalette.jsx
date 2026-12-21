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
    <aside className="fb-panel fb-palette">
      <div className="fb-panel-heading">
        <div><h5>Form elements</h5><p>Click or drag to add</p></div>
        <span className="fb-count">{fieldCount}</span>
      </div>
      <div className="fb-palette-search">
        <Icon name="search-line" />
        <input aria-label="Search form elements" placeholder="Search elements"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {groups.map((group) => (
        <div className="fb-field-group" key={group.title}>
          <h6>{group.title}</h6>
          <div className="fb-palette-grid">
            {group.fields.map(([type, label, icon, hint]) => (
              <button key={type} type="button" className="fb-palette-item"
                data-field-search={`${label} ${hint}`.toLowerCase()} draggable
                onDragStart={(event) => event.dataTransfer.setData("application/firstaccess-field", type)}
                onClick={() => onAddField(type)}>
                <span className="fb-palette-icon"><Icon name={icon} /></span>
                <span>{label}</span><Icon name="add-line" className="fb-add-icon" />
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="fb-palette-note"><Icon name="lightbulb-line" />
        <span>Tip: Select an element on the canvas to configure its settings.</span>
      </div>
    </aside>
  );
}
