/**
 * Reads a local file (`file://` or `content://`) as base64 through React Native's networking
 * stack. Unlike `expo-file-system`'s `File` API, this does not depend on Expo's per-path
 * permission service, which rejects picker copies in some sandboxes (e.g. Expo Go on Android).
 */
export async function readFileAsBase64(uri: string): Promise<string> {
  const response = await fetch(uri);
  const blob = await response.blob();

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('The selected file could not be read.'));
        return;
      }
      resolve(result.slice(result.indexOf(',') + 1)); // strip "data:...;base64,"
    };
    reader.readAsDataURL(blob);
  });
}
