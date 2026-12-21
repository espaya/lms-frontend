import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";

import {
  getForm,
  getApiErrorMessage,
  fromApiSchema,
} from "../../../components/form_builder_components/utils/formBuilderApi";

const statusStyles = {
  draft: "fap-status fap-status-draft",
  published: "fap-status fap-status-published",
  archived: "fap-status fap-status-archived",
};

function getFormSchema(record) {
  const versions = Array.isArray(record?.versions) ? record.versions : [];
  const draftVersion = [...versions]
    .reverse()
    .find((version) => version.status === "draft");
  const publishedVersion =
    record?.current_published_version ||
    [...versions].reverse().find((version) => version.status === "published");

  return draftVersion?.schema || publishedVersion?.schema || null;
}

function getOption(option) {
  if (option && typeof option === "object") {
    return {
      label: option.label ?? option.value ?? "",
      value: option.value ?? option.label ?? "",
    };
  }
  return { label: String(option), value: String(option) };
}

function PreviewField({ field, value, onChange, error }) {
  const fieldId = field.key || field.id;
  const columnSpan = Math.min(12, Math.max(1, Number(field.columnSpan) || 12));
  const options = Array.isArray(field.options)
    ? field.options.map(getOption)
    : [];
  const commonProps = {
    id: fieldId,
    className: "fap-control",
    autoComplete: "off",
    placeholder: field.placeholder || "",
    value: value ?? "",
    onChange: (event) => onChange(event.target.value),
  };

  if (field.type === "heading") {
    return (
      <div
        className="fap-content-heading"
        style={{ gridColumn: `span ${columnSpan}` }}
      >
        {field.label}
      </div>
    );
  }
  if (field.type === "paragraph") {
    return (
      <p
        className="fap-content-paragraph"
        style={{ gridColumn: `span ${columnSpan}` }}
      >
        {field.label}
      </p>
    );
  }
  if (field.type === "divider") {
    return (
      <div
        className="fap-divider"
        style={{ gridColumn: `span ${columnSpan}` }}
      />
    );
  }

  let control;
  switch (field.type) {
    case "textarea":
      control = <textarea {...commonProps} rows={field.rows || 4} />;
      break;
    case "select":
      control = (
        <select {...commonProps}>
          <option value="">{field.placeholder || "Select an option"}</option>
          {options.map((option, index) => (
            <option key={`${option.value}-${index}`} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
      break;
    case "multi_select":
    case "multiselect":
      control = (
        <select
          id={fieldId}
          className="fap-control"
          multiple
          value={Array.isArray(value) ? value : []}
          onChange={(event) =>
            onChange(
              Array.from(
                event.target.selectedOptions,
                (option) => option.value,
              ),
            )
          }
        >
          {options.map((option, index) => (
            <option key={`${option.value}-${index}`} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
      break;
    case "radio":
      control = (
        <div className="fap-choice-list">
          {options.map((option, index) => (
            <label className="fap-choice" key={`${option.value}-${index}`}>
              <input
                type="radio"
                name={fieldId}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      );
      break;
    case "checkboxes":
      control = (
        <div className="fap-choice-list">
          {options.map((option, index) => {
            const selected = Array.isArray(value) ? value : [];
            return (
              <label className="fap-choice" key={`${option.value}-${index}`}>
                <input
                  type="checkbox"
                  checked={selected.includes(option.value)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...selected, option.value]
                        : selected.filter((item) => item !== option.value),
                    )
                  }
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      );
      break;
    case "checkbox":
      control = (
        <label className="fap-choice fap-single-choice">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(event.target.checked)}
          />
          <span>{field.checkboxLabel || field.label}</span>
        </label>
      );
      break;
    case "date":
    case "time":
    case "datetime":
    case "datetime-local":
      control = (
        <input
          {...commonProps}
          type={
            field.type === "date"
              ? "date"
              : field.type === "time"
                ? "time"
                : "datetime-local"
          }
        />
      );
      break;
    case "file":
    case "image":
    case "pdf":
      control = (
        <div className="fap-upload">
          <span className="fap-upload-icon">
            <i className="ri-upload-cloud-2-line" />
          </span>
          <label className="fap-btn fap-btn-light" htmlFor={`${fieldId}-file`}>
            Choose file
          </label>
          <input
            id={`${fieldId}-file`}
            type="file"
            style={{ display: "none" }}
            accept={
              field.type === "image"
                ? "image/*"
                : field.type === "pdf"
                  ? "application/pdf"
                  : field.accept || undefined
            }
            onChange={(event) => onChange(event.target.files?.[0] || null)}
          />
          <strong>
            {value?.name || field.placeholder || "No file selected"}
          </strong>
          <small>
            {value
              ? "Selected for this local preview only."
              : field.helpText ||
                "File selection is simulated; nothing is uploaded."}
          </small>
        </div>
      );
      break;
    case "signature":
      control = (
        <div className="fap-signature-input">
          <input
            {...commonProps}
            type="text"
            placeholder={
              field.placeholder || "Type your full name as a signature"
            }
            aria-label={field.label || "Signature"}
          />
          <small>
            This is a text-based signature preview; it is not legally signed or
            uploaded.
          </small>
        </div>
      );
      break;
    case "address": {
      const address = value && typeof value === "object" ? value : {};
      const parts = [
        ["street", "Street address"],
        ["city", "City"],
        ["region", "Region"],
        ["postalCode", "Postal code"],
        ["country", "Country"],
      ];
      control = (
        <div className="fap-address-grid">
          {parts.map(([key, label]) => (
            <input
              key={key}
              className="fap-control"
              placeholder={label}
              value={address[key] || ""}
              onChange={(event) =>
                onChange({ ...address, [key]: event.target.value })
              }
            />
          ))}
        </div>
      );
      break;
    }
    default:
      control = (
        <input
          {...commonProps}
          type={
            field.type === "email"
              ? "email"
              : field.type === "number"
                ? "number"
                : field.type === "phone"
                  ? "tel"
                  : "text"
          }
        />
      );
  }

  return (
    <div className="fap-field" style={{ gridColumn: `span ${columnSpan}` }}>
      <label htmlFor={fieldId} className="fap-field-label">
        <span>{field.label || "Untitled field"}</span>
        {field.required && <span className="fap-required">Required</span>}
      </label>
      {control}
      {field.helpText && !["file", "image", "pdf"].includes(field.type) && (
        <small className="fap-field-help">{field.helpText}</small>
      )}
      {error && <small className="fap-validation-error">{error}</small>}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="fap-state-card">
      <div className="fap-loader" />
      <h3>Preparing your preview</h3>
      <p>We’re retrieving the latest saved form version.</p>
    </div>
  );
}

export default function FormPreview() {
  const { id } = useParams();
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        if (!id) throw new Error("A form ID is required.");
        const response = await getForm(id);
        if (cancelled) return;

        setRecord(response);
        const schema = getFormSchema(response);

        if (!schema) {
          setForm(null);
          return;
        }

        setForm(fromApiSchema(schema));
        setAnswers({});
        setFieldErrors({});
        setPreviewSubmitted(false);
        setCurrentPage(0);
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load form preview:", err);
          setError(getApiErrorMessage(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadForm();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const pages = useMemo(() => form?.pages || [], [form]);
  const activePage = pages[currentPage];
  
  const fieldCount = useMemo(
    () => pages.reduce((total, page) => total + (page.fields?.length || 0), 0),
    [pages],
  );

  const status = record?.status || "draft";
  const versionNumber = record?.current_published_version?.version_number;
  const progress = pages.length
    ? Math.round(((currentPage + 1) / pages.length) * 100)
    : 0;

  const updateAnswer = (field, value) => {
    const key = field.key || field.id;
    setAnswers((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const validatePage = (page) => {
    const nextErrors = {};
    (page?.fields || []).forEach((field) => {
      if (
        !field.required ||
        ["heading", "paragraph", "divider"].includes(field.type)
      )
        return;
      const key = field.key || field.id;
      const value = answers[key];
      const empty =
        value == null ||
        value === "" ||
        (Array.isArray(value) && value.length === 0) ||
        (typeof value === "object" &&
          !(typeof File !== "undefined" && value instanceof File) &&
          Object.values(value).every((part) => !String(part || "").trim()));
      if (empty) nextErrors[key] = "This field is required.";
      else if (
        field.type === "email" &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))
      ) {
        nextErrors[key] = "Enter a valid email address.";
      }
    });
    setFieldErrors((current) => {
      const otherPageErrors = { ...current };
      (page?.fields || []).forEach(
        (field) => delete otherPageErrors[field.key || field.id],
      );
      return { ...otherPageErrors, ...nextErrors };
    });
    return Object.keys(nextErrors).length === 0;
  };

  const goNext = () => {
    if (!validatePage(activePage)) return;
    setCurrentPage((page) => Math.min(pages.length - 1, page + 1));
  };

  const submitPreview = () => {
    if (!validatePage(activePage)) return;
    setPreviewSubmitted(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div id="main-wrapper" className="fap-shell">
      <style>{`
        .fap-shell { --fap-ink:#172033; --fap-muted:#758097; --fap-line:#e8ebf2; --fap-primary:#635bff; --fap-primary-dark:#5148e5; --fap-surface:#fff; --fap-bg:#f5f6fb; color:var(--fap-ink); }
        .fap-shell .content-body { background:var(--fap-bg); min-height:calc(100vh - 70px); }
        .fap-shell .fap-page { max-width:1440px; margin:0 auto; padding:34px 30px 64px; }
        .fap-eyebrow { color:#8a91a5; font-size:11px; font-weight:800; letter-spacing:.14em; text-transform:uppercase; }
        .fap-heading-row { display:flex; justify-content:space-between; align-items:flex-end; gap:22px; margin-bottom:25px; }
        .fap-heading-row h1 { margin:7px 0 5px; font-size:clamp(25px,3vw,34px); line-height:1.15; letter-spacing:-.045em; font-weight:800; color:#172033; }
        .fap-heading-row p { margin:0; color:var(--fap-muted); font-size:14px; }
        .fap-breadcrumbs { display:flex; gap:9px; align-items:center; color:#a0a7b6; font-size:12px; margin-bottom:13px; }
        .fap-breadcrumbs a { color:#747e93; text-decoration:none; }
        .fap-breadcrumbs a:hover { color:var(--fap-primary); }
        .fap-actions { display:flex; align-items:center; flex-wrap:wrap; gap:10px; }
        .fap-btn { display:inline-flex; align-items:center; justify-content:center; gap:8px; border-radius:10px; padding:10px 15px; min-height:42px; font-size:13px; font-weight:700; text-decoration:none; border:1px solid transparent; transition:all .18s ease; }
        .fap-btn-light { background:#fff; border-color:#e5e8f0; color:#4b556b; }
        .fap-btn-light:hover { background:#f9faff; border-color:#cfd4e2; color:#252f45; }
        .fap-btn-primary { background:var(--fap-primary); color:#fff; box-shadow:0 7px 18px rgba(99,91,255,.2); }
        .fap-btn-primary:hover { background:var(--fap-primary-dark); color:#fff; transform:translateY(-1px); }
        .fap-meta-row { display:flex; align-items:center; gap:9px; }
        .fap-status { display:inline-flex; align-items:center; gap:7px; border-radius:999px; padding:7px 11px; font-size:10px; letter-spacing:.08em; font-weight:800; }
        .fap-status:before { content:""; width:6px; height:6px; border-radius:50%; background:currentColor; }
        .fap-status-draft { color:#9a6811; background:#fff5df; }
        .fap-status-published { color:#16835c; background:#e8f8f1; }
        .fap-status-archived { color:#6d7483; background:#eceef3; }
        .fap-version { color:#7c8497; font-size:12px; font-weight:600; }
        .fap-preview-layout { display:grid; grid-template-columns:minmax(0,1fr) 280px; gap:22px; align-items:start; }
        .fap-preview-main { min-width:0; }
        .fap-preview-card { background:var(--fap-surface); border:1px solid #e9ebf2; border-radius:18px; box-shadow:0 12px 40px rgba(29,39,69,.055); overflow:hidden; }
        .fap-cover { position:relative; padding:34px 42px 30px; background:linear-gradient(120deg,#211d56 0%,#39328d 52%,#665dff 100%); color:white; overflow:hidden; }
        .fap-cover:after { content:""; position:absolute; width:330px; height:330px; right:-100px; top:-190px; border:1px solid rgba(255,255,255,.16); border-radius:50%; box-shadow:0 0 0 35px rgba(255,255,255,.035),0 0 0 75px rgba(255,255,255,.025); }
        .fap-cover-inner { position:relative; z-index:1; max-width:760px; }
        .fap-category { display:inline-flex; align-items:center; gap:7px; padding:6px 10px; border-radius:7px; background:rgba(255,255,255,.13); border:1px solid rgba(255,255,255,.15); color:#eeedff; font-size:10px; font-weight:800; letter-spacing:.1em; text-transform:uppercase; }
        .fap-cover h2 { color:#fff; font-size:clamp(24px,3vw,33px); letter-spacing:-.045em; font-weight:800; line-height:1.2; margin:18px 0 9px; }
        .fap-cover p { max-width:680px; color:rgba(255,255,255,.76); font-size:14px; line-height:1.7; margin:0; }
        .fap-instructions { margin-top:17px; padding:12px 14px; border-radius:10px; background:rgba(255,255,255,.1); color:#f2f1ff; font-size:12px; line-height:1.6; }
        .fap-form-body { padding:30px 42px 34px; }
        .fap-progress-wrap { margin-bottom:28px; }
        .fap-progress-top { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:10px; color:#798197; font-size:11px; font-weight:700; }
        .fap-progress-track { height:6px; border-radius:99px; background:#edf0f6; overflow:hidden; }
        .fap-progress-fill { height:100%; border-radius:99px; background:linear-gradient(90deg,#635bff,#9b7bff); transition:width .25s ease; }
        .fap-page-intro { margin-bottom:27px; }
        .fap-page-kicker { color:#8b91a2; font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:.13em; }
        .fap-page-intro h3 { font-size:20px; letter-spacing:-.03em; font-weight:800; margin:7px 0 5px; color:#202a3e; }
        .fap-page-intro p { color:#81899b; font-size:13px; line-height:1.6; margin:0; }
        .fap-fields-grid { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); column-gap:18px; row-gap:0; align-items:start; }
        .fap-field { min-width:0; margin:0 0 24px; }
        .fap-field-label { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:9px; color:#303a50; font-size:13px; font-weight:750; }
        .fap-required { color:#9aa1b0; font-size:10px; font-weight:650; }
        .fap-control { display:block; width:100%; min-height:46px; border:1px solid #dfe3ec; border-radius:9px; background:#fafbfe; color:#626d82; padding:11px 13px; font-size:13px; box-shadow:none; opacity:1; }
        .fap-control:disabled,.fap-control[readonly] { background:#fafbfe; color:#7d8799; opacity:1; cursor:default; }
        textarea.fap-control { min-height:104px; resize:vertical; }
        select.fap-control[multiple] { min-height:115px; }
        .fap-field-help { display:block; color:#9299a8; font-size:11px; margin-top:8px; line-height:1.5; }
        .fap-shell .fap-control { color:#303a50; background:#fff; cursor:text; }
        .fap-shell .fap-control:focus { outline:0; border-color:#817aff; box-shadow:0 0 0 3px rgba(99,91,255,.11); }
        .fap-shell .fap-choice { cursor:pointer; }
        .fap-shell .fap-choice:hover { border-color:#c9c5ff; background:#fafaff; }
        .fap-validation-error { display:block; color:#c33f4b; font-size:11px; margin-top:7px; }
        .fap-signature-input small { display:block; color:#9299a8; font-size:11px; margin-top:7px; }
        .fap-upload .fap-btn { cursor:pointer; }
        .fap-preview-submitted { text-align:center; padding:58px 28px; }
        .fap-preview-submitted .fap-empty-icon { background:#e8f8f1; color:#16835c; }
        .fap-preview-submitted h3 { color:#1f7455; }

        .fap-choice-list { display:flex; flex-direction:column; gap:9px; }
        .fap-choice { display:flex; align-items:center; gap:10px; border:1px solid #e7eaf1; background:#fff; border-radius:9px; padding:11px 13px; color:#687287; font-size:12px; font-weight:550; }
        .fap-choice input { accent-color:var(--fap-primary); width:15px; height:15px; }
        .fap-single-choice { width:fit-content; }
        .fap-upload { border:1px dashed #cfd4e3; background:#fafaff; border-radius:12px; padding:22px; display:flex; align-items:center; flex-direction:column; gap:5px; color:#515b72; text-align:center; }
        .fap-upload-icon { width:40px; height:40px; display:grid; place-items:center; border-radius:12px; background:#efefff; color:var(--fap-primary); font-size:21px; margin-bottom:4px; }
        .fap-upload strong { font-size:12px; }
        .fap-upload small,.fap-signature small { color:#9299a8; font-size:11px; }
        .fap-signature { min-height:125px; border:1px dashed #cfd4e3; border-radius:10px; background:repeating-linear-gradient(0deg,#fff,#fff 31px,#f0f2f7 32px); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px; color:#8a92a3; font-size:12px; }
        .fap-address-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
        .fap-address-grid input:first-child,.fap-address-grid input:last-child { grid-column:1/-1; }
        .fap-content-heading { font-size:17px; font-weight:800; color:#28334a; margin:28px 0 12px; }
        .fap-content-paragraph { color:#778196; font-size:13px; line-height:1.7; margin:0 0 20px; }
        .fap-divider { height:1px; background:#edf0f5; margin:25px 0; }
        .fap-form-footer { display:flex; align-items:center; justify-content:space-between; gap:14px; border-top:1px solid #edf0f5; padding-top:22px; margin-top:32px; }
        .fap-page-count { color:#9299a8; font-size:11px; font-weight:650; }
        .fap-nav { display:flex; gap:9px; }
        .fap-nav button { border:1px solid #e2e6ef; background:#fff; color:#586278; border-radius:9px; padding:10px 14px; font-size:12px; font-weight:750; }
        .fap-nav button:disabled { opacity:.42; cursor:not-allowed; }
        .fap-nav button.fap-next { background:var(--fap-primary); border-color:var(--fap-primary); color:#fff; }
        .fap-sidebar { display:flex; flex-direction:column; gap:14px; }
        .fap-side-card { background:#fff; border:1px solid #e9ebf2; border-radius:15px; padding:19px; box-shadow:0 8px 25px rgba(29,39,69,.035); }
        .fap-side-title { display:flex; align-items:center; gap:9px; color:#344057; font-size:12px; font-weight:800; margin-bottom:15px; }
        .fap-side-title i { color:var(--fap-primary); font-size:17px; }
        .fap-stat-grid { display:grid; grid-template-columns:1fr 1fr; gap:9px; }
        .fap-stat { background:#f7f8fc; border-radius:10px; padding:12px; }
        .fap-stat strong { display:block; color:#263149; font-size:20px; line-height:1.2; letter-spacing:-.04em; }
        .fap-stat span { display:block; color:#9299a8; font-size:10px; margin-top:5px; font-weight:650; }
        .fap-page-list { display:flex; flex-direction:column; gap:7px; }
        .fap-page-item { display:flex; align-items:center; gap:10px; width:100%; border:1px solid transparent; border-radius:9px; background:transparent; padding:9px; text-align:left; color:#788196; font-size:11px; font-weight:650; }
        .fap-page-item:hover { background:#f7f7ff; }
        .fap-page-item.active { background:#f0efff; color:#554de4; border-color:#e5e3ff; }
        .fap-page-number { width:25px; height:25px; flex:0 0 25px; display:grid; place-items:center; border-radius:8px; background:#f0f2f7; color:#81899a; font-size:10px; font-weight:800; }
        .fap-page-item.active .fap-page-number { background:#635bff; color:#fff; }
        .fap-side-note { color:#8a92a3; font-size:11px; line-height:1.65; margin:0; }
        .fap-completion { margin-top:14px; padding:18px 20px; border:1px solid #dcefe6; border-radius:13px; background:#f3fbf7; }
        .fap-completion h4 { color:#237553; font-size:12px; font-weight:800; margin:0 0 7px; }
        .fap-completion p { color:#648775; font-size:12px; line-height:1.6; margin:0; }
        .fap-state-card { background:#fff; border:1px solid #e9ebf2; border-radius:18px; padding:70px 25px; text-align:center; box-shadow:0 12px 40px rgba(29,39,69,.04); }
        .fap-state-card h3 { font-size:18px; font-weight:800; margin:15px 0 5px; }
        .fap-state-card p { color:#8790a2; font-size:13px; margin:0; }
        .fap-loader { width:34px; height:34px; border:3px solid #e9e8ff; border-top-color:#635bff; border-radius:50%; margin:auto; animation:fap-spin .8s linear infinite; }
        @keyframes fap-spin { to { transform:rotate(360deg); } }
        .fap-error { border:1px solid #f2d2d2; background:#fff8f8; border-radius:14px; padding:20px; color:#9b3d45; font-size:13px; }
        .fap-error button { margin-left:12px; border:1px solid #e9bfc2; background:#fff; border-radius:8px; padding:7px 11px; color:#9b3d45; font-weight:700; font-size:11px; }
        .fap-empty { text-align:center; padding:55px 25px; background:#fff; border:1px solid #e9ebf2; border-radius:18px; }
        .fap-empty-icon { width:58px; height:58px; margin:0 auto 15px; border-radius:17px; display:grid; place-items:center; background:#f0efff; color:#635bff; font-size:25px; }
        .fap-empty h3 { font-size:17px; font-weight:800; }
        .fap-empty p { color:#8790a2; font-size:13px; max-width:440px; margin:7px auto 18px; }
        @media(max-width:1100px) { .fap-preview-layout { grid-template-columns:minmax(0,1fr) 240px; gap:15px; } .fap-cover,.fap-form-body { padding-left:28px; padding-right:28px; } }
        @media(max-width:850px) { .fap-preview-layout { grid-template-columns:1fr; } .fap-sidebar { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); } .fap-sidebar .fap-side-card:last-child { grid-column:1/-1; } }
        @media(max-width:600px) { .fap-fields-grid { grid-template-columns:repeat(12,minmax(0,1fr)); column-gap:12px; } .fap-shell .fap-page { padding:22px 14px 42px; } .fap-heading-row { align-items:flex-start; flex-direction:column; } .fap-actions { width:100%; } .fap-actions .fap-btn { flex:1; } .fap-cover { padding:26px 21px; } .fap-form-body { padding:23px 20px 25px; } .fap-sidebar { display:flex; } .fap-address-grid { grid-template-columns:1fr; } .fap-address-grid input { grid-column:1/-1; } .fap-form-footer { align-items:flex-start; flex-direction:column; } .fap-nav { width:100%; } .fap-nav button { flex:1; } }
      `}</style>

      <MyHeader />
      <Sidebar />

      <div className="content-body">
        <div className="fap-page">
          <div className="fap-heading-row">
            <div>
              <div className="fap-breadcrumbs">
                <Link to="/admin/dashboard">Dashboard</Link>
                <i className="ri-arrow-right-s-line" />
                <Link to="/admin/dashboard/forms">Forms</Link>
                <i className="ri-arrow-right-s-line" />
                <span>Preview</span>
              </div>
              <div className="fap-eyebrow">
                Form management / Preview workspace
              </div>
              <h1>Form Preview</h1>
              
            </div>

            <div className="fap-actions">
              <Link
                to="/admin/dashboard/forms"
                className="fap-btn fap-btn-light"
              >
                <i className="ri-arrow-left-line" /> All forms
              </Link>
              <Link
                to={`/admin/dashboard/forms/${id}/edit`}
                className="fap-btn fap-btn-primary"
              >
                <i className="ri-edit-line" /> Edit form
              </Link>
            </div>
          </div>

          {record && (
            <div className="fap-meta-row" style={{ marginBottom: 18 }}>
              <span className={statusStyles[status] || statusStyles.draft}>
                {status.toUpperCase()}
              </span>
              {versionNumber && (
                <span className="fap-version">
                  Published version {versionNumber}
                </span>
              )}
            </div>
          )}

          {loading && <LoadingState />}

          {!loading && error && (
            <div className="fap-error" role="alert">
              <i className="ri-error-warning-line" /> {error}
              <button type="button" onClick={() => window.location.reload()}>
                Try again
              </button>
            </div>
          )}

          {!loading && !error && record && !form && (
            <div className="fap-empty">
              <div className="fap-empty-icon">
                <i className="ri-file-edit-line" />
              </div>
              <h3>No form schema available</h3>
              <p>
                This form does not have a saved draft or published version to
                preview yet. Open the builder to start designing it.
              </p>
              <Link
                to={`/admin/dashboard/forms/${id}/edit`}
                className="fap-btn fap-btn-primary"
              >
                <i className="ri-layout-masonry-line" /> Open form builder
              </Link>
            </div>
          )}

          {!loading && !error && form && (
            <div className="fap-preview-layout">
              <main className="fap-preview-main">
                <section className="fap-preview-card">
                  <header className="fap-cover">
                    <div className="fap-cover-inner">
                      <span className="fap-category">
                        <i className="ri-folders-line" />
                        {record?.category || form.category || "General"}
                      </span>
                      <h2>{form.title || "Untitled form"}</h2>
                      {form.description && <p>{form.description}</p>}
                      {form.instructions && (
                        <div className="fap-instructions">
                          {form.instructions}
                        </div>
                      )}
                    </div>
                  </header>

                  <div className="fap-form-body">
                    {form.settings?.showProgress !== false &&
                      pages.length > 1 && (
                        <div className="fap-progress-wrap">
                          <div className="fap-progress-top">
                            <span>
                              YOUR PROGRESS · PAGE {currentPage + 1} OF{" "}
                              {pages.length}
                            </span>
                            <span>{progress}% complete</span>
                          </div>
                          <div className="fap-progress-track">
                            <div
                              className="fap-progress-fill"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      )}

                    {previewSubmitted ? (
                      <div className="fap-preview-submitted">
                        <div className="fap-empty-icon">
                          <i className="ri-checkbox-circle-line" />
                        </div>
                        <h3>Preview submission complete</h3>
                        <p>
                          {form.completionMessage ||
                            "Thank you. Your preview response has been completed."}
                        </p>
                        <p className="fap-side-note" style={{ marginTop: 10 }}>
                          This was a local test only. No response was sent to
                          the server.
                        </p>
                        <button
                          type="button"
                          className="fap-btn fap-btn-primary"
                          onClick={() => {
                            setAnswers({});
                            setFieldErrors({});
                            setCurrentPage(0);
                            setPreviewSubmitted(false);
                          }}
                        >
                          Start preview again
                        </button>
                      </div>
                    ) : (
                      activePage && (
                        <>
                          <div className="fap-page-intro">
                            <div className="fap-page-kicker">
                              Section {currentPage + 1}
                            </div>
                            <h3>
                              {activePage.title || `Page ${currentPage + 1}`}
                            </h3>
                            {activePage.description && (
                              <p>{activePage.description}</p>
                            )}
                          </div>

                          {activePage.fields?.length ? (
                            <div className="fap-fields-grid">
                              {activePage.fields.map((field) => (
                                <PreviewField
                                  key={field.id || field.key}
                                  field={field}
                                  value={answers[field.key || field.id]}
                                  onChange={(value) =>
                                    updateAnswer(field, value)
                                  }
                                  error={fieldErrors[field.key || field.id]}
                                />
                              ))}
                            </div>
                          ) : (
                            <div className="fap-empty" style={{ padding: 30 }}>
                              <div className="fap-empty-icon">
                                <i className="ri-file-list-3-line" />
                              </div>
                              <h3>This section is empty</h3>
                              <p>No fields have been added to this page yet.</p>
                            </div>
                          )}
                        </>
                      )
                    )}

                    {!previewSubmitted && (
                      <footer className="fap-form-footer">
                        <span className="fap-page-count">
                          {fieldCount} fields <span aria-hidden="true">·</span>{" "}
                          {pages.length} {pages.length === 1 ? "page" : "pages"}
                        </span>
                        <div className="fap-nav">
                          <button
                            type="button"
                            disabled={currentPage === 0}
                            onClick={() =>
                              setCurrentPage((page) => Math.max(0, page - 1))
                            }
                          >
                            <i className="ri-arrow-left-line" /> Previous
                          </button>
                          <button
                            type="button"
                            className="fap-next"
                            onClick={
                              currentPage >= pages.length - 1
                                ? submitPreview
                                : goNext
                            }
                          >
                            {currentPage >= pages.length - 1
                              ? "Submit preview"
                              : "Next section"}
                            <i className="ri-arrow-right-line" />
                          </button>
                        </div>
                      </footer>
                    )}
                  </div>
                </section>

                {!previewSubmitted && currentPage === pages.length - 1 && (
                  <div className="fap-completion">
                    <h4>
                      <i className="ri-checkbox-circle-line" /> Completion
                      experience
                    </h4>
                    <p>
                      When you finish the last page, select “Submit preview” to
                      test the completion screen. Nothing is sent to the server.
                    </p>
                  </div>
                )}
              </main>

              <aside className="fap-sidebar">
                <section className="fap-side-card">
                  <div className="fap-side-title">
                    <i className="ri-bar-chart-box-line" /> Form overview
                  </div>
                  <div className="fap-stat-grid">
                    <div className="fap-stat">
                      <strong>{pages.length}</strong>
                      <span>Pages</span>
                    </div>
                    <div className="fap-stat">
                      <strong>{fieldCount}</strong>
                      <span>Fields</span>
                    </div>
                  </div>
                </section>

                <section className="fap-side-card">
                  <div className="fap-side-title">
                    <i className="ri-list-ordered" /> Form sections
                  </div>
                  <div className="fap-page-list">
                    {pages.map((page, index) => (
                      <button
                        type="button"
                        key={page.id || index}
                        className={`fap-page-item ${currentPage === index ? "active" : ""}`}
                        onClick={() => setCurrentPage(index)}
                      >
                        <span className="fap-page-number">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span>{page.title || `Page ${index + 1}`}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="fap-side-card">
                  <div className="fap-side-title">
                    <i className="ri-information-line" /> Preview mode
                  </div>
                  <p className="fap-side-note">
                    Interactive test mode: enter sample answers, choose options,
                    and move through the form. Your entries stay in this browser
                    session; this preview does not upload files or create an
                    applicant submission.
                  </p>
                </section>
              </aside>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
