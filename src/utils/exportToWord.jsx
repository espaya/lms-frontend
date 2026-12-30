import { Document, Packer } from "docx";
import { htmlToContent } from "docx/html";

const FONT = "Arial";

const escapeFileName = (value) =>
  String(value || "")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const svgToPng = async (svgDataUrl) => {
  const image = new Image();
  image.src = svgDataUrl;

  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
  });

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth || 600;
  canvas.height = image.naturalHeight || 200;

  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL("image/png");
};

const prepareImage = async (source) => {
  if (!source) return null;

  try {
    let dataUrl = source;

    if (!source.startsWith("data:")) {
      const absoluteUrl = new URL(source, window.location.href).href;

      const response = await fetch(absoluteUrl, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(`Image request failed: ${response.status}`);
      }

      const blob = await response.blob();
      dataUrl = await blobToDataUrl(blob);
    }

    // Word needs a PNG fallback for SVG images.
    if (
      dataUrl.startsWith("data:image/svg+xml") ||
      dataUrl.startsWith("data:image/svg")
    ) {
      dataUrl = await svgToPng(dataUrl);
    }

    return dataUrl;
  } catch (error) {
    console.warn("Unable to embed Word document image:", source, error);
    return null;
  }
};

const exportToWord = async ({ fullname, title }) => {
  const printArea = document.getElementById("printArea");

  if (!printArea) {
    alert("Print area not found");
    return;
  }

  try {
    const cloned = printArea.cloneNode(true);

    // -------------------------------------------------
    // REMOVE WEB INTERFACE ELEMENTS
    // -------------------------------------------------

    cloned
      .querySelectorAll(
        "script, style, button, .btn, .alert, .card-footer, .no-print",
      )
      .forEach((element) => element.remove());

    // -------------------------------------------------
    // EMBED LOGO AND SIGNATURES DIRECTLY INTO HTML
    // -------------------------------------------------

    const imageElements = [...cloned.querySelectorAll("img")];
    const originalImages = [...printArea.querySelectorAll("img")];

    const imageFailures = [];

    await Promise.all(
      imageElements.map(async (img, index) => {
        const originalImg = originalImages[index];

        // Support normal images and common lazy-loading attributes.
        const source =
          originalImg?.currentSrc ||
          originalImg?.getAttribute("src") ||
          originalImg?.getAttribute("data-src") ||
          originalImg?.getAttribute("data-original") ||
          originalImg?.getAttribute("data-lazy-src") ||
          img.getAttribute("src") ||
          img.getAttribute("data-src");

        if (!source) {
          imageFailures.push({
            image: index,
            reason: "No image source found",
            alt: img.alt,
          });
          img.remove();
          return;
        }

        try {
          const dataUrl = await prepareImage(source);

          if (!dataUrl) {
            throw new Error("Image could not be converted.");
          }

          // CRITICAL: Set the actual embedded image on the HTML element.
          // htmlToContent can now read it directly as a data URL.
          img.setAttribute("src", dataUrl);

          // Remove lazy-loading attributes so they cannot override src.
          img.removeAttribute("data-src");
          img.removeAttribute("data-original");
          img.removeAttribute("data-lazy-src");
          img.removeAttribute("srcset");
          img.removeAttribute("sizes");
          img.removeAttribute("loading");

          img.style.display = "inline";
          img.style.maxWidth = "100%";
          img.style.height = "auto";

          if (img.classList.contains("signature")) {
            img.setAttribute("width", "120");
            img.style.width = "120px";
            img.style.height = "auto";
            img.style.objectFit = "contain";
          }

          console.info("DOCX image embedded:", {
            index,
            alt: img.alt,
            signature: img.classList.contains("signature"),
            logo: /logo/i.test(img.alt || source),
          });
        } catch (error) {
          imageFailures.push({
            image: index,
            source,
            alt: img.alt,
            error: error.message,
          });

          console.error("DOCX image embedding failed:", {
            source,
            error,
          });

          img.remove();
        }
      }),
    );

    if (imageFailures.length) {
      console.error("Images missing from DOCX:", imageFailures);
    }

    // -------------------------------------------------
    // CONVERT BOOTSTRAP ROWS ONLY
    // Preserve existing HTML tables completely.
    // -------------------------------------------------

    [...cloned.querySelectorAll(".row")].reverse().forEach((row) => {
      const columns = [...row.children].filter((child) =>
        [...child.classList].some((name) =>
          /^col-(xs|sm|md|lg|xl|xxl)-/.test(name),
        ),
      );

      if (!columns.length) return;

      const table = document.createElement("table");
      const tbody = document.createElement("tbody");
      const tr = document.createElement("tr");

      table.className = "word-layout-table";
      table.style.width = "100%";
      table.style.borderCollapse = "collapse";
      table.style.border = "none";
      table.style.margin = "0";

      columns.forEach((column) => {
        const td = document.createElement("td");

        const widthClass = [...column.classList].find((name) =>
          /col-(xs|sm|md|lg|xl|xxl)-\d+/.test(name),
        );

        const match = widthClass?.match(/-(\d+)$/);

        const width = match
          ? (Number(match[1]) / 12) * 100
          : 100 / columns.length;

        td.style.width = `${width}%`;
        td.style.border = "none";
        td.style.verticalAlign = "top";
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
    // NORMALIZE TYPOGRAPHY
    // -------------------------------------------------

    cloned.querySelectorAll("*").forEach((element) => {
      element.style.fontFamily = FONT;
      element.style.color = "#000000";
      element.style.boxShadow = "none";
      element.style.textShadow = "none";
    });

    cloned.querySelectorAll("p").forEach((element) => {
      element.style.fontFamily = FONT;
      element.style.fontSize = "10.5pt";
      element.style.lineHeight = "1.25";
      element.style.marginTop = "0";
      element.style.marginBottom = "7pt";
    });

    // -------------------------------------------------
    // TABLE STYLING
    // Do not apply borders to Bootstrap layout tables.
    // -------------------------------------------------

    cloned
      .querySelectorAll("table:not(.word-layout-table)")
      .forEach((table) => {
        table.style.width = "100%";
        table.style.borderCollapse = "collapse";
        table.style.tableLayout = "fixed";
        table.style.margin = "8pt 0 12pt";
      });

    cloned
      .querySelectorAll(
        "table:not(.word-layout-table) th, table:not(.word-layout-table) td",
      )
      .forEach((cell) => {
        cell.style.border = "1px solid #000000";
        cell.style.padding = "5pt 6pt";
        cell.style.fontFamily = FONT;
        cell.style.fontSize = "10pt";
        cell.style.verticalAlign = "middle";
      });

    cloned.querySelectorAll("th").forEach((cell) => {
      cell.style.fontWeight = "bold";
      cell.style.textAlign = "center";
      cell.style.backgroundColor = "#eeeeee";
    });

    // -------------------------------------------------
    // WORD CSS
    // -------------------------------------------------

    const stylesheet = `
      body, p, div, span, td, th, li {
        font-family: Arial, Helvetica, sans-serif;
        color: #000000;
      }

      body {
        font-size: 10.5pt;
        line-height: 1.25;
      }

      p {
        margin-top: 0;
        margin-bottom: 7pt;
        line-height: 1.25;
      }

      h1 {
        font-family: Arial, sans-serif;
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

      table {
        width: 100%;
        border-collapse: collapse;
      }

      table:not(.word-layout-table) {
        margin: 8pt 0 12pt;
      }

      table:not(.word-layout-table) td,
      table:not(.word-layout-table) th {
        border: 1px solid #000000;
        padding: 5pt 6pt;
        vertical-align: middle;
      }

      table.word-layout-table,
      table.word-layout-table td {
        border: none;
        padding: 3pt 6pt 3pt 0;
      }

      table.word-layout-table {
        margin: 0;
      }

      th {
        font-weight: bold;
        text-align: center;
        background-color: #eeeeee;
      }

      img {
        max-width: 100%;
      }
    `;

    // -------------------------------------------------
    // NATIVE WORD CONTENT
    // -------------------------------------------------

    const warnings = [];

    const children = htmlToContent(cloned.innerHTML, {
      stylesheet,
      maxImageWidth: 500,
      onWarning: (warning) => {
        warnings.push(warning);
        console.warn("DOCX conversion warning:", warning);
      },
    });

    if (!children.length) {
      throw new Error("The document contains no exportable content.");
    }

    // -------------------------------------------------
    // DOCUMENT
    // -------------------------------------------------

    const doc = new Document({
      creator: "1st Access Home Care Incorporated",
      title: title || "Application Form",
      subject: "Employee Document",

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
    // DOWNLOAD REAL DOCX
    // -------------------------------------------------

    const blob = await Packer.toBlob(doc);

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${escapeFileName(
      `${fullname || "Employee"} - ${title || "Application Form"}`,
    )}.docx`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);

    if (warnings.length) {
      console.warn("Some HTML elements were not fully converted:", warnings);
    }
  } catch (error) {
    console.error("DOCX export failed:", error);
    alert("Word export failed. Check the browser console for details.");
  }
};

export default exportToWord;
