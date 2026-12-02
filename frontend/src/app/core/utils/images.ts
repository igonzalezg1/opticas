/** Lee un archivo de imagen como `data:` URL para mandarlo al API (`Api.uploadImage`). */
export function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('El archivo no es una imagen'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No pudimos leer esa imagen'));
    reader.readAsDataURL(file);
  });
}
