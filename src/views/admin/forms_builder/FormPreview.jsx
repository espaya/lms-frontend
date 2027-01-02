import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";

import {
  getForm,
  getApiErrorMessage,
  fromApiSchema,
} from "../../../components/form_builder_components/utils/formBuilderApi";
import SignatureCapture from "../../../components/form_builder_components/components/SignatureCapture";
import AnswerPreview from "../../../components/form_builder_components/components/AnswerPreview";
import {
  evaluateFormRules,
  resolveNextPageIndex,
  resolveVisiblePageIndex,
  getEffectiveFieldState,
  validatePage as validateSchemaPage,
  collectActiveAnswers,
  getRepeatableRowFieldState,
  validateFieldValue,
} from "../../../components/form_builder_components/utils/ruleEngine";
import {
  getEditableFormVersion,
  getVersionLabel,
} from "../../../components/form_builder_components/utils/formVersioning";

const statusStyles = {
  draft: "fap-status fap-status-draft",
  published: "fap-status fap-status-published",
  archived: "fap-status fap-status-archived",
};

function focusFirstInvalid(container) {
  if (!container) return;
  const nested = container.querySelector(".fap-repeatable-child.has-error");
  const error = nested || container.querySelector(".fap-repeatable-child-error, .fap-validation-error, .fap-error");
  const target = nested || error?.closest(".fap-preview-field-wrap") || error?.parentElement;
  if (!target) return;
  target.scrollIntoView?.({ behavior: "smooth", block: "center" });
  const control = target.matches?.("input,select,textarea,button,[tabindex]")
    ? target
    : target.querySelector?.("input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[tabindex]:not([tabindex='-1'])");
  control?.focus?.({ preventScroll: true });
}

function getFormSchema(record) {
  // This is the authenticated admin preview route, so preview the latest draft
  // when one exists; otherwise preview the current published version.
  return getEditableFormVersion(record)?.schema || null;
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

function isEmptyValue(value) {
  if (value == null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object" && !(typeof File !== "undefined" && value instanceof File)) {
    return Object.values(value).every(isEmptyValue);
  }
  return false;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(Number(bytes))) return "";
  const size = Number(bytes);
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;
}

