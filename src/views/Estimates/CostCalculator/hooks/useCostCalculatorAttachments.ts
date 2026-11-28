import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { getEstimateAttachments } from '../../../../api/client';
import { uploadStorageFiles } from '../../../../api/storageApi';
import { useToast } from '../../../../context/ToastContext';
import { processAttachmentFile } from '../../../../utils/imageCompression';
import type { AttachmentItem, EditableEstimateItem, EstimateCalculatorDraft } from '../../../../types';

export function useCostCalculatorAttachments(
  editingEstimate: EditableEstimateItem | null,
  initialDraft: EstimateCalculatorDraft | null,
  isSameEstimate: boolean
) {
  const toast = useToast();
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);

  const [attachments, setAttachments] = useState<AttachmentItem[]>(() => {
    if (initialDraft && isSameEstimate) return initialDraft.attachments;
    if (editingEstimate) return (editingEstimate.attachments || []) as AttachmentItem[];
    return [];
  });

  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const editingEstimateId = editingEstimate?.id;

  useEffect(() => {
    const currentAttachments = attachmentsRef.current;
    if (
      editingEstimateId != null &&
      Array.isArray(currentAttachments) &&
      currentAttachments.some((a: AttachmentItem) => a && a.hasData && !a.data)
    ) {
      getEstimateAttachments(editingEstimateId)
        .then((res) => {
          if (res.success && res.data) setAttachments(res.data);
        })
        .catch((err) => console.error('Failed to load estimate attachments in calculator:', err));
    }
  }, [editingEstimateId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingAttachments(true);
    try {
      const processedFiles: File[] = [];
      const prepErrors: string[] = [];
      for (const file of files) {
        try {
          processedFiles.push(await processAttachmentFile(file, { imagesOnly: true }));
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'فشل تجهيز الصورة';
          prepErrors.push(`${file.name}: ${msg}`);
        }
      }

      const { uploaded, errors } =
        processedFiles.length > 0
          ? await uploadStorageFiles(processedFiles, 'estimates', { imagesOnly: true })
          : { uploaded: [], errors: [] };

      if (uploaded.length > 0) setAttachments((prev) => [...prev, ...uploaded]);
      const allErrors = [...prepErrors, ...errors];
      if (allErrors.length > 0) toast.error(`تعذر رفع بعض المرفقات:\n${allErrors.join('\n')}`);
    } finally {
      setIsUploadingAttachments(false);
      e.target.value = '';
    }
  };

  const removeAttachment = (index: number) => {
    if (isUploadingAttachments) return;
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  return {
    attachments,
    isGalleryOpen,
    setIsGalleryOpen,
    galleryIndex,
    setGalleryIndex,
    isUploadingAttachments,
    handleFileUpload,
    removeAttachment,
  };
}
