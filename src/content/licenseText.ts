let licensePromise: Promise<string> | null = null;

/** The full license texts, written by `scripts/build-licenses.mjs`. */
export function loadLicenseText(): Promise<string> {
  if (!licensePromise) {
    licensePromise = fetch('./licenses.txt')
      .then((response) => {
        if (!response.ok) throw new Error(`Licenses ${response.status}`);
        return response.text();
      })
      .catch((error: unknown) => {
        licensePromise = null;
        throw error;
      });
  }
  return licensePromise;
}
