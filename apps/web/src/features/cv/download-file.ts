/** Gives the user a file that the page made itself. */
export function downloadFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The browser has to have read it.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
