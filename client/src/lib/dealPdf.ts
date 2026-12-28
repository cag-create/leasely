export function savePDF({ content }: { content: string }) {
  const bytes = Uint8Array.from(atob(content), c => c.charCodeAt(0));
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Keycove-document.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
