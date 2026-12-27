import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { qrPixels, readQrCode } from "../testing/read-qr-code";
import { QrCode } from "./qr-code";

test("a QR reader finds exactly the text it was given", async () => {
  const text =
    "otpauth://totp/Jobdash:owner%40example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Jobdash&digits=6&period=30";
  const screen = await render(<QrCode text={text} label="QR code with the key" />);
  const image = screen.getByRole("img", { name: "QR code with the key" });
  expect(readQrCode(await qrPixels(image.element()))).toBe(text);
});