function RepeatablePreview({ field, value = [], onChange, disabled, showErrors = false }) {
  const rows = Array.isArray(value) ? value : [];
  const minimum = Math.max(0, Number(field.minItems ?? 0));
  const maximum = Math.max(minimum, Number(field.maxItems ?? 5));
  const children = Array.isArray(field.children) ? field.children : [];
  const updateRow = (index, key, nextValue) => onChange(rows.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: nextValue } : row));
  const renderChild = (child, row, index, childIndex, status) => {
    const key = child.key || child.id || `child_${childIndex + 1}`;
    const value = row?.[key] ?? (child.type === "checkbox" ? false : ["checkboxes","multiselect","multi_select"].includes(child.type) ? [] : "");
    const locked = disabled || !status.enabled;
    const options = Array.isArray(child.options) ? child.options.map(getOption) : [];
    let control;
    if (child.type === "textarea") control = <textarea className="fap-control" rows={child.rows || 3} disabled={locked} required={!!child.required} minLength={child.validation?.minLength ?? undefined} maxLength={child.validation?.maxLength ?? undefined} value={value} placeholder={child.placeholder || ""} onChange={e=>updateRow(index,key,e.target.value)}/>;
    else if (["select","radio","checkboxes","multiselect","multi_select"].includes(child.type)) {
      const multi = ["checkboxes","multiselect","multi_select"].includes(child.type);
      if (child.type === "radio" || child.type === "checkboxes") control = <div className="fap-choice-list">{options.map(option=><label className="fap-choice" key={option.value}><input type={child.type==="radio"?"radio":"checkbox"} name={`${field.key}-${index}-${key}`} disabled={locked} checked={child.type==="radio"?value===option.value:(Array.isArray(value)?value:[]).includes(option.value)} onChange={e=>updateRow(index,key,child.type==="radio"?option.value:e.target.checked?[...(Array.isArray(value)?value:[]),option.value]:(Array.isArray(value)?value:[]).filter(v=>v!==option.value))}/><span>{option.label}</span></label>)}</div>;
      else control = <select className="fap-control" disabled={locked} multiple={multi} value={multi?(Array.isArray(value)?value:[]):value} onChange={e=>updateRow(index,key,multi?Array.from(e.target.selectedOptions,o=>o.value):e.target.value)}>{!multi&&<option value="">Select an option</option>}{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>;
    } else if (child.type === "checkbox") control = <label className="fap-choice"><input type="checkbox" disabled={locked} checked={value===true} onChange={e=>updateRow(index,key,e.target.checked)}/><span>{child.checkboxLabel||child.label}</span></label>;
    else if (["date","time","datetime","datetime-local"].includes(child.type)) control = <input className="fap-control" type={child.type==="datetime"?"datetime-local":child.type} disabled={locked} required={!!child.required} value={value} min={child.type==="time"?child.validation?.minTime||undefined:child.validation?.minDate||undefined} max={child.type==="time"?child.validation?.maxTime||undefined:child.validation?.maxDate||undefined} onChange={e=>updateRow(index,key,e.target.value)}/>;
    else if (child.type === "signature") control = <SignatureCapture value={value} onChange={v=>updateRow(index,key,v)} disabled={locked}/>;
    else if (child.type === "address") {const parts=child.addressFields?.length?child.addressFields:["street","city","region","postal_code","country"];control=<div className="fap-address-grid">{parts.map(part=><input key={part} className="fap-control" placeholder={part.replace(/_/g," ")} disabled={locked} value={value?.[part]||""} onChange={e=>updateRow(index,key,{...(value||{}),[part]:e.target.value})}/>)}</div>;}
    else if (["file","image","pdf"].includes(child.type)) {const files=Array.isArray(value)?value:value?[value]:[];const multiple=child.multipleFiles===true;const allowed=child.allowedTypes?.length?child.allowedTypes:child.type==="image"?["image/*"]:child.type==="pdf"?[".pdf","application/pdf"]:[];control=<div className="fap-upload"><input className="fap-control" type="file" disabled={locked} multiple={multiple} accept={allowed.join(",")||undefined} onChange={e=>{const selected=Array.from(e.target.files||[]);const maxCount=multiple?Math.max(1,Number(child.maxFiles||1)):1;const maxBytes=Number(child.maxFileSizeMb||10)*1048576;const valid=f=>!allowed.length||allowed.some(rule=>rule.startsWith(".")?f.name.toLowerCase().endsWith(rule.toLowerCase()):rule.endsWith("/*")?f.type.toLowerCase().startsWith(rule.slice(0,-1).toLowerCase()):f.type.toLowerCase()===rule.toLowerCase());if((multiple?files.length:0)+selected.length<=maxCount&&selected.every(f=>f.size<=maxBytes&&valid(f)))updateRow(index,key,multiple?[...files,...selected].map(f=>({name:f.name,size:f.size,type:f.type,lastModified:f.lastModified})):selected[0]?{name:selected[0].name,size:selected[0].size,type:selected[0].type,lastModified:selected[0].lastModified}:null);e.target.value="";}}/>{files.map((file,n)=><div key={`${file.name}-${n}`}>{file.name}<button type="button" disabled={locked} onClick={()=>updateRow(index,key,multiple?files.filter((_,j)=>j!==n):null)}>Remove</button></div>)}</div>;}
    else control = <input className="fap-control" type={child.type==="email"?"email":child.type==="number"?"number":child.type==="phone"?"tel":"text"} disabled={locked} required={!!child.required} value={value} placeholder={child.placeholder||""} min={child.validation?.min} max={child.validation?.max} minLength={child.validation?.minLength ?? undefined} maxLength={child.validation?.maxLength ?? undefined} pattern={child.validation?.pattern || undefined} onChange={e=>updateRow(index,key,e.target.value)}/>;
    const childErrors = showErrors && status.visible && status.enabled ? validateFieldValue(child, value) : [];
    const childDomId = `fap-repeatable-${field.key || field.id}-${index}-${key}`;
    const labelId = `${childDomId}-label`;
    const errorId = `${childDomId}-errors`;
    return <div className={`fap-repeatable-child${childErrors.length ? " has-error" : ""}`} key={key} role="group" aria-labelledby={labelId} aria-describedby={childErrors.length ? errorId : undefined} tabIndex={-1}>
      <span className="fap-repeatable-child-label" id={labelId}>{child.label||"Item detail"}{child.required?" *":""}</span>
      {control}
      {child.helpText&&<small className="fap-field-help">{child.helpText}</small>}
      <div className="fap-repeatable-child-errors" id={errorId} aria-live="polite" aria-atomic="true">
        {childErrors.map((message,errorIndex)=><small className="fap-error fap-repeatable-child-error" key={`${key}-error-${errorIndex}`}>{message}</small>)}
      </div>
    </div>;
  };
  return <div className="fap-repeatable">{rows.map((row,index)=>{const state=getRepeatableRowFieldState(field,row||{});return <div className="fap-repeatable-row" key={`${field.key||field.id}-${index}`} role="group" aria-label={`Repeatable item ${index+1}`}><div className="fap-repeatable-row-head"><strong>Item {index+1}</strong><button type="button" className="fap-repeatable-remove" disabled={disabled||rows.length<=minimum} onClick={()=>onChange(rows.filter((_,j)=>j!==index))} aria-label={`Remove item ${index+1}`}>Remove</button></div><div className="fap-repeatable-fields">{children.map((child,childIndex)=>{const key=child.key||child.id||`child_${childIndex+1}`;const status=state[key]||{visible:true,enabled:true};return status.visible?renderChild(child,row,index,childIndex,status):null;})}{!children.length&&<small className="fap-field-help">No nested fields have been configured for this group.</small>}</div></div>;})}<button type="button" className="fap-btn fap-btn-light fap-repeatable-add" disabled={disabled||rows.length>=maximum} onClick={()=>onChange([...rows,Object.fromEntries(children.map((child,index)=>[child.key||child.id||`child_${index+1}`,child.type==="checkbox"?false:["checkboxes","multiselect","multi_select"].includes(child.type)?[]:""]))])} aria-label="Add repeatable item"><i className="ri-add-line" aria-hidden="true"/> Add item</button><small className="fap-field-help">{minimum>0?`Minimum ${minimum}`:"Optional"} · Maximum {maximum} item(s)</small></div>;
}

