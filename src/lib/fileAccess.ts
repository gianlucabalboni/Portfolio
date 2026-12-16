export interface FileSystemWritableFileStreamLike {
  write(data: string | Blob | BufferSource): Promise<void>;
  close(): Promise<void>;
}

export interface FileSystemFileHandleLike {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStreamLike>;
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandleLike>;
}

const JSON_FILE_TYPES = [
  {
    description: 'Portfolio JSON',
    accept: { 'application/json': ['.json'] },
  },
];

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as PickerWindow;
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

export async function openJsonWithPicker(): Promise<{
  file: File;
  handle: FileSystemFileHandleLike;
} | null> {
  const w = window as PickerWindow;
  if (!w.showOpenFilePicker) return null;
  try {
    const [handle] = await w.showOpenFilePicker({
      multiple: false,
      types: JSON_FILE_TYPES,
    });
    if (!handle) return null;
    const file = await handle.getFile();
    return { file, handle };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

export async function extractDropFileAndHandle(
  dataTransfer: DataTransfer
): Promise<{ file: File; handle: FileSystemFileHandleLike | null } | null> {
  const item = dataTransfer.items?.[0];
  if (item && 'getAsFileSystemHandle' in item) {
    try {
      const getHandle = (
        item as DataTransferItem & {
          getAsFileSystemHandle?: () => Promise<FileSystemFileHandleLike | { kind: string } | null>;
        }
      ).getAsFileSystemHandle;
      if (getHandle) {
        const handle = await getHandle.call(item);
        if (handle && handle.kind === 'file') {
          const fileHandle = handle as FileSystemFileHandleLike;
          const file = await fileHandle.getFile();
          return { file, handle: fileHandle };
        }
      }
    } catch {
      // Fallback to standard DataTransfer.files
    }
  }

  const file = dataTransfer.files?.[0];
  return file ? { file, handle: null } : null;
}

export async function writeToFileHandle(
  handle: FileSystemFileHandleLike,
  content: string
): Promise<boolean> {
  if (handle.queryPermission && handle.requestPermission) {
    let perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    if (perm !== 'granted') return false;
  }

  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
  return true;
}

export async function saveAsWithPicker(
  suggestedName: string,
  content: string
): Promise<FileSystemFileHandleLike | null> {
  const w = window as PickerWindow;
  if (!w.showSaveFilePicker) return null;
  try {
    const handle = await w.showSaveFilePicker({
      suggestedName,
      types: JSON_FILE_TYPES,
    });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return handle;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

export function downloadJsonFallback(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
