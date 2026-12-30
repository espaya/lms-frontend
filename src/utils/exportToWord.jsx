
import { Document, Packer } from "docx";
import { htmlToContent } from "docx/html";

const FONT = "Arial";

const toDataUrl = async (src) => {
  try {
    if (src.startsWith("data:")) return src;

    const response = await fetch(src, {
      credentials: "same-origin",
    });

    if (!response.ok) {
      throw new Error(`Image request failed: ${response.status}`);
    }

    const blob = await response.blob();

    return await new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;

      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.warn("Could not embed image:", src, error);
    return null;
  }
};

const sanitizeFileName = (value) =>
  String(value || "")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const exportToWord = async ({ fullname, title }) => {
  const printArea = document.getElementById("printArea");

  if (!printArea) {
    alert("Print area not found");
    return;
  }

  try {
    const cloned = printArea.cloneNode(true);

    // -------------------------------------------------
    // REMOVE INTERFACE ELEMENTS
    // -------------------------------------------------

    cloned.querySelectorAll(
      "script, style, button, .btn, .alert, .card-footer, .no-print"
    ).forEach((element) => element.remove());

    // -------------------------------------------------
    // NORMALIZE CONTENT FOR WORD
    // -------------------------------------------------

    cloned.querySelectorAll("*").forEach((element) => {
      element.style.fontFamily = FONT;
      element.style.color = "#000000";
      element.style.boxShadow = "none";
      element.style.textShadow = "none";

      // Remove web-only positioning and transforms.
      element.style.position = "static";
      element.style.transform = "none";
    });

    // Main document typography.
    cloned.style.fontFamily = FONT;
    cloned.style.fontSize = "10.5pt";
    cloned.style.lineHeight = "1.25";
    cloned.style.color = "#000000";
    cloned.style.backgroundColor = "#ffffff";
    cloned.style.width = "100%";
    cloned.style.maxWidth = "none";
    cloned.style.margin = "0";
    cloned.style.padding = "0";

    cloned.querySelectorAll("p").forEach((element) => {
      element.style.fontFamily = FONT;
      element.style.fontSize = "10.5pt";
      element.style.lineHeight = "1.25";
      element.style.marginTop = "0";
      element.style.marginBottom = "7pt";
    });

    cloned.querySelectorAll(
      "h1, h2, h3, h4, h5, h6"
    ).forEach((element) => {
      element.style.fontFamily = FONT;
      element.style.fontWeight = "bold";
      element.style.color = "#000000";
      element.style.marginTop = "12pt";
      element.style.marginBottom = "6pt";
    });

    // -------------------------------------------------
    // CONVERT BOOTSTRAP ROWS INTO TABLES
    // -------------------------------------------------

    [...cloned.querySelectorAll(".row")].reverse().forEach((row) => {
      const columns = [...row.children].filter((child) =>
        [...child.classList].some((name) =>
          /^col-(xs|sm|md|lg|xl|xxl)-/.test(name)
        )
      );

      if (!columns.length) return;

      const table = document.createElement("table");
      const tbody = document.createElement("tbody");
      const tr = document.createElement("tr");

      table.style.width = "100%";
      table.style.borderCollapse = "collapse";
      table.style.tableLayout = "fixed";
      table.style.border = "none";

      columns.forEach((column) => {
        const td = document.createElement("td");

        const widthClass = [...column.classList].find((name) =>
          /col-(xs|sm|md|lg|xl|xxl)-\d+/.test(name)
        );

        const match = widthClass?.match(/-(\d+)$/);
        const width = match
          ? (Number(match[1]) / 12) * 100
          : 100 / columns.length;

        td.style.width = `${width}%`;
        td.style.verticalAlign = "top";
        td.style.border = "none";
        td.style.padding = "3pt 6pt 3pt 0";

        while (column.firstChild) {
          td.appendChild(column.firstChild);
        }

        tr.appendChild(td);
      });

      tbody.appendChild(tr);
      table.appendChild(tbody);

      row.replaceWith(table);
    });

    // -------------------------------------------------
    // TABLE FORMATTING
    // -------------------------------------------------

    cloned.querySelectorAll("table").forEach((table) => {
      table.style.width = "100%";
      table.style.borderCollapse = "collapse";
      table.style.margin = "8pt 0 12pt";
      table.style.fontFamily = FONT;

      const isLayoutTable = table.querySelector(
        ":scope > tbody > tr > td"
      ) && [...table.classList].includes("word-layout-table");

      if (!isLayoutTable) {
        table.style.tableLayout = "fixed";
      }
    });

    cloned.querySelectorAll("th, td").forEach((cell) => {
      cell.style.fontFamily = FONT;
      cell.style.fontSize = "10pt";
      cell.style.color = "#000000";
      cell.style.verticalAlign = "middle";
      cell.style.padding = "5pt 6pt";
      cell.style.border = "1px solid #000000";
    });

    cloned.querySelectorAll("th").forEach((cell) => {
      cell.style.fontWeight = "bold";
      cell.style.textAlign = "center";
      cell.style.backgroundColor = "#eeeeee";
    });

    // -------------------------------------------------
    // IMAGE HANDLING
    // -------------------------------------------------

    const images = [...cloned.querySelectorAll("img")];

    await Promise.all(
      images.map(async (img) => {
        let src = img.getAttribute("src");

        if (!src) {
          img.remove();
          return;
        }

        src = new URL(src, window.location.origin).href;

        const dataUrl = await toDataUrl(src);

        if (!dataUrl) {
          img.remove();
          return;
        }

        img.setAttribute("src", dataUrl);

        if (img.classList.contains("signature")) {
          img.setAttribute("width", "120");
          img.style.width = "120px";
          img.style.height = "auto";
          img.style.objectFit = "contain";
        }

        img.style.maxWidth = "100%";
      })
    );

    // -------------------------------------------------
    // WORD STYLESHEET
    // -------------------------------------------------

    const stylesheet = `
      * {
        font-family: Arial, Helvetica, sans-serif !important;
        color: #000000;
      }

      body {
        font-family: Arial, Helvetica, sans-serif;
        font-size: 10.5pt;
        line-height: 1.25;
      }

      p {
        margin-top: 0;
        margin-bottom: 7pt;
        line-height: 1.25;
      }

      h1 {
        font-size: 16pt;
        font-weight: bold;
        text-align: center;
        margin: 8pt 0 5pt;
      }

      h2 {
        font-size: 14pt;
        font-weight: bold;
        margin: 12pt 0 6pt;
      }

      h3, h4 {
        font-size: 12pt;
        font-weight: bold;
        margin: 10pt 0 6pt;
      }

      h5, h6 {
        font-size: 10.5pt;
        font-weight: bold;
        margin: 8pt 0 5pt;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        margin: 8pt 0 12pt;
      }

      th, td {
        font-family: Arial, Helvetica, sans-serif;
        font-size: 10pt;
        border: 1px solid #000000;
        padding: 5pt 6pt;
        vertical-align: middle;
      }

      th {
        font-weight: bold;
        text-align: center;
        background-color: #eeeeee;
      }

      img {
        max-width: 100%;
      }

      ul, ol {
        margin-top: 3pt;
        margin-bottom: 7pt;
      }
    `;

    // -------------------------------------------------
    // CONVERT HTML INTO NATIVE WORD CONTENT
    // -------------------------------------------------

    const warnings = [];

    const children = htmlToContent(
      cloned.outerHTML,
      {
        stylesheet,
        maxImageWidth: 500,
        onWarning: (warning) => {
          warnings.push(warning);
          console.warn("Word export warning:", warning);
        },
      }
    );

    if (!children.length) {
      throw new Error("No document content could be generated.");
    }

    // -------------------------------------------------
    // CREATE REAL DOCX DOCUMENT
    // -------------------------------------------------

    const doc = new Document({
      creator: "1st Access Home Care Incorporated",
      title: title || "Application Form",
      subject: "Employee Document",
      description: `Document generated for ${fullname || "Employee"}`,

      styles: {
        default: {
          document: {
            run: {
              font: FONT,
              size: 21,
              color: "000000",
            },
            paragraph: {
              spacing: {
                after: 120,
                line: 276,
              },
            },
          },
        },
      },

      sections: [
        {
          properties: {
            page: {
              size: {
                width: 11906,
                height: 16838,
              },
              margin: {
                top: 1080,
                right: 1080,
                bottom: 1080,
                left: 1080,
              },
            },
          },

          children: [...children],
        },
      ],
    });

    // -------------------------------------------------
    // GENERATE AND DOWNLOAD .DOCX
    // -------------------------------------------------

    const blob = await Packer.toBlob(doc);

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const fileName = sanitizeFileName(
      `${fullname || "Employee"} - ${title || "Application Form"}`
    );

    link.href = url;
    link.download = `${fileName}.docx`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);

    if (warnings.length) {
      console.warn(
        `${warnings.length} item(s) were not fully converted. Review the warnings above.`
      );
    }
  } catch (error) {
    console.error("Word document export failed:", error);
    alert("Unable to generate the Word document. Please try again.");
  }
};

export default exportToWord;
