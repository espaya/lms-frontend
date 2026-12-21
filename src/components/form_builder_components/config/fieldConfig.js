// Central registry for supported field types and their initial configuration.
export const FIELD_GROUPS = [
  {
    title: "Text & contact",
    fields: [
      ["text", "Short text", "ri-text", "Single-line response"],
      ["textarea", "Long text", "ri-align-left", "Paragraph response"],
      ["email", "Email", "ri-mail-line", "Email address"],
      ["phone", "Phone number", "ri-phone-line", "Telephone number"],
      ["number", "Number", "ri-hashtag", "Numeric response"],
    ],
  },
  {
    title: "Choice",
    fields: [
      ["select", "Dropdown", "ri-arrow-down-circle-line", "Choose one option"],
      ["radio", "Multiple choice", "ri-radio-button-line", "Select one answer"],
      ["checkbox", "Checkbox", "ri-checkbox-line", "Yes/no or single tick"],
      [
        "checkboxes",
        "Checkbox group",
        "ri-list-check-2",
        "Select multiple options",
      ],
    ],
  },
  {
    title: "Date & time",
    fields: [
      ["date", "Date", "ri-calendar-line", "Date response"],
      ["time", "Time", "ri-time-line", "Time response"],
      ["datetime", "Date & time", "ri-calendar-event-line", "Date and time response"],
    ],
  },
  {
    title: "Uploads & layout",
    fields: [
      ["file", "File upload", "ri-attachment-2", "Attach a document"],
      ["image", "Image upload", "ri-image-line", "Upload an image"],
      ["pdf", "PDF upload", "ri-file-pdf-2-line", "Upload a PDF"],
      ["signature", "Signature", "ri-quill-pen-line", "Capture a signature"],
      ["address", "Address", "ri-map-pin-line", "Structured address"],
      ["repeatable", "Repeatable group", "ri-list-ordered", "Repeat a group of fields"],
      ["multiselect", "Multi-select", "ri-list-check", "Choose multiple options"],
      ["heading", "Heading", "ri-heading", "Section heading"],
      ["paragraph", "Description", "ri-paragraph", "Instructional text"],
      ["section", "Section", "ri-layout-row-line", "Group related fields"],
      ["pagebreak", "Page break", "ri-page-separator", "Start a new form page"],
      ["divider", "Divider", "ri-separator", "Visual separator"],
    ],
  },
];

export const FIELD_DEFAULTS = {
  text: {
    label: "Short answer",
    placeholder: "Enter your answer",
    required: false,
  },
  textarea: {
    label: "Long answer",
    placeholder: "Enter your answer",
    required: false,
  },
  email: {
    label: "Email address",
    placeholder: "name@example.com",
    required: false,
  },
  phone: {
    label: "Phone number",
    placeholder: "Enter phone number",
    required: false,
  },
  number: { label: "Number", placeholder: "Enter a number", required: false },
  select: {
    label: "Dropdown",
    placeholder: "Select an option",
    required: false,
    options: ["Option 1", "Option 2"],
  },
  radio: {
    label: "Multiple choice",
    required: false,
    options: ["Option 1", "Option 2"],
  },
  checkbox: { label: "I agree", required: false },
  checkboxes: {
    label: "Select all that apply",
    required: false,
    options: ["Option 1", "Option 2"],
  },
  date: { label: "Date", required: false },
  time: { label: "Time", required: false },
  datetime: { label: "Date and time", required: false },
  multiselect: { label: "Select all that apply", required: false, options: ["Option 1", "Option 2"] },
  file: { label: "Upload a file", required: false, allowedTypes: [".pdf", ".doc", ".docx"], maxFileSizeMb: 10, helpText: "Accepted formats and size limits will be configured." },
  image: { label: "Upload an image", required: false, allowedTypes: [".jpg", ".jpeg", ".png"], maxFileSizeMb: 5 },
  pdf: { label: "Upload a PDF", required: false, allowedTypes: [".pdf"], maxFileSizeMb: 10 },
  signature: { label: "Signature", required: false },
  address: { label: "Residential address", required: false, addressFields: ["street", "city", "region", "postal_code", "country"] },
  repeatable: { label: "Additional item", required: false, minItems: 1, maxItems: 5 },
  section: { label: "Section", required: false },
  pagebreak: { label: "Page break", required: false },
  heading: { label: "Section heading", required: false },
  paragraph: {
    label: "Add instructions or supporting information here.",
    required: false,
  },
  divider: { label: "Divider", required: false },
};
