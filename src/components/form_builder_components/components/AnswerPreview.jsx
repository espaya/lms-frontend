import React from "react";

const ADDRESS_LABELS = {
  street: "Street address",
  street_address: "Street address",
  address_line_1: "Address line 1",
  address_line_2: "Address line 2",
  city: "City",
  region: "Region",
  state: "State",
  province: "Province",
  postal_code: "Postal code",
  postalCode: "Postal code",
  zip: "ZIP code",
  zip_code: "ZIP code",
  country: "Country",
};

const humanizeKey = (key = "") =>
  ADDRESS_LABELS[key] || String(key).replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const asArray = (value) => Array.isArray(value) ? value : value == null || value === "" ? [] : [value];

function optionLabel(field, value) {
  const options = Array.isArray(field?.options) ? field.options : [];
  const found = options.find((option) => {
    const optionValue = option && typeof option === "object"
      ? option.value ?? option.label
      : option;
    return String(optionValue ?? "") === String(value ?? "");
  });
  if (found !== undefined) {
    return String(found && typeof found === "object" ? found.label ?? found.value ?? "" : found);
  }
  return String(value ?? "");
}

function signatureSource(value) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^data:image\//i.test(trimmed) || /^https?:\/\//i.test(trimmed) || trimmed.startsWith("blob:")) return trimmed;
    // Some stored signatures contain only the Base64 payload.
    if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed) && trimmed.length > 100) {
      return `data:image/png;base64,${trimmed.replace(/\s/g, "")}`;
    }
  }
  if (value && typeof value === "object") {
    return signatureSource(value.dataUrl || value.data_url || value.url || value.data || value.base64 || "");
  }
  return "";
}

function fileName(file) {
  if (typeof file === "string") {
    const clean = file.split("?")[0];
    return clean.split("/").pop() || file;
  }
  if (!file || typeof file !== "object") return String(file ?? "");
  return file.name || file.filename || file.originalName || file.original_name ||
    (file.url ? fileName(file.url) : "Uploaded file");
}

function formatDate(value) {
  if (!value) return "";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return String(value);
}

function renderAddress(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return <span>{String(value ?? "")}</span>;
  }
  const preferredOrder = ["street", "street_address", "address_line_1", "address_line_2", "city", "region", "state", "province", "postal_code", "postalCode", "zip", "zip_code", "country"];
  const keys = [
    ...preferredOrder.filter((key) => Object.prototype.hasOwnProperty.call(value, key)),
    ...Object.keys(value).filter((key) => !preferredOrder.includes(key)),
  ];
  const entries = keys
    .map((key) => ({ key, value: value[key] }))
    .filter(({ value: part }) => part != null && String(part).trim() !== "");
  if (!entries.length) return <span className="fb-answer-empty">Not provided</span>;
  return (
    <address className="fb-answer-address">
      {entries.map(({ key, value: part }) => (
        <span key={key}><strong>{humanizeKey(key)}:</strong> {String(part)}</span>
      ))}
    </address>
  );
}

function renderGenericObject(value) {
  const entries = Object.entries(value || {}).filter(([, item]) => item != null && item !== "");
  if (!entries.length) return <span className="fb-answer-empty">Not provided</span>;
  return (
    <div className="fb-answer-object">
      {entries.map(([key, item]) => (
        <div key={key}><strong>{humanizeKey(key)}:</strong> {typeof item === "boolean" ? (item ? "Yes" : "No") : String(item)}</div>
      ))}
    </div>
  );
}

export default function AnswerPreview({ field = {}, value }) {
  if (value == null || value === "") return <span className="fb-answer-empty">Not provided</span>;

  const type = String(field.type || "").toLowerCase();

  if (type === "signature") {
    const src = signatureSource(value);
    return src
      ? <span className="fb-answer-signature"><img src={src} alt="Captured signature" /></span>
      : <span className="fb-answer-empty">Signature captured</span>;
  }

  if (type === "address") return renderAddress(value);

  if (["file", "image", "pdf"].includes(type)) {
    const files = asArray(value);
    return (
      <ul className="fb-answer-files">
        {files.map((file, index) => (
          <li key={`${fileName(file)}-${index}`}>
            <span aria-hidden="true">📎 </span>{fileName(file)}
            {file && typeof file === "object" && Number.isFinite(Number(file.size)) && (
              <small> ({Number(file.size) >= 1048576
                ? `${(Number(file.size) / 1048576).toFixed(1)} MB`
                : `${Math.max(1, Math.round(Number(file.size) / 1024))} KB`})</small>
            )}
          </li>
        ))}
      </ul>
    );
  }

  if (type === "checkbox") return <span>{value === true || value === 1 || value === "1" ? "Yes" : "No"}</span>;

  if (["select", "radio"].includes(type)) return <span>{optionLabel(field, value)}</span>;

  if (["checkboxes", "multiselect", "multi_select"].includes(type)) {
    const values = asArray(value);
    return values.length
      ? <span>{values.map((item) => optionLabel(field, item)).join(", ")}</span>
      : <span className="fb-answer-empty">Not provided</span>;
  }

  if (type === "date") return <span>{formatDate(value)}</span>;

  if (type === "repeatable") {
    const rows = Array.isArray(value) ? value : [];
    if (!rows.length) return <span className="fb-answer-empty">Not provided</span>;
    const children = Array.isArray(field.children) ? field.children : [];
    return (
      <ol className="fb-answer-repeatable">
        {rows.map((row, index) => (
          <li key={index}>
            {children.length
              ? children.map((child, childIndex) => {
                  const key = child.key || child.id || `child_${childIndex + 1}`;
                  const item = row?.[key];
                  return item == null || item === "" ? null : (
                    <span key={key}><strong>{child.label || humanizeKey(key)}:</strong> {String(item)}</span>
                  );
                })
              : renderGenericObject(row)}
          </li>
        ))}
      </ol>
    );
  }

  if (Array.isArray(value)) return <span>{value.map((item) => typeof item === "object" ? fileName(item) : String(item)).join(", ")}</span>;
  if (typeof value === "object") return renderGenericObject(value);
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;

  return <span>{String(value)}</span>;
}
