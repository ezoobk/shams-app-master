import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { getEstimateAttachments } from '../../../../api/client';
import { uploadStorageFiles } from '../../../../api/storageApi';
import { useToast } from '../../../../context/ToastContext';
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
      const { uploaded, errors } = await uploadStorageFiles(files, 'estimates', { imagesOnly: true });
      if (uploaded.length > 0) setAttachments((prev) => [...prev, ...uploaded]);
      if (errors.length > 0) toast.error(`تعذر رفع بعض المرفقات:\n${errors.join('\n')}`);
    } finally {
      setIsUploadingAttachments(false);
      e.target.value = '';
    }
  };

  const removeAttachment = (index: number) => {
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
