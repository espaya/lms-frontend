import React from 'react';
import Icon from './Icon';

const optionLabel = (option) => option && typeof option === 'object' ? (option.label ?? option.value ?? '') : option;

export default function FieldPreview({ field }) {
  const common = {
    className: "form-control fb-preview-input",
    placeholder: field.placeholder || "",
  };
  switch (field.type) {
    case "textarea":
      return <textarea {...common} rows="3" disabled />;
    case "select":
      return (
        <select className="form-control fb-preview-input" disabled>
          <option>{field.placeholder || "Select an option"}</option>
          {(field.options || []).map((o, i) => (
            <option key={i}>{optionLabel(o)}</option>
          ))}
        </select>
      );
    case "radio":
      return (
        <div className="fb-choice-list">
          {(field.options || []).map((o, i) => (
            <label key={i}>
              <input type="radio" disabled /> {optionLabel(o)}
            </label>
          ))}
        </div>
      );
    case "checkboxes":
      return (
        <div className="fb-choice-list">
          {(field.options || []).map((o, i) => (
            <label key={i}>
              <input type="checkbox" disabled /> {optionLabel(o)}
            </label>
          ))}
        </div>
      );
    case "checkbox":
      return (
        <label className="fb-choice-list">
          <input type="checkbox" disabled /> {field.label}
        </label>
      );
    case "date":
      return (
        <input type="date" className="form-control fb-preview-input" disabled />
      );
    case "time":
      return <input type="time" className="form-control fb-preview-input" disabled />;
    case "datetime":
    case "datetime-local":
      return <input type="datetime-local" className="form-control fb-preview-input" disabled />;
    case "multiselect":
    case "multi_select":
      return <select multiple className="form-control fb-preview-input" disabled>{(field.options || []).map((o, i) => <option key={i}>{optionLabel(o)}</option>)}</select>;
    case "address":
      return <div className="fb-address-preview">{(field.addressFields || ["street","city","region","postal_code","country"]).map((part) => <input key={part} className="form-control fb-preview-input" placeholder={part.replace("_"," ")} disabled />)}</div>;
    case "repeatable":
      return <div className="fb-repeatable-preview"><span>{field.label}</span><button type="button" disabled>+ Add another</button></div>;
    case "section":
      return <div className="fb-section-preview"><strong>{field.label}</strong><small>Section group</small></div>;
    case "file":
    case "image":
    case "pdf":
    case "signature":
      return <div className={`fb-upload-placeholder ${field.type === "signature" ? "fb-signature-placeholder" : ""}`}>
        <Icon name={field.type === "signature" ? "quill-pen-line" : field.type === "image" ? "image-line" : "upload-cloud-2-line"} />
        <span>{field.type === "signature" ? "Interactive signature pad appears in Preview" : field.type === "image" ? "Upload an image" : field.type === "pdf" ? "Upload a PDF document" : "Click to upload or drag a file here"}</span>
        {field.type === "signature" && <small>Mouse, touch and stylus supported</small>}
      </div>;
    case "heading":
      return <h4 className="fb-canvas-heading">{field.label}</h4>;
    case "paragraph":
      return <p className="fb-canvas-paragraph">{field.label}</p>;
    case "divider":
      return <hr className="fb-canvas-divider" />;
    default:
      return (
        <input
          type={
            field.type === "email"
              ? "email"
              : field.type === "number"
                ? "number"
                : field.type === "phone"
                  ? "tel"
                  : "text"
          }
          {...common}
          disabled
        />
      );
  }
}
