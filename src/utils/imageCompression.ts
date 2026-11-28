export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const NORMAL_COMPRESS_MIN_BYTES = 250 * 1024; // 250 KB
export const HEAVY_COMPRESS_MIN_BYTES = 900 * 1024; // 900 KB
export const NORMAL_MAX_DIMENSION = 1800;
export const HEAVY_MAX_DIMENSION = 1500;
export const TRANSPARENCY_MAX_DIMENSION = 1200;

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_ATTACHMENT_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'pdf']);
const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export interface AttachmentValidationOptions {
  imagesOnly?: boolean;
  allowLargeImageForCompression?: boolean;
}

export interface AttachmentValidationResult {
  valid: boolean;
  mimeType: string;
  error?: string;
}

export interface CompressionPlanInput {
  sizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
  preserveTransparency?: boolean;
}

export interface CompressionPlan {
  shouldCompress: boolean;
  maxDimension: number;
  quality: number;
  targetMimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  fillWhiteBackground: boolean;
}

function getExtension(filename: string): string {
  const parts = filename.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function normalizeMimeType(file: File): string {
  const declared = (file.type || '').split(';')[0].trim().toLowerCase();
  if (declared === 'image/jpg') return 'image/jpeg';
  if (declared) return declared;
  return EXT_TO_MIME[getExtension(file.name)] || '';
}

/**
 * Validates attachment format (PNG, JPEG, WEBP, PDF) and 10MB server limit.
 */
export function validateAttachmentFile(
  file: File,
  options: AttachmentValidationOptions = {}
): AttachmentValidationResult {
  if (!file || file.size <= 0) {
    return { valid: false, mimeType: '', error: 'الملف المختار فارغ أو غير صالح للرفع.' };
  }

  const ext = getExtension(file.name);
  const mimeType = normalizeMimeType(file);
  if (!ALLOWED_ATTACHMENT_MIMES.has(mimeType) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
    return {
      valid: false,
      mimeType,
      error: options.imagesOnly
        ? 'صيغة الصورة غير مدعومة. يُسمح فقط بصور PNG وJPEG وWEBP.'
        : 'نوع الملف غير مدعوم. يُسمح فقط بصور PNG وJPEG وWEBP وملفات PDF.',
    };
  }

  if (options.imagesOnly && mimeType === 'application/pdf') {
    return { valid: false, mimeType, error: 'هذا الحقل مخصص للصور فقط (PNG, JPEG, WEBP).' };
  }
  if (mimeType === 'application/pdf' && file.size > MAX_ATTACHMENT_BYTES) {
    return { valid: false, mimeType, error: 'حجم ملف PDF يتجاوز الحد الأقصى المسموح به (10MB). يرجى اختيار ملف أصغر.' };
  }
  if (ALLOWED_IMAGE_MIMES.has(mimeType) && file.size > MAX_ATTACHMENT_BYTES && !options.allowLargeImageForCompression) {
    return { valid: false, mimeType, error: 'حجم الصورة يتجاوز الحد الأقصى المسموح به (10MB). يرجى اختيار صورة أصغر.' };
  }

  return { valid: true, mimeType };
}

/**
 * Computes deterministic compression parameters for images and passthrough for PDFs.
 */
export function computeCompressionPlan(input: CompressionPlanInput): CompressionPlan {
  const { sizeBytes, width, height, mimeType, preserveTransparency = false } = input;
  if (mimeType === 'application/pdf') {
    return { shouldCompress: false, maxDimension: 0, quality: 1, targetMimeType: 'application/pdf', fillWhiteBackground: false };
  }

  if (preserveTransparency) {
    const targetMime: 'image/png' | 'image/webp' | 'image/jpeg' =
      mimeType === 'image/webp' ? 'image/webp' : mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const exceedsDim = width > TRANSPARENCY_MAX_DIMENSION || height > TRANSPARENCY_MAX_DIMENSION;
    const shouldCompress =
      exceedsDim || sizeBytes > MAX_ATTACHMENT_BYTES || (targetMime !== 'image/png' && sizeBytes > NORMAL_COMPRESS_MIN_BYTES);
    return {
      shouldCompress,
      maxDimension: TRANSPARENCY_MAX_DIMENSION,
      quality: targetMime === 'image/png' ? 1 : 0.85,
      targetMimeType: targetMime,
      fillWhiteBackground: false,
    };
  }

  if (sizeBytes > HEAVY_COMPRESS_MIN_BYTES) {
    return { shouldCompress: true, maxDimension: HEAVY_MAX_DIMENSION, quality: 0.72, targetMimeType: 'image/jpeg', fillWhiteBackground: true };
  }
  if (sizeBytes > NORMAL_COMPRESS_MIN_BYTES || width > NORMAL_MAX_DIMENSION || height > NORMAL_MAX_DIMENSION) {
    return { shouldCompress: true, maxDimension: NORMAL_MAX_DIMENSION, quality: 0.8, targetMimeType: 'image/jpeg', fillWhiteBackground: true };
  }

  const keepMime: 'image/png' | 'image/webp' | 'image/jpeg' =
    mimeType === 'image/png' ? 'image/png' : mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  return { shouldCompress: false, maxDimension: NORMAL_MAX_DIMENSION, quality: 0.8, targetMimeType: keepMime, fillWhiteBackground: false };
}

/**
 * Rewrites filename extension to match the compressed output MIME type.
 */
export function buildCompressedFilename(originalName: string, targetMimeType: string): string {
  const cleanName = originalName.trim() || 'attachment';
  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
  };
  const targetExt = extMap[targetMimeType];
  if (!targetExt) return cleanName;
  const dotIdx = cleanName.lastIndexOf('.');
  const base = dotIdx > 0 ? cleanName.slice(0, dotIdx) : cleanName;
  return `${base}${targetExt}`;
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`تعذر قراءة الصورة "${file.name}". تأكد من سلامة الملف.`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('تعذر ضغط الصورة في المتصفح.'))),
      mimeType,
      quality
    );
  });
}

