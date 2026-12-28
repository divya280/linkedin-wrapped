// Makes a simple PDF with one JPEG image filling each page.
(function () {
  "use strict";

  // pages: [{ jpeg: Uint8Array, width, height }]
  function makePdf(pages) {
    const encoder = new TextEncoder();
    const parts = [], offsets = [];
    let length = 0;
    const put = (data) => {
      const bytes = typeof data === "string" ? encoder.encode(data) : data;
      parts.push(bytes);
      length += bytes.length;
    };
    const object = (id, ...body) => {
      offsets[id] = length;
      put(`${id} 0 obj\n`);
      body.forEach(put);
      put("\nendobj\n");
    };

    put("%PDF-1.4\n");
    object(1, "<< /Type /Catalog /Pages 2 0 R >>");
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
    pages.forEach(({ jpeg, width, height }, i) => {
      const id = 3 + i * 3, w = width / 2, h = height / 2;
      const drawing = `q ${w} 0 0 ${h} 0 0 cm /Card Do Q`;
      object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${id + 1} 0 R /Resources << /XObject << /Card ${id + 2} 0 R >> >> >>`);
      object(id + 1, `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`);
      object(id + 2, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream");
    });

    const table = length;
    put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    offsets.slice(1).forEach((at) => put(`${String(at).padStart(10, "0")} 00000 n \n`));
    put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }

  globalThis.WrappedPdf = { makePdf };
})();
