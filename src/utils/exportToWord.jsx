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
    reader.onerror = () =>
      reject(reader.error || new Error("Unable to read image."));
    reader.readAsDataURL(blob);
  });

// Convert the original image into an embedded PNG.
const convertImageToPng = async (source) => {
  const image = new Image();
  image.decoding = "async";
  image.src = source;

  await new Promise((resolve, reject) => {
    if (image.complete && image.naturalWidth > 0) {
      resolve();
      return;
    }

    image.onload = resolve;
    image.onerror = () =>
      reject(new Error("Browser could not decode the image."));
  });

  const width = image.naturalWidth;
  const height = image.naturalHeight;

  if (!width || !height) {
    throw new Error("Image has invalid dimensions.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Unable to create image canvas.");
  }

  context.drawImage(image, 0, 0, width, height);

  const dataUrl = canvas.toDataURL("image/png");

  if (!dataUrl.startsWith("data:image/png;base64,")) {
    throw new Error("Image could not be encoded as PNG.");
  }

  return { dataUrl, width, height };
};

const prepareImage = async (source) => {
  if (!source) return null;

  try {
    let dataUrl = source;

    if (!source.startsWith("data:")) {
      const absoluteUrl = new URL(source, window.location.href).href;

      const response = await fetch(absoluteUrl, {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "force-cache",
      });

      if (!response.ok) {
        throw new Error(`Image request failed: ${response.status}`);
      }

      const blob = await response.blob();

      if (!blob.type.startsWith("image/")) {
        throw new Error(`Response is not an image: ${blob.type || "unknown"}`);
      }

      dataUrl = await blobToDataUrl(blob);
    }

    return await convertImageToPng(dataUrl);
  } catch (error) {
    console.error("DOCX image preparation failed:", source, error);

    return null;
  }
};

// Trim empty/white margins around a signature.
const cropSignatureImage = async (source) => {
  const image = new Image();
  image.src = source;

  await new Promise((resolve, reject) => {
    if (image.complete && image.naturalWidth > 0) {
      resolve();
      return;
    }

    image.onload = resolve;
    image.onerror = () =>
      reject(new Error("Unable to load signature for cropping."));
  });

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;

  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!context) {
    throw new Error("Unable to process signature canvas.");
  }

  context.drawImage(image, 0, 0);

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);

  const { data, width, height } = imageData;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  // Detect visible signature pixels.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;

      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const alpha = data[index + 3];

      const isVisible = alpha > 20 && (r < 248 || g < 248 || b < 248);

      if (isVisible) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  // Keep the original if no signature content is detected.
  if (maxX < 0 || maxY < 0) {
    return {
      dataUrl: source,
      width,
      height,
    };
  }

  // Add a little breathing room around the signature.
  const padding = 5;

  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(width - 1, maxX + padding);
  maxY = Math.min(height - 1, maxY + padding);

  const croppedWidth = maxX - minX + 1;
  const croppedHeight = maxY - minY + 1;

  const croppedCanvas = document.createElement("canvas");
  croppedCanvas.width = croppedWidth;
  croppedCanvas.height = croppedHeight;

  const croppedContext = croppedCanvas.getContext("2d");

  if (!croppedContext) {
    throw new Error("Unable to create cropped signature.");
  }

  croppedContext.drawImage(
    canvas,
    minX,
    minY,
    croppedWidth,
    croppedHeight,
    0,
    0,
    croppedWidth,
    croppedHeight,
  );

  return {
    dataUrl: croppedCanvas.toDataURL("image/png"),
    width: croppedWidth,
    height: croppedHeight,
  };
};

