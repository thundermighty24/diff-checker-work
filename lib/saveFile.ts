// Offers a generated text file to the user as a download.
export const saveTextFile = async (filename: string, content: string, type: string): Promise<void> => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