/**
 * Validates and optionally compresses an attachment file in-browser, always returning a File (zero Base64).
 */
export async function processAttachmentFile(
  file: File,
  options: { preserveTransparency?: boolean; imagesOnly?: boolean } = {}
): Promise<File> {
  const validation = validateAttachmentFile(file, {
    imagesOnly: options.imagesOnly,
    allowLargeImageForCompression: true,
  });
  if (!validation.valid) {
    throw new Error(validation.error || 'ملف غير صالح.');
  }
  if (validation.mimeType === 'application/pdf') return file;

  const { img, revoke } = await loadImageElement(file);
  try {
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const plan = computeCompressionPlan({
      sizeBytes: file.size,
      width,
      height,
      mimeType: validation.mimeType,
      preserveTransparency: options.preserveTransparency,
    });
    if (!plan.shouldCompress) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح به (10MB).');
      }
      return file;
    }

    const scale = Math.min(1, plan.maxDimension / Math.max(width, height, 1));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تهيئة سياق الرسم لضغط الصورة.');

    if (plan.fillWhiteBackground) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await canvasToBlob(canvas, plan.targetMimeType, plan.quality);
    const outName = buildCompressedFilename(file.name, plan.targetMimeType);
    const compressedFile = new File([blob], outName, { type: plan.targetMimeType, lastModified: file.lastModified });

    if (compressedFile.size > file.size) {
      if (file.size <= MAX_ATTACHMENT_BYTES) return file;
      throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح به (10MB) حتى بعد الضغط.');
    }
    if (compressedFile.size > MAX_ATTACHMENT_BYTES) {
      throw new Error('حجم الصورة بعد الضغط لا يزال يتجاوز الحد الأقصى المسموح به (10MB). يرجى اختيار صورة أصغر.');
    }
    return compressedFile;
  } finally {
    revoke();
  }
}