function PreviewField({ field, value, onChange, onError, error, disabled = false }) {
  const fieldId = field.key || field.id;
  const columnSpan = Math.min(12, Math.max(1, Number(field.columnSpan) || 12));
  const options = Array.isArray(field.options) ? field.options.map(getOption) : [];
  const commonProps = {
    id: fieldId,
    className: "fap-control",
    autoComplete: "off",
    placeholder: field.placeholder || "",
    value: value ?? "",
    disabled,
    onChange: (event) => onChange(event.target.value),
  };

  // Page-break markers are structural metadata; the schema's pages drive navigation.
  // Do not render them as ordinary text inputs.
  if (field.type === "pagebreak") return null;
  if (["heading", "paragraph", "divider"].includes(field.type)) {
    if (field.type === "heading") {
      return <div className="fap-content-heading" style={{ gridColumn: `span ${columnSpan}` }}>{field.label}</div>;
    }
    if (field.type === "paragraph") {
      return <p className="fap-content-paragraph" style={{ gridColumn: `span ${columnSpan}` }}>{field.label}</p>;
    }
    return <div className="fap-divider" style={{ gridColumn: `span ${columnSpan}` }} />;
  }

  let control;
  switch (field.type) {
    case "section":
      return (
        <div className="fap-preview-section" style={{ gridColumn: `span ${columnSpan}` }}>
          <h4>{field.label || "Section"}</h4>
          {field.helpText && <p>{field.helpText}</p>}
        </div>
      );
    case "textarea":
      control = <textarea {...commonProps} rows={field.rows || 4} />;
      break;
    case "select":
      control = (
        <select {...commonProps}>
          <option value="">{field.placeholder || "Select an option"}</option>
          {options.map((option, index) => (
            <option key={`${option.value}-${index}`} value={option.value}>{option.label}</option>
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
          disabled={disabled}
          value={Array.isArray(value) ? value : []}
          onChange={(event) => onChange(Array.from(event.target.selectedOptions, (option) => option.value))}
        >
          {options.map((option, index) => (
            <option key={`${option.value}-${index}`} value={option.value}>{option.label}</option>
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
                disabled={disabled}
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
                  disabled={disabled}
                  checked={selected.includes(option.value)}
                  onChange={(event) => onChange(
                    event.target.checked
                      ? [...selected, option.value]
                      : selected.filter((item) => item !== option.value)
                  )}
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
            disabled={disabled}
            checked={value === true}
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
          type={field.type === "date" ? "date" : field.type === "time" ? "time" : "datetime-local"}
          min={field.type === "time" ? field.validation?.minTime || undefined : field.validation?.minDate || undefined}
          max={field.type === "time" ? field.validation?.maxTime || undefined : field.validation?.maxDate || undefined}
        />
      );
      break;
    case "file":
    case "image":
    case "pdf": {
      const files = Array.isArray(value) ? value : value ? [value] : [];
      const multiple = field.multipleFiles === true;
      const maxFiles = multiple ? Math.max(1, Number(field.maxFiles || 1)) : 1;
      const allowedTypes = Array.isArray(field.allowedTypes) ? field.allowedTypes : [];
      const effectiveAllowedTypes = allowedTypes.length
        ? allowedTypes
        : field.type === "image"
          ? ["image/*"]
          : field.type === "pdf"
            ? [".pdf", "application/pdf"]
            : [];
      const accept = effectiveAllowedTypes.join(",") || field.accept || undefined;
      const handleFiles = (event) => {
        const selected = Array.from(event.target.files || []);
        const maxBytes = Number(field.maxFileSizeMb || 10) * 1024 * 1024;
        const accepted = (file) => !effectiveAllowedTypes.length || effectiveAllowedTypes.some((ruleValue) => {
          const rule = String(ruleValue).toLowerCase().trim();
          const name = file.name.toLowerCase();
          const mime = String(file.type || "").toLowerCase();
          return rule.startsWith(".")
            ? name.endsWith(rule)
            : rule.endsWith("/*")
              ? mime.startsWith(rule.slice(0, -1))
              : mime === rule;
        });
        let message = "";
        const existingCount = multiple ? files.length : 0;
        if (existingCount + selected.length > maxFiles) {
          message = `You already selected ${existingCount} file(s). Select no more than ${maxFiles} file(s) in total.`;
        } else {
          const invalid = selected.find((file) => file.size > maxBytes || !accepted(file));
          if (invalid) {
            message = invalid.size > maxBytes
              ? `${invalid.name} exceeds the ${field.maxFileSizeMb || 10} MB limit.`
              : `${invalid.name} is not an allowed file type.`;
          }
        }

        // Keep previously selected files intact when a later selection is invalid.
        // Validation feedback is stored separately from the answer payload.
        if (message) {
          onError?.(message);
        } else {
          onError?.("");
          onChange(multiple ? [...files, ...selected] : selected[0] || null);
        }
        event.target.value = ""; 
      };
      const currentFiles = value?.__previewError ? [] : files;
      control = (
        <div className="fap-upload">
          <span className="fap-upload-icon"><i className="ri-upload-cloud-2-line" /></span>
          <label className="fap-btn fap-btn-light" htmlFor={`${fieldId}-file`}>Choose {multiple ? "files" : "file"}</label>
          <input
            id={`${fieldId}-file`}
            type="file"
            multiple={multiple}
            disabled={disabled}
            accept={accept}
            style={{ display: "none" }}
            onChange={handleFiles}
          />
          {currentFiles.length ? (
            <ul className="fap-upload-file-list">
              {currentFiles.map((file, index) => (
                <li key={`${file.name}-${file.lastModified || 0}-${index}`}>
                  <span><strong>{file.name}</strong><small>{formatFileSize(file.size)}</small></span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(multiple ? currentFiles.filter((_, i) => i !== index) : null)}
                  >Remove</button>
                </li>
              ))}
            </ul>
          ) : (
            <small>{value?.__previewError || field.uploadInstructions || field.helpText || "Selected files stay in this local preview; nothing is uploaded."}</small>
          )}
          <small>Maximum {field.maxFileSizeMb || 10} MB per file{multiple ? ` · Up to ${maxFiles} files` : ""}</small>
        </div>
      );
      break;
    }
    case "signature":
      control = (
        <SignatureCapture
          value={typeof value === "string" || (value && typeof value === "object") ? value : ""}
          onChange={onChange}
          disabled={disabled}
          label={field.placeholder || "Draw your signature"}
        />
      );
      break;
    case "address": {
      const address = value && typeof value === "object" ? value : {};
      const configuredParts = Array.isArray(field.addressFields) && field.addressFields.length
        ? field.addressFields
        : ["street", "city", "region", "postal_code", "country"];
      const labels = {
        street: "Street address",
        street_address: "Street address",
        city: "City",
        region: "Region / State",
        state: "State",
        postal_code: "Postal code",
        postalCode: "Postal code",
        country: "Country",
      };
      control = (
        <div className="fap-address-grid">
          {configuredParts.map((key) => (
            <input
              key={key}
              className="fap-control"
              placeholder={labels[key] || key.replace(/_/g, " ")}
              aria-label={labels[key] || key}
              value={address[key] || ""}
              disabled={disabled}
              onChange={(event) => onChange({ ...address, [key]: event.target.value })}
            />
          ))}
        </div>
      );
      break;
    }
    case "repeatable":
      control = <RepeatablePreview field={field} value={value} onChange={onChange} disabled={disabled} showErrors={Boolean(error)} />;
      break;
    default:
      control = (
        <input
          {...commonProps}
          type={field.type === "email" ? "email" : field.type === "number" ? "number" : field.type === "phone" ? "tel" : "text"}
          min={field.validation?.min ?? undefined}
          max={field.validation?.max ?? undefined}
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
      {field.helpText && !["file", "image", "pdf", "signature", "repeatable"].includes(field.type) && (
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
  const [reviewStep, setReviewStep] = useState(false);
  const previewCardRef = useRef(null);
  const pendingInvalidFocusRef = useRef(false);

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

        const loaded = fromApiSchema(schema);
        // The top-level form resource carries the latest editable metadata,
        // while the selected version carries the actual field/page structure.
        setForm({
          ...loaded,
          title: response.title || loaded.title,
          description: response.description ?? loaded.description ?? "",
          category: response.category || loaded.category || "General",
        });
        setAnswers({});
        setFieldErrors({});
        setPreviewSubmitted(false);
        setReviewStep(false);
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
  const ruleState = useMemo(() => evaluateFormRules(form || {}, answers), [form, answers]);
  const visiblePages = useMemo(
    () => pages.filter((page) => ruleState.pages?.[page.id] !== false),
    [pages, ruleState],
  );
  const activePage = visiblePages[currentPage];
  const activeAnswers = useMemo(
    () => collectActiveAnswers(form || {}, answers, ruleState),
    [form, answers, ruleState],
  );
  const reviewEntries = useMemo(() => {
    const entries = [];
    (form?.pages || []).forEach((page) => {
      if (ruleState.pages?.[page.id] === false) return;
      (page.fields || []).forEach((field) => {
        const key = field.key || field.id;
        if (Object.prototype.hasOwnProperty.call(activeAnswers, key)) {
          entries.push({ key, label: field.label || key, field, value: activeAnswers[key] });
        }
      });
    });
    return entries;
  }, [form, ruleState, activeAnswers]);
  const previousVisiblePages = useRef(visiblePages);

  useEffect(() => {
    if (previousVisiblePages.current !== visiblePages) {
      const nextIndex = resolveVisiblePageIndex(previousVisiblePages.current, visiblePages, currentPage);
      if (nextIndex >= 0 && nextIndex !== currentPage) setCurrentPage(nextIndex);
      if (nextIndex < 0) setCurrentPage(0);
      previousVisiblePages.current = visiblePages;
    }
  }, [currentPage, visiblePages]);

  useEffect(() => {
    const activeKeys = new Set();
    visiblePages.forEach((visiblePage) => {
      (visiblePage.fields || []).forEach((field) => {
        const status = getEffectiveFieldState(field, visiblePage.fields || [], ruleState);
        if (status.visible && status.enabled) activeKeys.add(field.key || field.id);
      });
    });
    setFieldErrors((current) => {
      const next = Object.fromEntries(Object.entries(current).filter(([key]) => activeKeys.has(key)));
      return Object.keys(next).length === Object.keys(current).length ? current : next;
    });
  }, [visiblePages, ruleState]);

  useEffect(() => {
    if (!pendingInvalidFocusRef.current) return;
    pendingInvalidFocusRef.current = false;
    const frame = requestAnimationFrame(() => focusFirstInvalid(previewCardRef.current));
    return () => cancelAnimationFrame(frame);
  }, [fieldErrors, currentPage]);

  const fieldCount = useMemo(
    () => pages.reduce((total, page) => total + (page.fields?.length || 0), 0),
    [pages],
  );

  const status = record?.status || "draft";
  const editableVersion = getEditableFormVersion(record);
  const versionNumber = getVersionLabel(editableVersion);
  const progress = visiblePages.length
    ? Math.round(((currentPage + 1) / visiblePages.length) * 100)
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
    const rawErrors = validateSchemaPage(page, answers, ruleState);
    const nextErrors = {};
    (page?.fields || []).forEach((field) => {
      const key = field.key || field.id;
      const value = answers[key];
      const effectiveState = getEffectiveFieldState(field, page?.fields || [], ruleState);
      if (!effectiveState.visible || !effectiveState.enabled) return;
      if (field.type === "repeatable") {
        const rows = Array.isArray(value) ? value : [];
        const minimum = Math.max(0, Number(field.minItems ?? 0));
        const maximum = Math.max(minimum, Number(field.maxItems || 5));
        if (rows.length < minimum) nextErrors[key] = `Add at least ${minimum} item(s).`;
        else if (rows.length > maximum) nextErrors[key] = `Add no more than ${maximum} item(s).`;
      }
      if (["file", "image", "pdf"].includes(field.type) && value?.__previewError) {
        nextErrors[key] = value.__previewError;
      } else if (rawErrors[key]) {
        const messages = rawErrors[key];
        nextErrors[key] = Array.isArray(messages) ? messages[0] : String(messages);
      }
    });
    setFieldErrors((current) => {
      const otherPageErrors = { ...current };
      (page?.fields || []).forEach((field) => delete otherPageErrors[field.key || field.id]);
      return { ...otherPageErrors, ...nextErrors };
    });
    if (Object.keys(nextErrors).length) pendingInvalidFocusRef.current = true;
    return Object.keys(nextErrors).length === 0;
  };

  const goNext = () => {
    if (!validatePage(activePage)) return;
    const nextIndex = resolveNextPageIndex(visiblePages, currentPage, ruleState.navigation);
    if (nextIndex >= 0) setCurrentPage(nextIndex);
  };

  const submitPreview = () => {
    const allErrors = {};
    visiblePages.forEach((page) => {
      const pageErrors = validateSchemaPage(page, answers, ruleState);
      (page.fields || []).forEach((field) => {
        const key = field.key || field.id;
        const value = answers[key];
        const effectiveState = getEffectiveFieldState(field, page.fields || [], ruleState);
        const isActive = effectiveState.visible && effectiveState.enabled;

        // Validation and submission must use the same active-field boundary.
        // Hidden or disabled fields must not leave stale schema errors behind.
        if (!isActive) return;

        if (["file", "image", "pdf"].includes(field.type) && value?.__previewError) {
          allErrors[key] = value.__previewError;
        } else if (pageErrors[key]) {
          const messages = pageErrors[key];
          allErrors[key] = Array.isArray(messages) ? messages[0] : String(messages);
        }
      });
    });
    setFieldErrors(allErrors);
    if (Object.keys(allErrors).length) {
      pendingInvalidFocusRef.current = true;
      const firstInvalidPage = visiblePages.findIndex((page) =>
        page.fields?.some((field) => allErrors[field.key || field.id])
      );
      if (firstInvalidPage >= 0) setCurrentPage(firstInvalidPage);
      return;
    }
    // Final review is the confirmation boundary for this local preview.
    // Recompute the active payload from current rules before completing.
    setPreviewSubmitted(true);
    setReviewStep(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const renderPreviewField = (field, inheritedState = { visible: true, enabled: true }) => {
    const fieldKey = field.key || field.id;
    const ownState = ruleState.fields?.[field.id] || { visible: true, enabled: true };
    const state = {
      visible: inheritedState.visible && ownState.visible,
      enabled: inheritedState.enabled && ownState.enabled,
    };
    if (!state.visible) return null;
    return (
      <div className="fap-preview-field-wrap" key={field.id || fieldKey}>
        <PreviewField
          field={field}
          value={answers[fieldKey]}
          onChange={(value) => updateAnswer(field, value)}
          onError={(message) => setFieldErrors((current) => {
            const next = { ...current };
            if (message) next[fieldKey] = message;
            else delete next[fieldKey];
            return next;
          })}
          error={fieldErrors[fieldKey]}
          disabled={!state.enabled}
        />
        {field.type === "section" && activePage.fields
          .filter((child) => child.sectionId === field.id)
          .map((child) => renderPreviewField(child, state))}
      </div>
    );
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
        .fb-signature-capture { width:100%; border:1px dashed #cfd4e3; border-radius:12px; padding:12px; background:#fff; }
        .fb-signature-label { display:block; color:#667085; font-size:11px; font-weight:700; margin-bottom:8px; }
        .fb-signature-capture canvas { display:block; width:100%; height:150px; border:1px solid #e7eaf1; border-radius:8px; background:repeating-linear-gradient(0deg,#fff,#fff 31px,#f1f3f8 32px); touch-action:none; cursor:crosshair; }
        .fb-signature-actions { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:8px; }
        .fb-signature-actions small { color:var(--fap-muted); font-size:11px; }
        .fb-signature-actions button { border:0; background:transparent; color:var(--fap-primary); font-size:11px; font-weight:700; cursor:pointer; }
        .fb-signature-actions button:disabled { opacity:.45; cursor:not-allowed; }
        .fb-signature-capture.is-disabled { opacity:.65; }
        .fap-preview-field-wrap { min-width:0; display:contents; }
        .fap-preview-section { grid-column:1/-1; border-bottom:1px solid var(--fap-line); padding:14px 0 8px; margin-top:6px; }
        .fap-preview-section h4 { margin:0 0 5px; font-size:15px; font-weight:800; color:var(--fap-ink); }
        .fap-preview-section p { margin:0; color:var(--fap-muted); font-size:12px; }
        .fap-repeatable { display:flex; flex-direction:column; gap:10px; }
        .fap-repeatable-row { border:1px solid var(--fap-line); border-radius:12px; padding:13px; background:#fbfcff; }
        .fap-repeatable-row-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
        .fap-repeatable-row-head strong { font-size:12px; }
        .fap-repeatable-remove,.fap-upload-file-list button { border:0; background:transparent; color:#b54747; font-size:12px; font-weight:700; cursor:pointer; }
        .fap-repeatable-remove:disabled,.fap-upload-file-list button:disabled { opacity:.45; cursor:not-allowed; }
        .fap-repeatable-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
        .fap-repeatable-child { display:flex; flex-direction:column; gap:5px; font-size:11px; font-weight:700; color:#667085; }
        .fap-repeatable-add { align-self:flex-start; }
        .fap-upload-file-list { list-style:none; padding:0; margin:8px 0 0; width:100%; text-align:left; }
        .fap-upload-file-list li { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 0; border-top:1px solid var(--fap-line); }
        .fap-upload-file-list li span { display:flex; flex-direction:column; min-width:0; overflow-wrap:anywhere; }
        .fap-upload-file-list li strong { font-size:12px; }
        .fap-upload-file-list li small { font-size:10px; color:var(--fap-muted); }
        .fap-upload .fap-btn { cursor:pointer; }
        .fap-review-list { margin:18px 0 0; border:1px solid var(--fap-line); border-radius:12px; overflow:hidden; }
        .fap-review-item { padding:13px 15px; border-bottom:1px solid var(--fap-line); }
        .fap-review-item:last-child { border-bottom:0; }
        .fap-review-item dt { color:var(--fap-ink); font-size:12px; font-weight:800; margin-bottom:5px; }
        .fap-review-item dd { color:var(--fap-muted); font-size:12px; white-space:pre-wrap; overflow-wrap:anywhere; margin:0; }
        .fap-review-item dd .fb-answer-empty { color:#8a91a3; font-style:italic; }
        .fap-review-item dd .fb-answer-address,.fap-review-item dd .fb-answer-object { display:flex; flex-direction:column; gap:4px; margin:0; font-style:normal; line-height:1.55; }
        .fap-review-item dd .fb-answer-address strong,.fap-review-item dd .fb-answer-object strong { color:var(--fap-ink); font-weight:700; }
        .fap-review-item dd .fb-answer-signature { display:inline-flex; align-items:center; max-width:100%; min-width:180px; min-height:64px; padding:8px 12px; background:#fff; border:1px solid var(--fap-line); border-radius:8px; }
        .fap-review-item dd .fb-answer-signature img { display:block; width:min(100%,420px); max-height:120px; object-fit:contain; object-position:left center; }
        .fap-review-item dd .fb-answer-files,.fap-review-item dd .fb-answer-repeatable { margin:0; padding-left:20px; }
        .fap-review-item dd .fb-answer-repeatable li > span { display:block; margin:2px 0; }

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
                  {editableVersion?.status === "draft" ? "Draft version" : "Published version"} {versionNumber}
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
                <section className="fap-preview-card" ref={previewCardRef}>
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
                      visiblePages.length > 1 && (
                        <div className="fap-progress-wrap">
                          <div className="fap-progress-top">
                            <span>
                              YOUR PROGRESS · PAGE {currentPage + 1} OF{" "}
                              {visiblePages.length}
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
                            setReviewStep(false);
                          }}
                        >
                          Start preview again
                        </button>
                      </div>
                    ) : reviewStep ? (
                      <section className="fap-review-step" aria-labelledby="fap-review-heading">
                        <div className="fap-page-intro">
                          <div className="fap-page-kicker">FINAL CHECK</div>
                          <h3 id="fap-review-heading">Review your answers</h3>
                          <p>Check the answers below before completing this preview.</p>
                        </div>
                        {reviewEntries.length ? (
                          <dl className="fap-review-list">
                            {reviewEntries.map((entry) => (
                              <div className="fap-review-item" key={entry.key}>
                                <dt>{entry.label}</dt>
                                <dd><AnswerPreview field={entry.field} value={entry.value} /></dd>
                              </div>
                            ))}
                          </dl>
                        ) : <p>No active answers have been entered.</p>}
                      </section>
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
                              {activePage.fields
                                .filter((field) => !field.sectionId)
                                .map((field) => renderPreviewField(field))}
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
                          {visiblePages.length} {visiblePages.length === 1 ? "page" : "pages"}
                        </span>
                        <div className="fap-nav">
                          <button
                            type="button"
                            disabled={!reviewStep && currentPage === 0}
                            onClick={() => {
                              if (reviewStep) setReviewStep(false);
                              else setCurrentPage((page) => Math.max(0, page - 1));
                            }}
                          >
                            <i className="ri-arrow-left-line" /> {reviewStep ? "Back to form" : "Previous"}
                          </button>
                          <button
                            type="button"
                            className="fap-next"
                            onClick={() => {
                              if (reviewStep) submitPreview();
                              else if (currentPage >= visiblePages.length - 1) {
                                if (validatePage(activePage)) setReviewStep(true);
                              } else goNext();
                            }}
                          >
                            {reviewStep ? "Confirm preview" : currentPage >= visiblePages.length - 1 ? "Review answers" : "Next section"}
                            <i className="ri-arrow-right-line" />
                          </button>
                        </div>
                      </footer>
                    )}
                  </div>
                </section>

                {!previewSubmitted && !reviewStep && currentPage === visiblePages.length - 1 && (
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
                      <strong>{visiblePages.length}</strong>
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
                    {visiblePages.map((page, index) => (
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
