import api from "../api/client";

// Downloads a file from an authenticated endpoint and saves it in the browser.
export async function downloadFile(url, params, filename) {
  try {
    const res = await api.get(url, { params, responseType: "blob" });
    const href = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
  } catch (error) {
    // With responseType "blob", error bodies arrive as a Blob.
    // Turn it back into JSON so getErrorMessage can read it.
    const body = error.response?.data;
    if (body instanceof Blob) {
      try {
        error.response.data = JSON.parse(await body.text());
      } catch {
        error.response.data = {};
      }
    }
    throw error;
  }
}