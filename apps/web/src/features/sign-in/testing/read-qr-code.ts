import jsQR from "jsqr";

/**
 * The pixels of a QR code drawn as an SVG: "1" where dark. Playwright sends this function to the page
 * as text, so it can't use anything from outside.
 */
export async function qrPixels(svg: Element) {
  const size = 4 * Number(svg.getAttribute("viewBox")?.split(" ")[2]);
  const copy = svg.cloneNode(true) as Element;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(size));
  copy.setAttribute("height", String(size));
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.drawImage(image, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  let pixels = "";
  for (let i = 0; i < data.length; i += 4) pixels += (data[i] ?? 0) < 128 ? "1" : "0";
  return { size, pixels };
}

/** What a QR reader finds in those pixels. */
export function readQrCode({ size, pixels }: Awaited<ReturnType<typeof qrPixels>>) {
  const rgba = [...pixels].flatMap((pixel) =>
    pixel === "1" ? [0, 0, 0, 255] : [255, 255, 255, 255],
  );
  return jsQR(Uint8ClampedArray.from(rgba), size, size)?.data;
}