const exportToWord = async ({ fullname, title } = {}) => {
  const printArea = document.getElementById("printArea");

  if (!printArea) {
    alert("Print area not found.");
    return;
  }

  try {
    const cloned = printArea.cloneNode(true);

    // =============================================
    // REMOVE WEB INTERFACE ELEMENTS
    // =============================================

    cloned
      .querySelectorAll(
        "script, style, button, .btn, .alert, .card-footer, .no-print",
      )
      .forEach((element) => element.remove());

    // =============================================
    // IMAGE HANDLING
    // USE ORIGINAL PNG SOURCES
    // =============================================

    const imageElements = [...cloned.querySelectorAll("img")];
    const originalImages = [...printArea.querySelectorAll("img")];

    const imageFailures = [];

    await Promise.all(
      imageElements.map(async (img, index) => {
        const originalImg = originalImages[index];

        // Do not use currentSrc. It may select a WEBP
        // alternative supplied through srcset.
        const source =
          originalImg?.getAttribute("src") ||
          img.getAttribute("src") ||
          originalImg?.getAttribute("data-src") ||
          originalImg?.getAttribute("data-original") ||
          originalImg?.getAttribute("data-lazy-src") ||
          img.getAttribute("data-src") ||
          img.getAttribute("data-original") ||
          img.getAttribute("data-lazy-src") ||
          originalImg?.src ||
          img.src;

        if (!source) {
          imageFailures.push({
            image: index,
            alt: img.alt,
            reason: "No image source found.",
          });

          img.remove();
          return;
        }

        try {
          const prepared = await prepareImage(source);

          if (!prepared?.dataUrl) {
            throw new Error("Image could not be converted to PNG.");
          }

          // Embed PNG directly into the cloned HTML.
          img.setAttribute("src", prepared.dataUrl);

          // Remove lazy-loading and alternative source attributes.
          [
            "srcset",
            "sizes",
            "data-src",
            "data-original",
            "data-lazy-src",
            "loading",
          ].forEach((attribute) => {
            img.removeAttribute(attribute);
          });

          img.style.display = "inline";
          img.style.maxWidth = "100%";
          img.style.height = "auto";

          // Preserve signature aspect ratio.
          // =============================================
          // STANDARDIZE SIGNATURE DIMENSIONS
          // =============================================

          if (img.classList.contains("signature")) {
            // Remove unnecessary whitespace around the signature.
            const signature = await cropSignatureImage(prepared.dataUrl);

            // Replace the original image with the cropped version.
            img.setAttribute("src", signature.dataUrl);

            // Standard signature display boundaries.
            const MAX_SIGNATURE_WIDTH = 160;
            const MAX_SIGNATURE_HEIGHT = 55;

            // Preserve the original aspect ratio.
            const aspectRatio = signature.width / signature.height;

            let signatureWidth = MAX_SIGNATURE_WIDTH;
            let signatureHeight = signatureWidth / aspectRatio;

            // Fit inside the standard display area.
            if (signatureHeight > MAX_SIGNATURE_HEIGHT) {
              signatureHeight = MAX_SIGNATURE_HEIGHT;
              signatureWidth = signatureHeight * aspectRatio;
            }

            signatureWidth = Math.max(1, Math.round(signatureWidth));
            signatureHeight = Math.max(1, Math.round(signatureHeight));

            img.setAttribute("width", String(signatureWidth));
            img.setAttribute("height", String(signatureHeight));

            img.style.width = `${signatureWidth}px`;
            img.style.height = `${signatureHeight}px`;
            img.style.maxWidth = `${MAX_SIGNATURE_WIDTH}px`;
            img.style.maxHeight = `${MAX_SIGNATURE_HEIGHT}px`;
            img.style.objectFit = "contain";
            img.style.display = "inline-block";
            img.style.verticalAlign = "middle";

            console.info("Signature standardized:", {
              originalWidth: prepared.width,
              originalHeight: prepared.height,
              croppedWidth: signature.width,
              croppedHeight: signature.height,
              displayWidth: signatureWidth,
              displayHeight: signatureHeight,
            });
          } else {
            const maxWidth = 500;

            const scale = Math.min(1, maxWidth / prepared.width);

            const displayWidth = Math.max(
              1,
              Math.round(prepared.width * scale),
            );

            const displayHeight = Math.max(
              1,
              Math.round(prepared.height * scale),
            );

            if (!img.getAttribute("width")) {
              img.setAttribute("width", String(displayWidth));
            }

            if (!img.getAttribute("height")) {
              img.setAttribute("height", String(displayHeight));
            }
          }

          console.info("DOCX image embedded as PNG:", {
            index,
            alt: img.alt,
            width: prepared.width,
            height: prepared.height,
            signature: img.classList.contains("signature"),
            logo: /logo/i.test(`${img.alt || ""} ${source}`),
            format: "image/png",
          });
        } catch (error) {
          imageFailures.push({
            image: index,
            source,
            alt: img.alt,
            error: error.message,
          });

          console.error("DOCX image embedding failed:", {
            index,
            source,
            error,
          });

          img.remove();
        }
      }),
    );

    if (imageFailures.length) {
      console.error(
        "Some images could not be included in DOCX:",
        imageFailures,
      );
    }

    // =============================================
    // BOOTSTRAP ROWS TO BORDERLESS WORD TABLES
    // =============================================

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

    // =============================================
    // NORMALIZE TYPOGRAPHY
    // =============================================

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

    // =============================================
    // TABLE STYLING
    // =============================================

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

    // =============================================
    // WORD CSS
    // =============================================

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

    // =============================================
    // HTML TO NATIVE WORD CONTENT
    // =============================================

    const warnings = [];

    const children = htmlToContent(cloned.innerHTML, {
      stylesheet,
      maxImageWidth: 500,

      onWarning: (warning) => {
        warnings.push(warning);
        console.warn("DOCX conversion warning:", warning);
      },
    });

    if (!children?.length) {
      throw new Error("The document contains no exportable content.");
    }

    // =============================================
    // CREATE NATIVE DOCX DOCUMENT
    // =============================================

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

    // =============================================
    // DOWNLOAD REAL DOCX
    // =============================================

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

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1500);

    if (warnings.length) {
      console.warn(
        "Some HTML elements were not fully converted to DOCX:",
        warnings,
      );
    }
  } catch (error) {
    console.error("DOCX export failed:", error);

    alert(
      `Word export failed: ${
        error?.message || "Unknown error"
      }. Check the browser console for details.`,
    );
  }
};

export default exportToWord;
